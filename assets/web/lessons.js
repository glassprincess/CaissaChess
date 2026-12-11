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
    function render(message, hint) {
      const move = currentMove(), previous = lesson.game.moves[lesson.index - 1];
      const state = Chess.fromFen(previous ? previous.fenAfter : lesson.game.startFen);
      const humanTurn = !!move && move.color === lesson.side;
      board.render(state,{interactive:visible && humanTurn,lastMove:previous ? previous.uci : null,
        arrow:hint && move ? move.uci : null,showArrow:!!hint});
      $("lessonFeedback").textContent = options.translate(message || (!move ? "Линия пройдена." : humanTurn ? "Выберите ход из учебной линии." : ""));
      $("lessonNote").textContent = previous ? lesson.notes[lesson.index - 1] : lesson.idea;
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
    const board = window.FisherBoard.create($("lessonBoard"), {onMove:function(from,to){
      if (!visible || !lesson) return;
      const active = lesson, expected = currentMove();
      if (!expected || expected.color !== active.side) return;
      const prefix = Chess.sqName(from) + Chess.sqName(to);
      function commit(promo) {
        if (!visible || active !== lesson || expected !== currentMove()) return;
        if (prefix + (promo || "") !== expected.uci) {
          render("В этой линии другой ход. Попробуйте ещё раз или откройте подсказку.");
          return;
        }
        active.index++;
        options.onSound(expected);
        advance();
      }
      const state=Chess.fromFen(expected.fenBefore);
      if (Chess.legalMoves(state).some(function(move){return move.from===from && move.to===to && move.promo;})) options.promotion(active.side,commit);
      else commit();
    }});
    opening.onchange = lines;
    $("lessonHint").onclick = function(){if(lesson)render(null,true);};
    $("lessonStart").onclick = function(){
      const current = guide();
      if (!current) return;
      const selected = Number(lineSelect.value);
      const line = selected ? current.variations[selected - 1] : {line:current.mainline,notes:current.notes};
      const game = Pgn.parse(line.line).games[0];
      if (!game || !game.ok || !game.moves.length) return;
      lesson = {game:game,index:0,side:sideSelect.value,idea:current.idea,
        notes:window.OpeningLessons.notes(game,line.notes,options.language())};
      $("lessonContent").classList.remove("hidden");
      board.setOrientation(lesson.side);
      advance();
    };
    return {refresh:refresh,show:function(){visible=true;refresh();advance();},
      pause:function(){visible=false;clearTimeout(timer);}};
  }};
})();
