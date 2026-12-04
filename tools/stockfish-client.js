/* Постоянный процесс Stockfish и разбор UCI-вывода. Для PC-тестов. */
"use strict";
const { spawn } = require("child_process");
const os = require("os");

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function createClient(binPath) {
  const proc = spawn(binPath, [], { stdio: ["pipe", "pipe", "pipe"] });
  let buf = "";
  let queue = Promise.resolve();
  let current = null;
  const waiters = [];
  let eloMin = 1320, eloMax = 3190;
  let threads=0,hash=0;

  function configure(opts) {
    const cores=Math.max(1,Math.min(8,os.availableParallelism?os.availableParallelism():os.cpus().length));
    const maxHash=Math.max(16,Math.min(512,Math.floor(os.totalmem()/(16*1024*1024))));
    const requestedThreads=Number(opts.threads),requestedHash=Number(opts.hash);
    const nextThreads=opts.threads===undefined&&threads?threads:
      Math.max(1,Math.min(cores,Number.isFinite(requestedThreads)&&requestedThreads>0?Math.floor(requestedThreads):4));
    const nextHash=opts.hash===undefined&&hash?hash:
      Math.max(16,Math.min(maxHash,Number.isFinite(requestedHash)&&requestedHash>0?Math.floor(requestedHash):os.totalmem()>=6*1024*1024*1024?128:64));
    if(nextThreads!==threads){command("setoption name Threads value "+nextThreads);threads=nextThreads;}
    if(nextHash!==hash){command("setoption name Hash value "+nextHash);hash=nextHash;}
  }

  function command(s) {
    if (!proc.stdin.writable) return;
    proc.stdin.write(s + "\n");
  }

  function waitFor(token, ms) {
    return new Promise(function (resolve, reject) {
      const w = { token: token, resolve: resolve, reject: reject };
      const timer = setTimeout(function () {
        const i = waiters.indexOf(w);
        if (i >= 0) waiters.splice(i, 1);
        reject(new Error("timeout: " + token));
      }, ms);
      w.timer = timer;
      waiters.push(w);
    });
  }

  function parseInfo(line) {
    const t = line.split(/\s+/);
    if(t.includes("lowerbound")||t.includes("upperbound"))return null;
    let multipv = 1, depth = 0, type = "cp", value = 0, pvAt = -1;
    for (let i = 0; i < t.length; i++) {
      if (t[i] === "multipv") multipv = parseInt(t[i + 1], 10) || 1;
      else if (t[i] === "depth") depth = parseInt(t[i + 1], 10) || 0;
      else if (t[i] === "score") { type = t[i + 1] || "cp"; value = parseInt(t[i + 2], 10) || 0; }
      else if (t[i] === "pv") { pvAt = i + 1; break; }
    }
    if (pvAt < 0) return null;
    return { multipv: multipv, depth: depth, score: { type: type, value: value }, pv: t.slice(pvAt) };
  }

  function handle(line) {
    const eloRange = /^option name UCI_Elo .* min (\d+) max (\d+)/.exec(line);
    if (eloRange) {
      eloMin = Number(eloRange[1]);
      eloMax = Math.max(eloMin, Number(eloRange[2]));
    }
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].token === line.trim()) {
        clearTimeout(waiters[i].timer);
        waiters[i].resolve();
        waiters.splice(i, 1);
      }
    }
    if (!current) return;
    if (line.indexOf("bestmove") === 0) {
      const best = line.split(" ")[1] || "";
      clearTimeout(current.timer);
      const done = current;
      current = null;
      const coherent=done.complete || Array.from(done.depths.values()).sort(function(a,b){
          return b.size-a.size || b.values().next().value.depth-a.values().next().value.depth;
        }).slice(0,1).flatMap(function(lines){return Array.from(lines.values()).sort(function(a,b){return a.multipv-b.multipv;});});
      done.resolve({bestmove:done.preferSnapshot && coherent[0] && coherent[0].pv[0]?coherent[0].pv[0]:(best === "(none)" ? "" : best),lines:coherent});
      return;
    }
    if (line.indexOf("info") === 0 && line.indexOf(" pv ") >= 0) {
      const info = parseInfo(line);
      if (info) {
        let atDepth=current.depths.get(info.depth);
        if(!atDepth){atDepth=new Map();current.depths.set(info.depth,atDepth);}
        atDepth.set(info.multipv,info);
        if(Array.from({length:current.multipv},function(_,i){return i+1;}).every(function(i){return atDepth.has(i);})&&
          (!current.complete||info.depth>=current.complete[0].depth)) {
          current.complete=Array.from(atDepth.values()).sort(function(a,b){return a.multipv-b.multipv;});
        }
        while(current.depths.size>4)current.depths.delete(Math.min.apply(null,Array.from(current.depths.keys())));
      }
    }
  }

  proc.stdout.on("data", function (chunk) {
    buf += chunk.toString("utf8");
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, "");
      buf = buf.slice(idx + 1);
      handle(line);
    }
  });
  proc.stderr.on("data", function () {});
  proc.on("exit", function () {
    if (current) {
      clearTimeout(current.timer);
      const done = current;
      current = null;
      done.reject(new Error("engine exited"));
    }
  });

  async function init(opts) {
    command("uci");
    await waitFor("uciok", 20000);
    configure(opts||{threads:2,hash:64});
    command("isready");
    await waitFor("readyok", 20000);
  }

  function search(opts) {
    const run = async function () {
      const fen=opts.fen||START;
      if(typeof fen!=="string"||fen.length>256||/[\r\n]/.test(fen))throw new Error("Invalid FEN");
      configure(opts);
      const ready=waitFor("readyok",20000);
      command("isready");
      await ready;
      return new Promise(function (resolve, reject) {
        const multipv = Math.max(1,Math.min(32,Math.floor(Number(opts.multipv)||1)));
        const elo = Number(opts.elo);
        const limited = Number.isFinite(elo) && elo > 0;
        command("setoption name UCI_LimitStrength value " + limited);
        if (limited) command("setoption name UCI_Elo value " + Math.max(eloMin, Math.min(eloMax, Math.round(elo))));
        command("setoption name Skill Level value " + (opts.skill === undefined ? 20 : opts.skill));
        command("setoption name MultiPV value " + multipv);
        command("position fen " + fen);
        current = { depths: new Map(), complete:null, multipv:multipv,preferSnapshot:multipv>1 && !limited && (opts.skill===undefined || opts.skill===20), resolve: resolve, reject: reject };
        current.timer = setTimeout(function () {
          if (current) command("stop");
        }, 180000);
        const depth = opts.depth || 0;
        const movetime = opts.movetime || 0;
        let go = "go ";
        if (depth) go += "depth " + depth + " ";
        if (movetime) go += "movetime " + movetime;
        if (!depth && !movetime) go += "depth 12";
        command(go);
      });
    };
    const p = queue.then(run, run);
    queue = p.then(function () {}, function () {});
    return p;
  }

  function stop() {
    if (current) command("stop");
  }

  function quit() {
    try { command("quit"); } catch (e) {}
    setTimeout(function () { try { proc.kill(); } catch (e) {} }, 300);
  }

  return { init: init, search: search, stop: stop, quit: quit };
}

module.exports = { createClient: createClient, START: START };
