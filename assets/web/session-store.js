(function (root, factory) {
  const node=typeof module==="object" && module.exports;
  const api=factory(node?require("./chess.js"):root.ChessLogic,node?require("./pgn.js"):root.FisherPgn);
  if(node)module.exports=api;else root.CaissaSessionStore=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(Chess,Pgn){
  "use strict";
  const VERSION=1,MAX_BYTES=2*1024*1024,MAX_PGN=128*1024,MAX_PLIES=1024,MAX_TIME=7*24*60*60*1000;
  const KEYS={game:"caissa.session.game.v1",report:"caissa.session.report.v1"};
  const GRADES=["book","forced","brilliant","great","best","excellent","good","inaccuracy","mistake","blunder","missed"];
  const UCI=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
  const parsedCache=new Map();
  function valid(value,message){if(!value)throw new Error(message || "Invalid saved session");}
  function integer(value,min,max,fallback){
    if(value===undefined && fallback!==undefined)return fallback;
    valid(Number.isFinite(value)&&Math.floor(value)===value&&value>=min&&value<=max);return value;
  }
  function side(value,fallback){return value==="w"||value==="b"?value:fallback;}
  function text(value,max){return typeof value==="string"?value.replace(/[\u0000-\u001f]/g," ").slice(0,max):"";}
  function headers(value){
    const out={};["Event","Site","Date","Round","White","Black","Result","ECO","Opening","Variation","TimeControl","Termination"].forEach(function(key){
      if(value&&typeof value[key]==="string")out[key]=text(value[key],200);
    });
    if(["1-0","0-1","1/2-1/2","*"].indexOf(out.Result)<0)out.Result="*";
    return out;
  }
  function clock(value,turn){
    valid(value&&typeof value==="object");valid(value.timed===true||value.timed===false);
    const color=side(value.turn);valid(color&&(!turn||turn===color));
    valid(value.flag===null||value.flag===undefined||value.flag==="w"||value.flag==="b");
    return {w:integer(value.w,0,MAX_TIME),b:integer(value.b,0,MAX_TIME),turn:color,
      timed:value.timed,running:false,flag:value.flag||null};
  }
  function milliseconds(value,round){
    if(value===undefined)return 0;
    valid(Number.isFinite(value)&&value>=0&&value<=MAX_TIME);return Math[round](value);
  }
  function clockForSave(value,turn){
    valid(value&&typeof value==="object");
    return clock(Object.assign({},value,{w:milliseconds(value.w,"floor"),b:milliseconds(value.b,"floor")}),turn);
  }
  function outcome(value){
    if(value===undefined||value===null)return null;
    valid(value&&typeof value==="object"&&(value.winner===null||value.winner==="w"||value.winner==="b"));
    valid(!value.flag||value.flag==="w"||value.flag==="b");
    return {winner:value.winner,reason:text(value.reason,200),flag:value.flag||null};
  }
  function evaluation(value){
    if(!value||typeof value!=="object"||!Array.isArray(value.lines))return null;
    const lines=value.lines.slice(0,8).map(function(line){
      if(!line||!line.eval||["cp","mate"].indexOf(line.eval.type)<0||!Number.isFinite(line.eval.value)||Math.abs(line.eval.value)>1000000)return null;
      const pv=Array.isArray(line.pv)?line.pv.slice(0,64).filter(function(move){return typeof move==="string"&&UCI.test(move);}):[];
      return {move:typeof line.move==="string"&&UCI.test(line.move)?line.move:pv[0]||"",pv:pv,
        eval:{type:line.eval.type,value:line.eval.value},depth:Number.isInteger(line.depth)?Math.max(0,Math.min(128,line.depth)):0,
        multipv:Number.isInteger(line.multipv)?Math.max(1,Math.min(32,line.multipv)):1};
    }).filter(Boolean);
    if(!lines.length)return null;
    const out={bestmove:typeof value.bestmove==="string"&&UCI.test(value.bestmove)?value.bestmove:lines[0].move,lines:lines};
    if(["mate","stalemate","draw"].indexOf(value.terminal)>=0)out.terminal=value.terminal;
    return out;
  }
  function evals(value,length){
    if(!Array.isArray(value))return [];
    return value.slice(0,length+1).map(evaluation);
  }
  function parse(pgn){
    valid(typeof pgn==="string"&&pgn.length<=MAX_PGN);
    if(parsedCache.has(pgn))return parsedCache.get(pgn);
    // Bound work before asking the legal PGN parser to replay an untrusted save.
    valid(pgn.trim().split(/\s+/).length<=MAX_PLIES*4+256);
    const result=Pgn.parse(pgn);valid(!result.errors.length&&result.games.length===1&&result.games[0].ok);
    const game=result.games[0];valid(game.moves.length<=MAX_PLIES);
    parsedCache.set(pgn,game);if(parsedCache.size>2)parsedCache.delete(parsedCache.keys().next().value);
    return game;
  }
  function canonicalRows(game,annotations){
    let state=Chess.fromFen(game.startFen);
    return game.moves.map(function(move,i){
      const before=state,legal=Chess.legalMoves(before),m=legal.find(function(candidate){return Chess.uci(candidate)===move.uci;});
      valid(m);state=Chess.apply(before,m);
      const saved=annotations&&annotations[i]||{},row=Object.assign({},move,{ply:i,legalCount:legal.length,
        sacrifice:Chess.sacrificeLoss(before,state,move.uci),book:saved.book===true,key:null});
      if(GRADES.indexOf(saved.key)>=0)row.key=saved.key;
      if(Number.isFinite(saved.loss)&&saved.loss>=0&&saved.loss<=100)row.loss=saved.loss;
      if(typeof saved.bestUci==="string"&&UCI.test(saved.bestUci)&&legal.some(function(candidate){return Chess.uci(candidate)===saved.bestUci;})){
        row.bestUci=saved.bestUci;row.bestSan=Pgn.sanOf(before,saved.bestUci)||"";
      }
      if(typeof saved.evalText==="string")row.evalText=text(saved.evalText,80);
      if(saved.clockBefore){try{row.clockBefore=clock(saved.clockBefore,move.color);}catch(e){}}
      if(saved.drawAfter===true)row.drawAfter=true;
      if(legal.length===1){row.key="forced";row.loss=0;}
      else if(row.book){row.key="book";row.loss=0;}
      return row;
    });
  }
  function annotations(rows){return rows.map(function(row){
    const saved={book:row.book===true,key:row.key||null,loss:row.loss,bestUci:row.bestUci,evalText:row.evalText,drawAfter:row.drawAfter===true};
    if(row.clockBefore){try{saved.clockBefore=clockForSave(row.clockBefore,row.color);}catch(e){}}
    return saved;
  });}
  function readGame(record,reconstruct){
    const game=parse(record.pgn);valid(game.startFen===Chess.toFen(Chess.startState()));
    const rows=reconstruct===false?game.moves:canonicalRows(game,record.annotations),state=Chess.fromFen(game.finalFen),savedClock=clock(record.clock,state.turn);
    const base=integer(record.baseMs,0,24*60*60*1000),increment=integer(record.incrementMs,0,600000,0);
    valid(savedClock.timed===(base>0));
    return {active:true,moves:rows,state:state,lastMove:rows.length?rows[rows.length-1].uci:null,
      color:side(record.color,"w"),orientation:side(record.orientation,side(record.color,"w")),
      level:integer(record.level,250,4000,1200),hintsUsed:integer(record.hintsUsed,0,3,0),clock:savedClock,
      baseMs:base,incrementMs:increment,outcome:outcome(record.outcome),evals:evals(record.evals,rows.length),
      reportReady:record.reportReady===true,reportPending:record.reportPending===true,
      reportElapsed:integer(record.reportElapsed,0,MAX_TIME,0),thinking:false,premoves:[],hint:null,nav:null};
  }
  function readReport(record,reconstruct){
    const game=parse(record.pgn),rows=reconstruct===false?game.moves:canonicalRows(game,record.annotations);
    valid(rows.length>0);
    return {rows:rows,headers:headers(game.headers),evals:evals(record.evals,rows.length),
      depth:integer(record.depth,1,64,14),elapsed:integer(record.elapsed,0,MAX_TIME,0),
      side:record.side==="all"?"all":side(record.side,"w"),nav:integer(record.nav,-1,rows.length-1,rows.length-1),
      running:false,preview:false};
  }
  function encode(input,kind){
    valid(input&&typeof input==="object");
    const rows=kind==="game"?input.moves:input.rows;
    valid(Array.isArray(rows)&&rows.length<=MAX_PLIES);
    const h=headers(input.headers);
    if(kind==="game"&&input.outcome)h.Result=input.outcome.winner==="w"?"1-0":input.outcome.winner==="b"?"0-1":"1/2-1/2";
    const pgn=typeof input.pgn==="string"?input.pgn:Pgn.toPgn(h,rows,h.Result);
    const record={version:VERSION,kind:kind,pgn:pgn,annotations:annotations(rows),evals:evals(input.evals,rows.length)};
    if(kind==="game")Object.assign(record,{color:input.color,orientation:input.orientation,level:input.level,
      hintsUsed:input.hintsUsed,baseMs:input.baseMs,incrementMs:input.incrementMs,clock:clockForSave(input.clock),outcome:input.outcome,
      reportReady:input.reportReady===true||!!input.report,reportPending:input.reportPending===true,reportElapsed:milliseconds(input.reportElapsed,"round")});
    else Object.assign(record,{depth:input.depth,elapsed:milliseconds(input.elapsed,"round"),side:input.side,nav:input.nav});
    if(typeof input.pgn==="string")(kind==="game"?readGame:readReport)(record,false);
    else {
      let fen=rows.length?rows[0].fenBefore:Chess.toFen(Chess.startState());
      valid(typeof fen==="string" && fen.length<=120);
      const start=Chess.fromFen(fen);
      rows.forEach(function(row){
        valid(row && UCI.test(row.uci) && typeof row.san==="string" && row.san.length<=32 && row.fenBefore===fen && typeof row.fenAfter==="string" && row.fenAfter.length<=120);
        fen=row.fenAfter;
      });
      const finalState=Chess.fromFen(fen);
      valid(pgn.length<=MAX_PGN);
      if(kind==="game"){
        valid(Chess.toFen(start)===Chess.toFen(Chess.startState()));clock(record.clock,finalState.turn);
        const base=integer(record.baseMs,0,24*60*60*1000);valid(record.clock.timed===(base>0));integer(record.incrementMs,0,600000,0);
        integer(record.level,250,4000,1200);integer(record.hintsUsed,0,3,0);outcome(record.outcome);integer(record.reportElapsed,0,MAX_TIME,0);
      }else {
        valid(rows.length>0);integer(record.depth,1,64,14);integer(record.elapsed,0,MAX_TIME,0);integer(record.nav,-1,rows.length-1,rows.length-1);
      }
    }
    const json=JSON.stringify(record);valid(json.length<=MAX_BYTES);return json;
  }
  function create(storage){
    function save(kind,input){try{const json=encode(input,kind);storage.setItem(KEYS[kind],json);return true;}catch(e){return false;}}
    function load(kind){try{
      const json=storage.getItem(KEYS[kind]);if(!json||json.length>MAX_BYTES)return null;
      const record=JSON.parse(json);valid(record&&record.version===VERSION&&record.kind===kind);
      return (kind==="game"?readGame:readReport)(record);
    }catch(e){return null;}}
    function clear(kind){try{storage.removeItem(KEYS[kind]);}catch(e){}}
    return {saveGame:function(input){return save("game",input);},loadGame:function(){return load("game");},clearGame:function(){clear("game");},
      saveReport:function(input){return save("report",input);},loadReport:function(){return load("report");},clearReport:function(){clear("report");}};
  }
  return {create:create};
});
