(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./move-classification.js") : root.FisherMoveClassification,
    node ? require("./review.js") : root.MoveReview);
  if (node) module.exports = api;
  else root.FisherReviewPipeline = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Classification, MR) {
  "use strict";
  // Search callbacks identify their engine instance: never share evaluations across engines.
  const caches = new WeakMap();
  const batchCaches=new WeakMap();
  function runBatch(rows, options) {
    const deep=(options.depth || 14)>=18, cancelled=options.isCancelled || function(){return false;};
    const evals=new Array(rows.length+1), needed=new Set(), plan=[], queries=[];
    let baseCount=0, receivedBase=0, baseReady=false;
    const history=rows.length?[rows[0].fenBefore].concat(rows.map(function(row){return row.fenAfter;})):[];
    const terminals=new Map();
    rows.forEach(function(row,i){if(!row.book && row.legalCount!==1){needed.add(i);needed.add(i+1);}});
    if(rows.length)needed.add(rows.length);
    function add(i,multipv,depth,movetime,stage){
      const fen=i===rows.length?rows[i-1].fenAfter:rows[i].fenBefore;
      if(!terminals.has(i))terminals.set(i,Classification.terminal(fen,history.slice(0,i+1)));
      const terminal=terminals.get(i);
      if(terminal){evals[i]=terminal;if(options.onPosition)options.onPosition(i,terminal);return;}
      plan.push({position:i,stage:stage});queries.push({fen:fen,multipv:multipv,depth:depth,movetime:movetime});
    }
    needed.forEach(function(i){add(i,1,deep?14:12,deep?70:35,"base");});
    baseCount=plan.length;
    rows.forEach(function(row,i){
      if(row.book || row.legalCount===1)return;
      const sacrifice=row.sacrifice>=2;
      if(deep || sacrifice || /x/.test(row.san || "")){
        add(i,3,18,deep?Math.max(250,Math.min(1500,options.deepMs || 600)):(sacrifice?250:80),"refine");
        if(sacrifice)add(i+1,1,18,deep?Math.max(250,Math.min(1500,options.deepMs || 600)):180,"refine");
      }
    });
    if(deep && rows.length)add(rows.length,1,18,Math.max(250,Math.min(1500,options.deepMs || 600)),"refine");
    const engineKey=options.engineKey || options.batchSearch;
    let cache=batchCaches.get(engineKey);if(!cache){cache=new Map();batchCaches.set(engineKey,cache);}
    const cacheKey=JSON.stringify([queries,rows.map(function(row){return row.fenAfter;}),options.cachePolicy || ""]);
    const cached=!options.resume && cache.get(cacheKey);
    if(cached && !cancelled()){
      cached.forEach(function(value,i){evals[i]=value;if(value && options.onPosition)options.onPosition(i,value);});
      if(options.onBase)options.onBase(evals.slice());if(options.onProgress)options.onProgress(1,1,"refine");return Promise.resolve(evals);
    }
    const received=new Set();
    function publish(index,result){
      if(cancelled() || !plan[index] || !result || received.has(index))return;
      if(!result.lines || !result.lines[0] || !result.lines[0].eval)throw new Error("Движок не вернул оценку позиции");
      received.add(index);evals[plan[index].position]=result;
      if(options.onPosition)options.onPosition(plan[index].position,result);
      if(index<baseCount)receivedBase++;
      if(!baseReady && receivedBase===baseCount){baseReady=true;if(options.onBase)options.onBase(evals.slice());}
      if(options.onProgress)options.onProgress(received.size,plan.length,plan[index].stage);
    }
    if(cancelled())return Promise.resolve(null);
    if(!baseCount){baseReady=true;if(options.onBase)options.onBase(evals.slice());}
    if(!queries.length)return Promise.resolve(evals);
    return options.batchSearch(queries,function(data){publish(data.index,data.result);}).then(function(results){
      if(cancelled() || !results)return null;
      results.forEach(function(result,i){publish(i,result);});
      if(received.size!==plan.length)throw new Error("Неполный ответ движка");
      if(cache.size>=8)cache.delete(cache.keys().next().value);cache.set(cacheKey,evals.slice());
      return evals;
    },function(error){
      (error.results || []).forEach(function(result,i){publish(i,result);});
      error.evals=evals;throw error;
    });
  }
  function run(rows, options) {
    if(options.batchSearch)return runBatch(rows,options);
    const search = options.search, depth = options.depth || 14, deep = depth >= 18;
    const cancelled = options.isCancelled || function () { return false; };
    const engineKey = options.engineKey || search;
    let cache = caches.get(engineKey);
    if (!cache) { cache = new Map(); caches.set(engineKey, cache); }
    const evals = new Array(rows.length + 1), needed = new Set();
    rows.forEach(function (row, i) { if (!row.book && row.legalCount !== 1) { needed.add(i); needed.add(i + 1); } });
    if (rows.length) needed.add(rows.length);
    function evaluate(i, multipv, target, movetime) {
      if (cancelled()) return Promise.resolve(null);
      const fen = i === rows.length ? rows[i - 1].fenAfter : rows[i].fenBefore;
      const history = [rows[0].fenBefore].concat(rows.slice(0, i).map(function (row) { return row.fenAfter; }));
      const terminal = Classification.terminal(fen, history);
      const key = [fen, depth, deep ? "deep-v1" : "fast-v2", multipv, target, movetime].join("|");
      const saved = terminal || cache.get(key);
      return (saved ? Promise.resolve(saved) : search({fen:fen, multipv:multipv, depth:target, movetime:movetime})).then(function (result) {
        if (cancelled()) return null;
        if (!result || !result.lines || !result.lines[0] || !result.lines[0].eval) throw new Error("Движок не вернул оценку позиции");
        if (!saved) { if (cache.size >= 512) cache.delete(cache.keys().next().value); cache.set(key, result); }
        evals[i] = result;
        if (options.onPosition) options.onPosition(i, result);
        return result;
      });
    }
    function progress(done, total, stage) { if (options.onProgress) options.onProgress(done, total, stage); }
    function base(i) {
      if (cancelled()) return Promise.resolve(null);
      if (i > rows.length) return refine();
      const task = rows.length && needed.has(i) ? evaluate(i, deep ? 3 : 1, deep ? depth : 12, deep ? 2000 : 35) : Promise.resolve(true);
      return task.then(function (res) {
        if (!res || cancelled()) return null;
        progress(i + 1, rows.length + 2, "base");
        return base(i + 1);
      });
    }
    function refine() {
      if (deep) { progress(rows.length + 1, rows.length + 1, "refine"); return Promise.resolve(evals); }
      if(options.onBase)options.onBase(evals.slice());
      const indexes = [];
      rows.forEach(function (row, i) {
        const before = evals[i], after = evals[i + 1];
        if (row.book || row.legalCount === 1 || !before || !after || before.terminal) return;
        const cp0 = MR.scoreToCp(before.lines[0].eval), cp1 = -MR.scoreToCp(after.lines[0].eval);
        const loss = Math.max(0, MR.winPercent(cp0) - MR.winPercent(cp1));
        if (row.sacrifice >= 2 || (loss > 8 && loss < 24) ||
            (/x/.test(row.san || "") && row.uci === before.bestmove && Math.abs(cp0) < 600) ||
            before.lines[0].eval.type === "mate" || after.lines[0].eval.type === "mate") indexes.push(i);
      });
      const total = rows.length + 1 + indexes.length;
      progress(rows.length + 1, total, "refine");
      function next(j) {
        if (cancelled()) return Promise.resolve(null);
        if (j >= indexes.length) return Promise.resolve(evals);
        const i = indexes[j], sacrifice = rows[i].sacrifice >= 2;
        return evaluate(i, 3, depth + (sacrifice ? 4 : 2), sacrifice ? 250 : 120).then(function (res) {
          if (!res || cancelled()) return null;
          const verified = res.lines.some(function (line) { return line.move === rows[i].uci; });
          if (sacrifice && !verified) return evaluate(i + 1, 1, depth + 4, 180);
          return res;
        }).then(function (res) {
          if (!res || cancelled()) return null;
          progress(rows.length + 2 + j, total, "refine");
          return next(j + 1);
        });
      }
      return next(0);
    }
    return Promise.resolve().then(function () { return cancelled() ? null : base(0); });
  }
  return {run};
});
