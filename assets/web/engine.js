/* Движок: очередь запросов, транспорт Android (JavascriptInterface) или HTTP (PC).
 * Один запрос за раз. Ответ: {bestmove, lines:[{move, eval, pv, depth, multipv}]}. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FisherEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const TIMEOUT = 180000;
  let seq = 0;
  let queue = [];
  let busy = false;
  let currentJob = null;
  let transport = null;
  const pending = Object.create(null);
  const batches=Object.create(null), cancelledBatches=Object.create(null);
  const playJobs=new Set();

  root.Engine = root.Engine || {};

  function normalize(raw) {
    const lines = (raw.lines || []).map(function (l) {
      return {
        multipv: l.multipv || 1,
        depth: l.depth || 0,
        eval: l.eval || l.score || { type: "cp", value: 0 },
        pv: l.pv || [],
        move: (l.pv && l.pv[0]) || l.move || ""
      };
    }).sort(function (a, b) { return a.multipv - b.multipv; });
    return { bestmove: raw.bestmove || (lines[0] && lines[0].move) || "", lines: lines };
  }

  function detect() {
    if (root.AndroidEngine && typeof root.AndroidEngine.request === "function") return "android";
    return "http";
  }

  function httpPost(path, body) {
    return fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function init() {
    transport = detect();
    if (transport === "http") {
      return httpPost("/health", {}).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(true);
  }

  function androidSearch(opts) {
    return new Promise(function (resolve, reject) {
      const id = "q" + (++seq);
      const timer = setTimeout(function () {
        delete pending[id];
        reject(new Error("Движок не ответил"));
      }, TIMEOUT);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      try {
        root.AndroidEngine.request(JSON.stringify(Object.assign({ id: id }, opts)));
      } catch (err) {
        clearTimeout(timer);
        delete pending[id];
        reject(err);
      }
    });
  }

  root.Engine.onResult = function (id, json) {
    const p = pending[id];
    if (!p) return;
    clearTimeout(p.timer);
    delete pending[id];
    let data;
    try { data = JSON.parse(json); } catch (e) { p.reject(e); return; }
    if (data.ok === false) p.reject(new Error(data.error || "Ошибка движка"));
    else p.resolve(data);
  };
  root.Engine.onBatchProgress=function(id,json){
    const job=batches[id];if(!job)return;
    try{const data=JSON.parse(json);if(data.result)data.result=normalize(data.result);if(job.progress)job.progress(data);}catch(e){}
  };
  root.Engine.onBatchResult=function(id,json){
    const job=batches[id];
    if(!job){if(cancelledBatches[id]){delete cancelledBatches[id];if(root.AndroidEngine.acknowledgeReview)root.AndroidEngine.acknowledgeReview(id);}return;}
    delete batches[id];clearTimeout(job.timer);
    try{
      const data=JSON.parse(json), results=(data.results || []).map(function(value){return value?normalize(value):null;});
      if(data.ok===false){const error=new Error(data.error || "Разбор прерван");error.results=results;job.reject(error);}else job.resolve(results);
      if(root.AndroidEngine.acknowledgeReview)root.AndroidEngine.acknowledgeReview(id);
    }catch(error){job.reject(error);}
  };
  function batch(queries,owner,config,progress){
    config=config || {};
    if(transport!=="android" || typeof root.AndroidEngine.reviewBatch!=="function"){
      const results=[];let chain=Promise.resolve();
      queries.forEach(function(query,index){chain=chain.then(function(){return search(Object.assign({},query,{threads:config.threads,hash:config.hash}),owner);}).then(function(result){if(!result)throw new Error("Разбор отменён");results.push(result);if(progress)progress({index:index,completed:index+1,total:queries.length,result:result});});});
      return chain.then(function(){return results;},function(error){error.results=results;throw error;});
    }
    return new Promise(function(resolve,reject){
      const id=config.resumeId || "b"+Date.now()+"-"+(++seq);
      const timeout=Math.min(7200000,Math.max(30000,queries.reduce(function(sum,q){return sum+(q.movetime || 2000)+100;},0)+60000));
      const timer=setTimeout(function(){delete batches[id];cancelledBatches[id]=true;root.AndroidEngine.cancelReview(id);reject(new Error("Движок не ответил"));},timeout);
      batches[id]={owner:owner,resolve:resolve,reject:reject,timer:timer,progress:progress};
      if(config.onStart)config.onStart(id);
      function submit(attempt){
        if(!batches[id])return;
        try{
          if(!config.resumeId && root.AndroidEngine.reviewState){
            const state=JSON.parse(root.AndroidEngine.reviewState());
            if(state.status==="running" && state.id!==id){
              if(batches[state.id]){const previous=batches[state.id];delete batches[state.id];clearTimeout(previous.timer);cancelledBatches[state.id]=true;previous.resolve(null);}
              root.AndroidEngine.cancelReview(state.id);
              if(attempt<100){setTimeout(function(){submit(attempt+1);},50);return;}
              throw new Error("Предыдущий разбор ещё завершается");
            }
          }
          if(config.resumeId)root.AndroidEngine.drainReview();else root.AndroidEngine.reviewBatch(JSON.stringify({id:id,queries:queries,threads:config.threads || 0,hash:config.hash || 0}));
        }catch(error){clearTimeout(timer);delete batches[id];reject(error);}
      }
      try{submit(0);}
      catch(error){clearTimeout(timer);delete batches[id];reject(error);}
    });
  }

  function doSearch(opts) {
    if (transport === "android") return androidSearch(opts);
    return httpPost("/search", Object.assign({_lane:"analysis"},opts));
  }

  function finish(job, value, err) {
    if (job.settled) return;
    job.settled = true;
    if (err) job.reject(err);
    else job.resolve(value);
  }

  function pump() {
    if (busy || !queue.length) return;
    const job = queue.shift();
    busy = true;
    currentJob = job;
    doSearch(job.opts).then(function (raw) {
      busy = false;
      currentJob = null;
      finish(job, job.cancelled ? null : normalize(raw));
      pump();
    }, function (err) {
      busy = false;
      currentJob = null;
      finish(job, null, err);
      pump();
    });
  }

  function search(opts, owner) {
    return new Promise(function (resolve, reject) {
      if(transport==="http" && owner==="play"){
        const job={owner:owner,resolve:resolve,reject:reject,settled:false};playJobs.add(job);
        httpPost("/search",Object.assign({_lane:"play"},opts)).then(function(raw){playJobs.delete(job);finish(job,normalize(raw));},function(error){playJobs.delete(job);finish(job,null,error);});return;
      }
      queue.push({ opts: opts, owner: owner, resolve: resolve, reject: reject, cancelled: false, settled: false });
      pump();
    });
  }

  function cancel(owner) {
    let stoppedPlay=false;playJobs.forEach(function(job){if(owner!==undefined && owner!==job.owner)return;finish(job,null);playJobs.delete(job);stoppedPlay=true;});if(stoppedPlay)httpPost("/stop",{lane:"play"}).catch(function(){});
    Object.keys(batches).forEach(function(id){const job=batches[id];if(owner!==undefined && owner!==job.owner)return;delete batches[id];clearTimeout(job.timer);cancelledBatches[id]=true;root.AndroidEngine.cancelReview(id);job.resolve(null);});
    queue = queue.filter(function (job) {
      if (owner !== undefined && job.owner !== owner) return true;
      finish(job, null);
      return false;
    });
    if (!currentJob || (owner !== undefined && currentJob.owner !== owner)) return;
    currentJob.cancelled = true;
    finish(currentJob, null);
    if (transport === "android") {
      if (root.AndroidEngine && root.AndroidEngine.stop) root.AndroidEngine.stop();
    } else {
      httpPost("/stop", {}).then(function () {}, function () {});
    }
  }

  function cancelAll() { cancel(); }

  function isAndroid() {
    return transport === "android";
  }

  return { init: init, search: search,batch:batch,hasBatch:function(){return Object.keys(batches).length>0;},cancel: cancel, cancelAll: cancelAll, isAndroid: isAndroid, normalize: normalize };
});
