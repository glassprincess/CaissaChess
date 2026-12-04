"use strict";
const assert=require("assert"),fs=require("fs"),vm=require("vm"),EventEmitter=require("events"),path=require("path");
const commands=[],proc=new EventEmitter();proc.stdout=new EventEmitter();proc.stderr=new EventEmitter();proc.kill=()=>{};
proc.stdin={writable:true,write(text){
 const cmd=text.trim();commands.push(cmd);
 if(cmd==='uci')process.nextTick(()=>proc.stdout.emit('data',Buffer.from('uciok\n')));
 if(cmd==='isready')process.nextTick(()=>proc.stdout.emit('data',Buffer.from('readyok\n')));
 if(cmd.startsWith('go '))process.nextTick(()=>proc.stdout.emit('data',Buffer.from([
  'info depth 10 multipv 1 score cp 20 pv e2e4 e7e5',
  'info depth 10 multipv 2 score cp 10 pv d2d4 d7d5',
  'info depth 10 multipv 1 score cp 100 lowerbound pv e2e4',
  'info depth 11 multipv 1 score cp 100 lowerbound pv e2e4',
  'info depth 11 multipv 1 score cp 30 pv g1f3',
  'bestmove g1f3',''].join('\n'))));
}};
const context={module:{exports:{}},require(name){if(name==='child_process')return {spawn(){return proc;}};return require(name);},Buffer,setTimeout,clearTimeout,console};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../tools/stockfish-client.js'),'utf8'),context);
(async()=>{
 const client=context.module.exports.createClient('fixture');await client.init();
 const result=await client.search({multipv:2,depth:12,threads:1,hash:16});
 assert.strictEqual(result.lines.length,2);
 assert.ok(result.lines.every(line=>line.depth===10),'PC transport mixed an unfinished next depth into a complete MultiPV set');
 assert.ok(commands.includes('setoption name Threads value 1'),'Threads option was ignored');
 assert.ok(commands.includes('setoption name Hash value 16'),'Hash option was ignored');
 assert.strictEqual(result.lines[0].score.value,20);
 assert.strictEqual(result.bestmove,'e2e4','best move must belong to the completed scored snapshot');
 client.quit();console.log('ok   PC UCI coherent complete-depth snapshots, bounds and Threads/Hash configuration');
})().catch(err=>{console.error(err);process.exitCode=1;});
