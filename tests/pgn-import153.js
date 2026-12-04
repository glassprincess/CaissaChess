"use strict";
const assert=require("assert"),Pgn=require("../assets/web/pgn.js"),Chess=require("../assets/web/chess.js"),Import=require("../assets/web/pgn-import.js");
async function run(){
 let parses=0,replays=0;const parse=Pgn.parse,findMove=Chess.findMove;
 Pgn.parse=function(text){parses++;return parse(text);};Chess.findMove=function(s,t){replays++;return findMove(s,t);};
 const note='{'+ 'catalogue '.repeat(60)+'} ';
 const text=Array.from({length:1000},(_,i)=>'[Event "Game '+i+'"]\n[White "White '+i+'"]\n[Black "Black '+i+'"]\n\n'+note+'1. e4 e5 2. Nf3 Nc6 *').join('\n\n');
 const importer=Import.create({Worker:null});
 const catalogue=await importer.inspect(text);
 assert.equal(catalogue.games.length,1000,'inspection lists all games without replay');
 assert.deepEqual(catalogue.errors,[]);assert.equal(catalogue.games[713].index,713);assert.equal(catalogue.games[713].headers.White,'White 713');
 assert.equal(parses,0,'inspection must not invoke full PGN parse');assert.equal(replays,0,'inspection never replays a move');
 assert(!('moves' in catalogue.games[0]),'catalogue does not retain per-ply positions');
 const selected=await importer.parse(713);assert(selected.ok);assert.equal(selected.headers.Event,'Game 713');assert.equal(selected.moves.length,4);
 assert.equal(parses,1,'only selected chunk is parsed');assert.equal(replays,4);
 await assert.rejects(importer.parse(-1),/index/i);await assert.rejects(importer.parse(1000),/index/i);
 await importer.inspect('[Event "broken"]\n[FEN "broken"]\n\n1. e4 *');
 const invalid=await importer.parse(0);assert(!invalid.ok);assert(/FEN/.test(invalid.error));
 await importer.inspect('[Event "invalid move"]\n\n1. e4 e5 2. Qz9 *');assert(!(await importer.parse(0)).ok);
 const abandoned=importer.inspect(text);importer.cancel();assert.equal(await abandoned,null,'cancel settles pending inspection');
 const afterCancel=await importer.inspect('[Event "new"]\n\n1. d4 d5 *');assert.equal(afterCancel.games.length,1);assert.equal((await importer.parse(0)).headers.Event,'new');
 const pending=importer.parse(0);importer.cancel();assert.equal(await pending,null,'cancel settles pending selected replay');
 const oversized=await importer.inspect('x'.repeat(8*1024*1024+1));assert(oversized.errors.length);assert.equal(oversized.games.length,0);
 const multibyte=await importer.inspect('я'.repeat(5*1024*1024));assert(multibyte.errors.length,'eight MiB is a byte limit');
 assert((await importer.inspect('  ')).errors.length,'empty catalogue reports an error');
 Pgn.parse=parse;Chess.findMove=findMove;
 console.log('PGN import fallback: 1000-game header-only catalogue, single replay, invalid FEN/move, cancellation, byte limit passed');
}
const Thread=require("worker_threads").Worker,path=require("path");
class BrowserWorker {
 constructor(file){
  this.thread=new Thread(`const {parentPort,workerData}=require('worker_threads'),fs=require('fs'),path=require('path'),vm=require('vm');
   const context=vm.createContext({setTimeout,clearTimeout,console,postMessage:message=>parentPort.postMessage(message)});context.self=context;
   context.importScripts=function(){Array.prototype.forEach.call(arguments,function(file){vm.runInContext(fs.readFileSync(path.join(workerData.web,file),'utf8'),context,{filename:file});});};
   context.importScripts(workerData.file);parentPort.on('message',message=>context.onmessage({data:message}));`,{eval:true,workerData:{web:path.join(__dirname,'../assets/web'),file:file}});
  this.thread.on('message',data=>{if(this.onmessage)this.onmessage({data:data});});this.thread.on('error',error=>{if(this.onerror)this.onerror(error);});
 }
 postMessage(value){this.thread.postMessage(value);}
 terminate(){return this.thread.terminate();}
}
async function workerChecks(){
 const importer=Import.create({Worker:BrowserWorker});
 const many=Array.from({length:1000},(_,i)=>'[Event "Worker '+i+'"]\n\n1. d4 d5 *').join('\n\n');
 const old=importer.inspect(many), fresh=importer.inspect(many);assert.equal(await old,null,'new file terminates old worker and settles old inspection');
 const catalogue=await fresh;assert.equal(catalogue.games.length,1000);assert.equal(catalogue.games[999].headers.Event,'Worker 999');assert(!('moves' in catalogue.games[999]));
 const selected=await importer.parse(999);assert(selected.ok);assert.equal(selected.headers.Event,'Worker 999');assert.equal(selected.moves[0].uci,'d2d4');
 const cancelled=importer.parse(0);importer.cancel();assert.equal(await cancelled,null,'terminating worker settles pending replay');
 assert.equal((await importer.inspect('[FEN "broken"]\n\n1. e4 *')).games.length,1);assert(!(await importer.parse(0)).ok);importer.cancel();
 class FailedWorker extends BrowserWorker {constructor(){super('missing-pgn-import-worker.js');}}
 const failed=Import.create({Worker:FailedWorker});await assert.rejects(failed.inspect('1. e4 *'),/ENOENT/);failed.cancel();
 console.log('PGN import worker: 1000 catalogue entries, selected replay, replacement/cancel, invalid FEN, worker failure passed');
}
run().then(workerChecks).catch(error=>{console.error(error);process.exitCode=1;});
