(function (root, factory) {
  const Pgn = typeof module === "object" && module.exports ? require("./pgn.js") : root.FisherPgn;
  const api = factory(root, Pgn);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PgnImport = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root, Pgn) {
  "use strict";
  const LIMIT = 8 * 1024 * 1024;
  function oversized(text) {
    if (text.length > LIMIT) return true;
    let bytes = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 128) bytes++;
      else if (code < 2048) bytes += 2;
      else if (code >= 55296 && code <= 56319 && i + 1 < text.length && text.charCodeAt(i + 1) >= 56320 && text.charCodeAt(i + 1) <= 57343) { bytes += 4; i++; }
      else bytes += 3;
      if (bytes > LIMIT) return true;
    }
    return false;
  }
  function headers(raw) {
    const result = {}, tags = /^\s*\[([A-Za-z0-9_]+)\s+"([^"\n]*)"\]/gm;
    let match;
    while ((match = tags.exec(raw))) result[match[1]] = match[2];
    return result;
  }
  function create(options) {
    options = options || {};
    const Worker = options.Worker === undefined ? root.Worker : options.Worker;
    let worker = null, chunks = [], count = 0, sequence = 0, generation = 0;
    let jobs = Object.create(null);
    function settle(error) {
      const pending = jobs; jobs = Object.create(null);
      Object.keys(pending).forEach(function (id) {
        clearTimeout(pending[id].timer);
        if (error) pending[id].reject(error); else pending[id].resolve(null);
      });
    }
    function cancel() {
      generation++; chunks = []; count = 0;
      if (worker) worker.terminate(); worker = null;
      settle(null);
    }
    function send(type, value) {
      return new Promise(function (resolve, reject) {
        if (!worker) {
          try { worker = new Worker("pgn-import-worker.js"); } catch (error) { reject(error); return; }
          const current = worker;
          worker.onmessage = function (event) {
            if (worker !== current) return;
            const message = event.data, job = jobs[message.id];
            if (!job) return;
            delete jobs[message.id];
            if (message.error) job.reject(new Error(message.error)); else job.resolve(message.result);
          };
          worker.onerror = function (event) {
            if (worker !== current) return;
            current.terminate(); worker = null; chunks = []; count = 0; generation++;
            settle(new Error(event.message || "PGN import worker failed"));
          };
          worker.onmessageerror = function () { if (worker === current) worker.onerror({message:"Invalid PGN worker response"}); };
        }
        const id = ++sequence;
        jobs[id] = {resolve:resolve,reject:reject};
        try { worker.postMessage({id:id,type:type,value:value}); }
        catch (error) { delete jobs[id]; reject(error); }
      });
    }
    function later(operation) {
      return new Promise(function (resolve, reject) {
        const id = ++sequence, gen = generation;
        jobs[id] = {resolve:resolve,reject:reject,timer:setTimeout(function () {
          delete jobs[id];
          if (gen !== generation) { resolve(null); return; }
          try { resolve(operation()); } catch (error) { reject(error); }
        },0)};
      });
    }
    return {cancel:cancel,inspect:function (text) {
      cancel();
      if (typeof text !== "string") return Promise.resolve({games:[],errors:["PGN text is required"]});
      if (oversized(text)) return Promise.resolve({games:[],errors:["PGN exceeds 8 MiB"]});
      const gen = generation;
      const request = Worker ? send("inspect",text) : later(function () {
        chunks = Pgn.splitGames(text);
        return {games:chunks.map(function (raw,index) { return {index:index,headers:headers(raw)}; }),errors:chunks.length ? [] : ["Empty PGN"]};
      });
      return request.then(function (result) { if (gen !== generation) return null; if (result) count=result.games.length; return result; });
    },parse:function (index) {
      if (!Number.isInteger(index) || index < 0 || index >= count) return Promise.reject(new Error("Invalid PGN game index"));
      return Worker ? send("parse",index) : later(function () { return Pgn.parse(chunks[index]).games[0]; });
    }};
  }
  return {create:create};
});
