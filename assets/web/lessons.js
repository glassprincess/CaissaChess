(function () {
  "use strict";
  window.CaissaLessons = {create:function(options){
    const Chess = window.ChessLogic, Pgn = window.FisherPgn, $ = function(id){return document.getElementById(id);};
    const opening = $("lessonOpening"), lineSelect = $("lessonLine"), sideSelect = $("lessonSide");
    let lesson = null, timer = null, visible = false;
    function guide() { return options.guideList().find(function(item){return item.id === opening.value;}); }
    function choices(element, items, previous) {
      element.textContent = "";
      items.forEach(function(item){element.add(new Option(item.label, item.value));});
      if (items.some(function(item){return item.value === previous;})) element.value = previous;
    }
    function lines() {
      const current = guide();
      const names = current ? [current.mainlineTitle || options.translate("Основная линия")].concat(
        current.variations.map(function(line){return line.title || line.name;})
      ) : [];
      choices(lineSelect, names.map(function(name,index){return {label:name,value:String(index)};}), lineSelect.value);
      $("lessonStart").disabled = !current;
    }
    function refresh() {
      choices(opening, options.guideList().map(function(item){return {label:item.name,value:item.id};}), opening.value);
      lines();
    }
    function currentMove() {return lesson.game.moves[lesson.index];}
    function render(message, reversePromotion) {
      const move = currentMove(), previous = lesson.game.moves[lesson.index - 1];
      const state = Chess.fromFen(previous ? previous.fenAfter : lesson.game.startFen);
      const humanTurn = !!move && move.color === lesson.side;
      board.render(state,{interactive:visible && humanTurn,lastMove:previous ? previous.uci : null,
        arrow:lesson.hint && move ? move.uci : null,showArrow:lesson.hint,reversePromotion:reversePromotion});
      $("lessonFeedback").textContent = options.translate(message || (!move ? "Линия пройдена." : humanTurn ? "Выберите ход из учебной линии." : ""));
      const note = $("lessonNote"), explanation = previous ? lesson.notes[lesson.index - 1] : lesson.idea;
      if (note.textContent !== explanation) {
        note.textContent = explanation;
        note.parentElement.scrollTop = 0;
      }
      $("lessonHint").disabled = !humanTurn;
    }
    function advance() {
      clearTimeout(timer);
      if (!lesson || !visible) return;
      render();
      const move = currentMove();
      if (move && move.color !== lesson.side) timer = setTimeout(function(){
        lesson.index++;
        options.onSound(move);
        advance();
      }, 350);
    }
    function tryWrongMove(state, move, active) {
      active.errors++;
      const uci = Chess.uci(move);
      board.render(Chess.apply(state,move), {interactive:false,lastMove:uci,showArrow:false});
      $("lessonHint").disabled = true;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      timer = setTimeout(function(){
        if (!visible || lesson !== active) return;
        if (active.errors >= 3) active.hint = true;
        render(active.errors >= 3 ? "После трёх ошибок показан ход из учебной линии." :
          "В этой линии другой ход. Попробуйте ещё раз или откройте подсказку.",
          move.promo ? {from:move.to,to:move.from} : null);
      }, reducedMotion ? 140 : 270);
    }

    function exit() {
      if (!lesson) return false;
      clearTimeout(timer);
      lesson = null;
      $("lessonContent").classList.add("hidden");
      $("lessonSetup").classList.remove("hidden");
      return true;
    }

    const board = window.FisherBoard.create($("lessonBoard"), {onMove:function(from,to){
      if (!visible || !lesson) return;
      const active = lesson, expected = currentMove();
      if (!expected || expected.color !== active.side) return;
      const state = Chess.fromFen(expected.fenBefore);
      const candidates = Chess.legalMoves(state).filter(function(move){return move.from===from && move.to===to;});
      if (!candidates.length) return;
      function commit(promo) {
        if (!visible || active !== lesson || expected !== currentMove()) return;
        const move = candidates.find(function(item){return (item.promo || "") === (promo || "");});
        if (!move) return;
        if (Chess.uci(move) !== expected.uci) {
          tryWrongMove(state,move,active);
          return;
        }
        active.index++;
        active.errors = 0;
        active.hint = false;
        options.onSound(expected);
        advance();
      }
      if (candidates.some(function(move){return !!move.promo;})) options.promotion(active.side,commit);
      else commit();
    }});
    opening.onchange = lines;
    $("lessonHint").onclick = function(){
      if (!lesson || $("lessonHint").disabled) return;
      lesson.hint = true;
      render("Показан ход из учебной линии.");
    };
    $("lessonExit").onclick = exit;
    $("lessonStart").onclick = function(){ start(); };
    function start(custom) {
      const current = guide();
      if (!current) return;
      const selected = Number(lineSelect.value);
      const line = custom || (selected ? current.variations[selected - 1] : {line:current.mainline,notes:current.notes});
      const game = Pgn.parse(line.line).games[0];
      if (!game || !game.ok || !game.moves.length) return;
      lesson = {game:game,index:0,errors:0,hint:false,side:sideSelect.value,idea:current.idea,
        notes:window.OpeningLessons.notes(game,line.notes,options.language())};
      $("lessonSetup").classList.add("hidden");
      $("lessonContent").classList.remove("hidden");
      board.setOrientation(lesson.side);
      advance();
    };
    return {start:start,exit:exit,refresh:refresh,show:function(){visible=true;refresh();advance();},
      pause:function(){visible=false;clearTimeout(timer);}};
  }};
})();
