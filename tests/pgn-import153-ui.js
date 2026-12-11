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
let failEngine = false, proc, socket, server, count = 0, searchRequests = 0;
let botLine = [];
let puzzleSubset=null;
let replyDelay = 30;
const errors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run() {
  server = http.createServer((req,res) => {
    if (req.method === 'POST') {
      let body=''; req.on('data', c=>body+=c); req.on('end', ()=> {
        res.setHeader('Content-Type','application/json');
        if (req.url !== '/search') return res.end('{"ok":true}');
        searchRequests++;
        if (failEngine) {res.statusCode=500; return res.end('{"error":"test failure"}');}
        const opts=JSON.parse(body); const moves=Chess.legalMoves(Chess.fromFen(opts.fen));
        let best=moves.length ? Chess.uci(moves[0]) : '';let value=30;
        if(opts.skill===3 && botLine.length)best=botLine.shift();
        if(opts.fen==='k7/8/1QK5/8/8/8/8/8 w - - 0 1'){best='b6b7';value=1000;}
        setTimeout(()=>res.end(JSON.stringify({ok:true,bestmove:best,lines:best ? [{multipv:1,depth:14,score:{type:'cp',value:value},pv:[best]}] : []})), replyDelay);
      }); return;
    }
    if(req.url==='/puzzles.json'&&puzzleSubset){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({puzzles:puzzleSubset}));}
    const file=path.join(root, req.url === '/' ? 'index.html' : req.url);
    fs.readFile(file,(err,data)=>{res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':file.endsWith('.svg')?'image/svg+xml':'text/html');res.statusCode=err?404:200;res.end(err?'missing':data);});
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  proc=spawn(browser,['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=19383','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
  let tabs;
  for(let i=0;i<250;i++){try{tabs=await (await fetch('http://127.0.0.1:19383/json')).json();break;}catch(e){await sleep(100);}}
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
  await cdp('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  await sleep(600);
  assert.strictEqual(await js(`window.__abiReads`),1,'native ABI is read at startup');
  await js("document.getElementById('playTime').value='0:0'");
  await js("document.querySelector('[data-tab=analysis]').click();document.querySelector('[data-mode=pgn]').click()");
  await test('invalid PGN preserves previous report and selected move',async()=>{
    await js("window.Files.onPgn('[Event \"prior\"]\\n[White \"Prior\"]\\n\\n1. e4 e5 2. Nf3 Nc6 *','prior.pgn')");
    await until("!document.getElementById('pgnResult').classList.contains('hidden')&&!document.getElementById('pgnDeepen').disabled");
    await click('pgnPrev');const before=await js("[document.getElementById('pgnResultTitle').textContent,document.getElementById('pgnMoves').innerHTML]");
    await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
    await click('pgnNew');
    assert.ok(await js("getComputedStyle(document.getElementById('pgnResult')).display==='none'"),'desktop report must be hidden in the import screen');
    await js("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))");
    await js("window.Files.onPgn('[FEN \"broken\"]\\n\\n1. e4 *','invalid.pgn')");await until("document.getElementById('pgnErrors').textContent.includes('FEN')");
    assert.ok(await js("document.getElementById('pgnResult').classList.contains('hidden')"),'invalid FEN keeps the import screen open');
    await click('pgnBackToReport');
    assert.deepStrictEqual(await js("[document.getElementById('pgnResultTitle').textContent,document.getElementById('pgnMoves').innerHTML]"),before);
    await cdp('Emulation.setDeviceMetricsOverride',{width:900,height:500,deviceScaleFactor:1,mobile:false});
    const layout=await js(`({
      modeBottom: document.getElementById('analysisMode').getBoundingClientRect().bottom,
      boardTop: document.getElementById('pgnBoard').getBoundingClientRect().top,
      toolsBottom: document.querySelector('#pgnResult .board-tools').getBoundingClientRect().bottom,
      navTop: document.getElementById('tabbar').getBoundingClientRect().top
    })`);
    assert.ok(layout.boardTop>=layout.modeBottom && layout.toolsBottom<=layout.navTop,JSON.stringify(layout));
  });
  await test('1000 game catalogue remains lazy and selecting index999 replays that game',async()=>{
    await js("window.__mainParses=0;window.__parseBefore=FisherPgn.parse;FisherPgn.parse=function(t){window.__mainParses++;return window.__parseBefore(t);};window.Files.onPgn(Array.from({length:1000},function(_,i){return '[Event \"Game '+i+'\"]\\n[White \"Player '+i+'\"]\\n\\n1. d4 d5 *';}).join('\\n\\n'),'1000.pgn')");
    await until("document.querySelectorAll('#pgnGames [data-idx]').length===1000");
    await cdp('Emulation.setDeviceMetricsOverride',{width:320,height:700,deviceScaleFactor:1,mobile:true});
    const layout=await js(`(() => {
      const row=document.querySelector('#pgnGames .game'), names=row.querySelector('.who'), score=row.querySelector('.res');
      const original=[names.textContent,score.textContent];
      names.textContent='VeryLongWhitePlayerName'.repeat(6)+' / '+'VeryLongBlackPlayerName'.repeat(6);
      score.textContent='1/2-1/2';
      const left=names.getBoundingClientRect(), right=score.getBoundingClientRect(), box=row.getBoundingClientRect();
      const result={gap:right.left-left.right, truncates:names.scrollWidth>names.clientWidth,
        scoreFits:right.right<=box.right && score.scrollWidth<=score.clientWidth};
      names.textContent=original[0];score.textContent=original[1];
      return result;
    })()`);
    assert(layout.gap>=12 && layout.truncates && layout.scoreFits);
    assert.equal(await js("window.__mainParses"),0,'catalogue must not synchronously replay all games');
    assert.ok(await js("document.getElementById('pgnResult').classList.contains('hidden')"),'catalogue must hide the previous report');
    await js("document.querySelector('#pgnGames [data-idx=\"999\"]').click()");
    await until("document.getElementById('pgnResultTitle').textContent.includes('Player 999')&&!document.getElementById('pgnDeepen').disabled");
    assert.equal(await js("document.querySelectorAll('#pgnMoves [data-ply]').length"),2);assert.equal(await js("window.__mainParses"),0,'selected game replays in the worker');
  });
  await test('PGN preview stops as soon as the first report opens, before refinement completes',async()=>{
    await js(String.raw`window.__pipeline=FisherReviewPipeline.run;
      FisherReviewPipeline.run=function(rows,options){
        return new Promise(function(resolve){
          window.__firstReport=function(){options.onBase([]);};
          window.__finishReport=function(){resolve([]);};
        });
      };
      window.Files.onPgn('[White "Quick handoff"]\n\n1. e4 e5 2. Nf3 Nc6 *','handoff.pgn')`);
    try {
      await until("!!window.__firstReport");
      assert.ok(await js("!document.getElementById('pgnReplay').classList.contains('hidden')"));
      await js("window.__firstReport()");
      assert.ok(await js("!document.getElementById('pgnResult').classList.contains('hidden') && document.getElementById('pgnDeepen').disabled"));
      assert.ok(await js("document.getElementById('pgnReplay').classList.contains('hidden')"),"preview closes at the initial report");
      const step=await js("document.getElementById('pgnReplayStep').textContent");
      await sleep(230);
      assert.equal(await js("document.getElementById('pgnReplayStep').textContent"),step,"hidden preview timer stops");
      await click('pgnNew');
      await js("window.__finishReport()");
      await sleep(100);
      assert.ok(await js("!document.getElementById('pgnImport').classList.contains('hidden') && document.getElementById('pgnResult').classList.contains('hidden')"),'late refinement must leave the import screen open');
      await click('pgnBackToReport');
      assert.ok(await js("document.getElementById('pgnResultTitle').textContent.includes('Quick handoff')"));
    } finally {
      await js("FisherReviewPipeline.run=window.__pipeline;if(window.__finishReport)window.__finishReport()");
    }
  });
  await test('failed refinement retains initial report and navigation',async()=>{
    await js("FisherPgn.parse=window.__parseBefore;window.__runBefore=FisherReviewPipeline.run;FisherReviewPipeline.run=function(rows,opts){var before=opts.onBase;opts.onBase=function(evals){before(evals);throw Error('forced refine failure');};return window.__runBefore(rows,opts);};window.Files.onPgn('[Event \"partial\"]\\n[White \"Partial\"]\\n\\n1. e4 e5 *','partial.pgn')");
    await until("document.getElementById('pgnErrors').textContent.includes('forced refine failure')");
    await click('pgnBackToReport');
    assert.ok(await js("!document.getElementById('pgnResult').classList.contains('hidden')"),'initial report survives refinement error');
    assert.ok(await js("document.getElementById('pgnResultTitle').textContent.includes('Partial')"));
    assert.ok(await js("document.getElementById('pgnReplay').classList.contains('hidden')"));
    await click('pgnPrev');assert.equal(await js("document.querySelector('#pgnMoves .active').getAttribute('data-ply')"),'0');
    await js("FisherReviewPipeline.run=window.__runBefore");
  });
  await test('failed deepen keeps the prior report available without showing both screens',async()=>{
    const before=await js("[document.getElementById('pgnResultTitle').textContent,document.getElementById('pgnMoves').innerHTML]");
    await js("window.__runBefore=FisherReviewPipeline.run;FisherReviewPipeline.run=function(){return Promise.reject(Error('forced deepen failure'));};document.getElementById('pgnDeepen').click()");
    await until("document.getElementById('pgnErrors').textContent.includes('forced deepen failure')");
    await click('pgnBackToReport');
    assert.ok(await js("!document.getElementById('pgnResult').classList.contains('hidden')"));
    assert.deepStrictEqual(await js("[document.getElementById('pgnResultTitle').textContent,document.getElementById('pgnMoves').innerHTML]"),before);
    await js("FisherReviewPipeline.run=window.__runBefore;document.getElementById('pgnNew').click()");
    assert.ok(await js("!document.getElementById('pgnImport').classList.contains('hidden')&&document.getElementById('pgnResult').classList.contains('hidden')"),'another PGN hides the current report until the user returns');
  });
  await test('last report and an unfinished game survive page restart',async()=>{
    await js("window.Files.onPgn('[White \"Saved report\"]\\n\\n1. e4 e5 *','saved.pgn')");
    await until("document.getElementById('pgnResultTitle').textContent.includes('Saved report')&&!document.getElementById('pgnDeepen').disabled");
    await js("document.querySelector('[data-tab=play]').click();document.getElementById('playTime').value='3:0';document.getElementById('startGame').click()");
    await sleep(350);assert.ok(await js("!!localStorage.getItem('caissa.session.game.v1')"));
    await cdp('Page.reload',{});await until("!!document.getElementById('resumeGame')");
    assert.ok(await js("document.getElementById('pgnResultTitle').textContent.includes('Saved report')"));
    await click('resumeGame');assert.ok(await js("!document.getElementById('playGame').classList.contains('hidden')&&document.querySelector('[data-clock=w]').textContent==='3:00'"));
    await playTap('e2','e4');await until("document.querySelectorAll('#playMoves .mv').length>=2");await sleep(350);
    await cdp('Page.reload',{});await until("!!document.getElementById('resumeGame')");await click('resumeGame');
    assert.equal(await js("document.querySelectorAll('#playMoves .mv').length"),2);
  });
  await test('engine settings and trap lines are available in English on a narrow phone',async()=>{
    await click('settingsBtn');await js("document.getElementById('setLanguage').value='en';document.getElementById('setThreads').value='2';document.getElementById('setDeepMs').value='1500'");await click('setSave');await click('settingsBtn');
    assert.equal(await js("document.getElementById('setThreads').value"),'2');assert.equal(await js("document.getElementById('setDeepMs').value"),'1500');
    assert.ok(await js("document.getElementById('modalBox').textContent.includes('Analysis threads')"));await js("FisherBack();document.querySelector('[data-tab=openings]').click();document.querySelector('[data-filter=traps]').click();document.querySelector('.opening-card').click()");
    assert.ok(await js("document.querySelector('#openingSource a').href.startsWith('https://lichess.org/study/')"));
    await cdp('Emulation.setDeviceMetricsOverride',{width:320,height:640,deviceScaleFactor:1,mobile:true});
    assert.ok(await js("document.documentElement.scrollWidth<=320"));
  });
  await test('opening returns to list and opens the exact position in analysis',async()=>{
    await js("document.querySelector('[data-tab=openings]').click()");
    assert.ok(await js("!document.getElementById('openingListView').classList.contains('hidden')"));
    await js("document.querySelector('.opening-card').click();document.getElementById('openingNext').click()");
    const snapshot=await js("Array.from(document.querySelectorAll('#openingBoard .pc')).map(p=>p.dataset.sq+p.firstChild.getAttribute('src')).sort()");
    await click('openingAnalyze');
    assert.deepStrictEqual(await js("Array.from(document.querySelectorAll('#liveBoard .pc')).map(p=>p.dataset.sq+p.firstChild.getAttribute('src')).sort()"),snapshot);
  });
  await test('lesson rolls wrong moves back, hints on the third and keeps the board steady',async()=>{
    await js("document.querySelector('[data-tab=learn]').click();document.getElementById('lessonOpening').value='italian';document.getElementById('lessonOpening').onchange()");
    const layout=await js(`(() => {
      const field=document.querySelector('#lessonSetup label'), label=field.querySelector('span').getBoundingClientRect();
      const sizes=Array.from(document.querySelectorAll('#tabbar .tab-ico')).map(icon=>icon.getBoundingClientRect().height);
      return [field.querySelector('select').getBoundingClientRect().top-label.bottom,sizes];
    })()`);
    assert(layout[0]>=9);assert.deepStrictEqual(layout[1],[28,28,28,28,28]);
    await click('lessonStart');
    assert.ok(await js("document.getElementById('lessonSetup').classList.contains('hidden')"));
    await until("document.getElementById('lessonFeedback').textContent.includes('lesson line')");
    await js("window.scrollTo(0,document.documentElement.scrollHeight)");
    const top=await js("document.getElementById('lessonBoard').getBoundingClientRect().top");
    async function move(from,to){
      await js(`(() => {const b=document.getElementById('lessonBoard'),r=b.getBoundingClientRect();for(const s of [${JSON.stringify(from)},${JSON.stringify(to)}]){const e={clientX:r.left+r.width*(s.charCodeAt(0)-97+.5)/8,clientY:r.top+r.height*(8-Number(s[1])+.5)/8,pointerId:1,button:0,bubbles:true,isPrimary:true};b.dispatchEvent(new PointerEvent('pointerdown',e));window.dispatchEvent(new PointerEvent('pointerup',e));}})()`);
    }
    const at = square => `!!document.querySelector('#lessonBoard .pc[data-sq="${square}"]')`;
    const arrow = "!!document.querySelector('#lessonBoard .arrow-layer line')";
    for(let attempt=1;attempt<=3;attempt++){
      await move('d2','d4');
      assert.ok(await js(at(27)),'wrong legal move is shown before rollback');
      await until(at(11));
      assert.equal(await js(arrow),attempt===3);
    }
    await move('e2','e4');
    await until(at(36));
    assert.equal(await js("document.getElementById('lessonBoard').getBoundingClientRect().top"),top);
    assert.equal(await js(arrow),false);
    await click('lessonExit');
    assert.ok(await js("!document.getElementById('lessonSetup').classList.contains('hidden')"));
  });
  assert.deepStrictEqual(errors,[]);console.log(count+' PGN import and persistence integration checks passed');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  if(socket)socket.close();if(proc)proc.kill();if(server)server.closeAllConnections();if(server)server.close();
  await sleep(300);try{fs.rmSync(profile,{recursive:true,force:true});}catch(e){}
});
