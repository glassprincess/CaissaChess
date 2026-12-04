'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const assert = require('assert');
const {spawn} = require('child_process');
const Chess = require('../assets/web/chess.js');
const root = path.join(__dirname, '../assets/web');
const browser = process.env.BROWSER || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'fisher-ui-'));
const client=require('../tools/stockfish-client.js').createClient(process.env.STOCKFISH || 'stockfish');
let failEngine = false, proc, socket, server, count = 0, searchRequests = 0;
let botLine = [];
let puzzleSubset=null;
let replyDelay = 30;
const errors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run() {
  await client.init({threads:1,hash:64});
  server = http.createServer((req,res) => {
    if (req.method === 'POST') {
      let body=''; req.on('data', c=>body+=c); req.on('end', ()=> {
        res.setHeader('Content-Type','application/json');
        if (req.url !== '/search') return res.end('{"ok":true}');
        searchRequests++;
        client.search(Object.assign({},JSON.parse(body),{threads:1,hash:64})).then(result=>res.end(JSON.stringify(result)),error=>{res.statusCode=500;res.end(JSON.stringify({error:error.message}));});
      }); return;
    }
    if(req.url==='/puzzles.json'&&puzzleSubset){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({puzzles:puzzleSubset}));}
    const file=path.join(root, req.url === '/' ? 'index.html' : req.url);
    fs.readFile(file,(err,data)=>{if(!err&&file.endsWith('board.js'))data=data.toString()+`;var beforeCreate=FisherBoard.create;FisherBoard.create=function(el,opts){var api=beforeCreate(el,opts),beforeRender=api.render;api.render=function(st,o){var start=performance.now();beforeRender(st,o);window.__profile.renders.push({board:el.id||'trainer',ms:performance.now()-start});};return api;};`;res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':file.endsWith('.svg')?'image/svg+xml':'text/html');res.statusCode=err?404:200;res.end(err?'missing':data);});
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  proc=spawn(browser,['--headless=new','--no-first-run','--remote-debugging-port=19387','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let tabs;
  for(let i=0;i<250;i++){try{tabs=await (await fetch('http://127.0.0.1:19387/json')).json();break;}catch(e){await sleep(100);}}
  if(!tabs) throw Error('Браузер не запустился');
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>socket.addEventListener('open',r,{once:true}));
  let seq=0; const pending=new Map();
  socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
  function cdp(method,params){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}
  async function js(expression){const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
  async function click(id){await js(`document.getElementById(${JSON.stringify(id)}).click()`);await sleep(80);}
  async function newGame(){if(await js("!document.getElementById('playSetup').classList.contains('hidden')"))return;await click('playNew');if(await js("!!document.getElementById('confirmResign')")){await click('confirmResign');await until("!!document.getElementById('resultNew')");}if(await js("!!document.getElementById('resultNew')"))await click('resultNew');}
  async function playTap(from,to){await js(`(function(){var b=document.getElementById('playBoard'),r=b.getBoundingClientRect();function tap(s){var o={clientX:r.left+r.width*(s.charCodeAt(0)-97+.5)/8,clientY:r.top+r.height*(8-Number(s[1])+.5)/8,bubbles:true,isPrimary:true};b.dispatchEvent(new PointerEvent('pointerdown',o));window.dispatchEvent(new PointerEvent('pointerup',o));}tap(${JSON.stringify(from)});tap(${JSON.stringify(to)});})()`);}
  async function screenshot(name){if(!process.env.SCREENSHOT_DIR)return;fs.mkdirSync(process.env.SCREENSHOT_DIR,{recursive:true});const shot=await cdp('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(process.env.SCREENSHOT_DIR,name),Buffer.from(shot.data,'base64'));}
  async function until(expression){for(let i=0;i<250;i++){if(await js(expression))return;await sleep(40);}throw Error('Timeout: '+expression);}
  async function test(name,fn){try{await fn();console.log('ok   '+name);count++;}catch(e){console.error('FAIL '+name+'\n'+e.message);process.exitCode=1;}finally{failEngine=false;}}
  await cdp('Runtime.enable',{});
  await cdp('Page.enable',{});
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:"window.AndroidEngine={getAbi:function(){window.__abiReads=(window.__abiReads||0)+1;return 'arm64-v8a';},vibrate:function(kind){(window.__haptics||(window.__haptics=[])).push(kind);}};Object.defineProperty(navigator,'onLine',{get:function(){return !!window.__online;}});if(!localStorage.getItem('ux152.seeded')){localStorage.setItem('fisher.settings',JSON.stringify({level:3500,showArrow:true}));localStorage.setItem('ux152.seeded','1');}"});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`window.__profile={frames:[],motions:[],renders:[]};var animateBefore=Element.prototype.animate;Element.prototype.animate=function(frames,options){var animation=animateBefore.call(this,frames,options);if(this.classList.contains('pc')){var entry={board:this.closest('#playBoard')?'play':this.closest('[data-trainer=board]')?'trainer':'other',created:performance.now(),duration:options.duration,finish:false,cancel:false};window.__profile.motions.push(entry);animation.addEventListener('finish',function(){entry.finish=true;entry.finishedAt=performance.now();});animation.addEventListener('cancel',function(){entry.cancel=true;entry.cancelledAt=performance.now();});}return animation;};var lastFrame=null;function frame(now){if(lastFrame!==null)window.__profile.frames.push({ms:now-lastFrame,moving:!!document.querySelector('.pc.sliding')});lastFrame=now;requestAnimationFrame(frame);}requestAnimationFrame(frame);`});
  await cdp('Page.navigate' ,{url:'http://127.0.0.1:'+server.address().port+'/'});
  await sleep(600);
  assert.strictEqual(await js(`window.__abiReads`),1,'native ABI is read at startup');
  await js("document.getElementById('playTime').value='0:0'");
  await cdp('Emulation.setCPUThrottlingRate',{rate:6});await sleep(250);
  if(process.env.PROFILE){await cdp('Profiler.enable');await cdp('Profiler.start');}
  function stats(data){const moving=data.frames.filter(f=>f.moving).map(f=>f.ms),all=data.frames.map(f=>f.ms),render=data.renders.map(r=>r.ms);return {frames:data.frames.length,maxFrame:Math.max(...all).toFixed(1),maxMovingFrame:Math.max(...moving).toFixed(1),maxRender:Math.max(...render).toFixed(1),motions:data.motions.map(m=>({board:m.board,finish:m.finish,cancel:m.cancel,elapsed:Math.round((m.finishedAt||m.cancelledAt||0)-m.created)}))};}
  await js("window.__profile.frames=[];window.__profile.motions=[];window.__profile.renders=[];document.querySelector('#levelSeg [data-level=\"4000\"]').click()");await click('startGame');await playTap('e2','e4');
  await until("document.querySelectorAll('#playMoves .mv').length>=2");await sleep(400);
  const play=stats(await js('window.__profile'));console.log('Real Stockfish4000 app,6xCPU: '+JSON.stringify(play));assert(play.motions.some(m=>m.board==='play'&&m.finish&&!m.cancel),'actual bot sprite animation finishes');
  puzzleSubset=[require('../assets/web/puzzles.json').puzzles.find(p=>p.solution.length>=5)];await js("window.__profile.frames=[];window.__profile.motions=[];window.__profile.renders=[];document.querySelector('[data-tab=training]').click()");await until("!document.querySelector('[data-trainer=start]').disabled");await js("document.querySelector('[data-trainer=start]').click()");await until("document.querySelector('[data-trainer=feedback]').textContent.includes('Найдите')");await sleep(700);
  await js(`(function(){var u=${JSON.stringify(puzzleSubset[0].solution[0])},b=document.querySelector('[data-trainer=board]'),r=b.getBoundingClientRect();function tap(file,rank){var o={clientX:r.left+r.width*(file+.5)/8,clientY:r.top+r.height*(7-rank+.5)/8,bubbles:true,isPrimary:true};b.dispatchEvent(new PointerEvent('pointerdown',o));window.dispatchEvent(new PointerEvent('pointerup',o));}tap(u.charCodeAt(0)-97,Number(u[1])-1);tap(u.charCodeAt(2)-97,Number(u[3])-1);})()`);
  await until("document.querySelector('[data-trainer=feedback]').textContent.includes('продолжение')");await sleep(400);
  const trainer=stats(await js('window.__profile'));console.log('Real Stockfish trainer app,6xCPU: '+JSON.stringify(trainer));assert(trainer.motions.filter(m=>m.board==='trainer'&&m.finish&&!m.cancel).length>=3,'setup, human and opponent trainer animations finish');
  assert.deepStrictEqual(errors,[]);
  if(process.env.PROFILE){const result=await cdp('Profiler.stop');fs.writeFileSync(process.env.PROFILE,JSON.stringify(result.profile));}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  client.quit();if(socket)socket.close();if(proc)proc.kill();if(server)server.closeAllConnections();if(server)server.close();
  await sleep(300);try{fs.rmSync(profile,{recursive:true,force:true});}catch(e){}
});
