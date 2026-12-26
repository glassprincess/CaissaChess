(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CaissaPuzzleProvider = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const KEY = "caissa.trainer.puzzles.v1";
  const RECENT_KEY = "caissa.trainer.recent.v1";
  const SOLVED_KEY = "caissa.trainer.solved.v1";
  function matches(p, range) { return range === "easy" ? p.rating < 1400 : range === "medium" ? p.rating >= 1400 && p.rating < 1900 : range === "hard" ? p.rating >= 1900 : true; }
  function valid(p, Chess) {
    try {
      if (!p || !/^[a-zA-Z0-9]{5}$/.test(p.id) || typeof p.fen !== "string" || !Number.isFinite(p.rating) || p.rating < 600 || p.rating > 2400 || !Array.isArray(p.solution) || !p.solution.length || p.solution.length > 40 || !Array.isArray(p.themes)) return false;
      let state = Chess.fromFen(p.fen);
      return [p.setup].concat(p.solution).every(function (uci) {
        if (typeof uci !== "string" || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return false;
        const move = Chess.legalMoves(state).find(function (m) { return Chess.uci(m) === uci; });
        if (!move) return false; state = Chess.apply(state, move); return true;
      });
    } catch (e) { return false; }
  }
  function normalize(json, Chess, Pgn) {
    try {
      if (!json || !json.game || !json.puzzle || typeof json.game.pgn !== "string" || json.game.pgn.length > 30000) return null;
      const parsed = Pgn.parse(json.game.pgn), game = parsed.games[0];
      if (parsed.errors.length || !game || !game.moves.length) return null;
      const last = game.moves[game.moves.length-1], p = json.puzzle;
      const item = {id:p.id,fen:last.fenBefore,setup:last.uci,solution:p.solution,rating:p.rating,themes:p.themes,sourceURL:"https://lichess.org/training/"+p.id,gameURL:"https://lichess.org/"+json.game.id,online:true};
      return valid(item,Chess) ? item : null;
    } catch (e) { return null; }
  }
  function create(options) {
    const Chess = options.Chess, Pgn = options.Pgn, now = options.now || Date.now;
    let cache = [], blockedUntil = 0, pending = null, ready = null, recent = {}, generation = 0;
    const random = options.random || Math.random;
    const solved = new Set();
    try {
      const ids = JSON.parse(options.storage.getItem(SOLVED_KEY) || "[]");
      if (Array.isArray(ids)) ids.forEach(function(id){if (/^[a-zA-Z0-9]{5}$/.test(id)) solved.add(id);});
    } catch (e) {}
    function markSolved(id) {
      if (!/^[a-zA-Z0-9]{5}$/.test(id) || solved.has(id)) return;
      solved.add(id);
      try { options.storage.setItem(SOLVED_KEY,JSON.stringify(Array.from(solved))); } catch (e) {}
    }
    let countedPool, countedTotal = -1, offlineSolved = 0;
    function stats(offline) {
      if (countedPool !== offline || countedTotal !== solved.size) {
        countedPool = offline;
        countedTotal = solved.size;
        offlineSolved = 0;
        for (const puzzle of offline || []) if (solved.has(puzzle.id)) offlineSolved++;
      }
      return {total:solved.size, offline:offlineSolved};
    }
    try { const saved=JSON.parse(options.storage.getItem(KEY) || "[]"); if (Array.isArray(saved)) cache=saved.slice(0,100).filter(function (p) { return valid(p,Chess); }); } catch (e) {}
    try { const saved=JSON.parse(options.storage.getItem(RECENT_KEY) || "{}"); if (saved && typeof saved === "object" && !Array.isArray(saved)) recent=saved; } catch (e) {}
    function seen(range) { if (!Array.isArray(recent[range])) recent[range]=[]; return recent[range]; }
    function selected(item, range) {
      if (!item) return null;
      const used=seen(range); used.push(item.id); recent[range]=used.slice(-4096);
      try { options.storage.setItem(RECENT_KEY,JSON.stringify(recent)); } catch (e) {}
      return item;
    }
    const pools = new Map();
    function fallback(range, offline, exclude) {
      const used = seen(range);
      let entry = pools.get(range);
      if (!entry || entry.offline !== offline || entry.cache !== cache || entry.total !== solved.size) {
        const ids = new Set();
        const pool = (offline || []).concat(cache).filter(function(p) {
          if (!matches(p,range) || ids.has(p.id)) return false;
          ids.add(p.id);
          return true;
        });
        const fresh = pool.filter(p => !solved.has(p.id));
        entry = {offline,cache,total:solved.size,items:fresh.length ? fresh : pool};
        pools.set(range,entry);
      }
      const candidates = exclude ? entry.items.filter(p => p.id !== exclude) : entry.items;
      const usedIds = new Set(used);
      let available=candidates.filter(function(p){return !usedIds.has(p.id);});
      if (!available.length && candidates.length) {
        const previous=used[used.length-1]; recent[range]=[];
        available=candidates.filter(function (p) { return candidates.length===1 || p.id!==previous; });
      }
      return selected(available[Math.floor(random()*available.length)] || null,range);
    }
    function remember(item) {
      cache=cache.filter(function (p) { return p.id !== item.id; }); cache.unshift(item); cache=cache.slice(0,100);
      try { options.storage.setItem(KEY,JSON.stringify(cache)); } catch (e) {}
    }
    function onlineAllowed() { return options.fetch && (!options.isOnline || options.isOnline()) && now() >= blockedUntil; }
    function prefetch(range) {
      if (!onlineAllowed()) return Promise.resolve(null);
      if (ready && ready.range === range) return Promise.resolve(ready.item);
      if (pending && pending.range === range) return pending.promise;
      if (pending) { pending.cancel(); pending = null; }
      ready = null;
      const abort = typeof AbortController !== "undefined" ? new AbortController() : null;
      const difficulty = range === "easy" ? "easier" : range === "hard" ? "harder" : "normal";
      let timeout, job, cancelRequest;
      const expired = new Promise(function (_, reject) { timeout=setTimeout(function () { if (abort) abort.abort(); reject(new Error("timeout")); },4000); });
      const cancelled = new Promise(function (resolve) { cancelRequest=resolve; });
      const request = Promise.resolve().then(function () { return options.fetch("https://lichess.org/api/puzzle/next?difficulty="+difficulty,{signal:abort ? abort.signal : undefined,credentials:"omit",headers:{Accept:"application/json"}}); }).then(function (response) {
        if (pending !== job) throw new Error("cancelled");
        if (response.status === 429) { blockedUntil=now()+60000; throw new Error("rate limit"); }
        if (!response.ok) throw new Error("puzzle request");
        const length=response.headers && response.headers.get("content-length");
        if (length && Number(length)>100000) throw new Error("oversize puzzle");
        return response.json();
      }).then(function (json) {
        if (JSON.stringify(json).length>100000) throw new Error("oversize puzzle");
        const item=normalize(json,Chess,Pgn); if (!item) throw new Error("invalid puzzle");
        return item;
      });
      job = {range:range,cancel:function () { clearTimeout(timeout); if (abort) abort.abort(); cancelRequest(null); }};
      job.promise=Promise.race([request,expired,cancelled]).then(function (item) {
        if (pending !== job || !item || solved.has(item.id)) return null;
        remember(item); ready={range:range,item:item}; return item;
      }).catch(function () {
        if (pending === job) blockedUntil=Math.max(blockedUntil,now()+30000);
        return null;
      }).then(function (item) { clearTimeout(timeout); if (pending === job) pending=null; return item; });
      pending=job;
      return job.promise;
    }
    return {markSolved:markSolved,stats:stats,prefetch:prefetch,cancel:function () { generation++; },next:function (range, offline) {
      const gen=generation;
      function choose(item) {
        if (gen !== generation) return null;
        if (item && !solved.has(item.id) && matches(item,range) && seen(range).indexOf(item.id)<0) {
          if (ready && ready.item === item) ready=null;
          return selected(item,range);
        }
        if (ready && ready.item === item) ready=null;
        return fallback(range,offline,item && item.id);
      }
      if (ready && ready.range === range) return Promise.resolve(choose(ready.item));
      if (!onlineAllowed()) return Promise.resolve(choose(null));
      const request=prefetch(range);
      if (!(offline || []).some(function (p) { return matches(p,range); }) && !cache.some(function (p) { return matches(p,range); })) return request.then(choose);
      let timeout;
      const grace=new Promise(function (resolve) { timeout=setTimeout(function () { resolve(null); },150); });
      return Promise.race([request,grace]).then(function (item) { clearTimeout(timeout); return choose(item); });
    }};
  }
  return {create:create,normalize:normalize};
});
