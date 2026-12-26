(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const api = factory(node ? require("./chess.js") : root.ChessLogic,
    node ? require("./pgn.js") : root.FisherPgn,
    node ? require("./review.js") : root.MoveReview,
    node ? require("./analysis.js") : root.FisherAnalysis);
  if (node) module.exports = api;
  else root.FisherMoveClassification = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Chess, Pgn, MR, An) {
  "use strict";
  function terminal(fen, history) {
    const status = Pgn.gameStatus(Chess.fromFen(fen), history);
    return status === "mate" || status === "stalemate" || status === "draw" ?
      { bestmove: "", terminal: status, lines: [{ eval: { type: status === "mate" ? "mate" : "cp", value: 0 } }] } : null;
  }
  function classifyRow(row, i, evals, allowSpecial) {
    if (!row) return row;
    if (row.legalCount === 1) { row.key = "forced"; row.loss = 0; return row; }
    if (row.book) { row.key = "book"; row.loss = 0; }
    const e0 = evals[i];
    const detected = terminal(row.fenAfter) || (row.drawAfter ? {bestmove:"",terminal:"draw",lines:[{eval:{type:"cp",value:0}}]} : null);
    const e1 = detected || evals[i + 1];
    const end = detected || (e1 && e1.terminal ? e1 : null);
    if (!e0 || !e0.lines || !e0.lines[0] || !e1 || !e1.lines || !e1.lines[0]) return row;
    const lines = e0.lines, before = lines[0].eval, after = e1.lines[0].eval;
    if (!before || !after) return row;
    // Terminal board truth takes precedence over a truncated principal variation.
    const playedCp = MR.playedCp(row.uci, after, end ? [] : lines);
    row.loss = row.book ? 0 : Math.max(0, MR.winPercent(MR.scoreToCp(before)) - MR.winPercent(playedCp));
    row.bestUci = e0.bestmove || lines[0].move;
    row.bestSan = Pgn.sanOf(Chess.fromFen(row.fenBefore), row.bestUci) || "";
    row.evalText = MR.formatEval(after, row.color === "w" ? "b" : "w");
    const c = MR.classify({ played: row.uci, bestmove: row.bestUci, before, after,
      book: row.book, sacrifice: allowSpecial === false ? row.sacrifice : effectiveSacrifice(row), lines: end ? [] : lines,
      nonObvious: allowSpecial !== false && nonObvious(row), allowSpecial:allowSpecial });
    row.key = end && end.terminal === "mate" ? "best" : c ? c.key : null;
    return An.normalize(row);
  }
  function nonObvious(row) {
    if (!row.uci || row.legalCount < 6 || row.uci.length !== 4) return false;
    const before = Chess.fromFen(row.fenBefore), after = Chess.fromFen(row.fenAfter);
    const from = "abcdefgh".indexOf(row.uci[0]) + (Number(row.uci[1]) - 1) * 8;
    const to = "abcdefgh".indexOf(row.uci[2]) + (Number(row.uci[3]) - 1) * 8;
    // Conservatively exclude checks, captures, pawn pushes, king moves and forced evasions.
    return !/^[pk]$/i.test(before.board[from]) && before.board[to] === "." &&
      !Pgn.isCheck(before, before.turn) && !Pgn.isCheck(after, after.turn);
  }
  function effectiveSacrifice(row) {
    if (!(row.sacrifice >= 2)) return 0;
    const before = Chess.fromFen(row.fenBefore), after = Chess.fromFen(row.fenAfter);
    const opponentBefore = Object.assign({}, before, {turn:after.turn,ep:-1});
    // Keeping a previously offered piece en prise should not earn a new brilliant label.
    const from = "abcdefgh".indexOf(row.uci[0]) + (Number(row.uci[1])-1)*8,
      to = "abcdefgh".indexOf(row.uci[2]) + (Number(row.uci[3])-1)*8;
    let freshGain = 0;
    const visited = new Set();
    const replies = Chess.legalMoves(after);
    let previousReplies;
    replies.forEach(function(move){
      const target = move.to;
      if (visited.has(target) || after.board[target] === ".") return;
      visited.add(target);
      const gain = Chess.see(after,target,replies);
      if (gain < 2) return;
      const previousSquare = target === to ? from : target;
      if (!previousReplies) previousReplies = Chess.legalMoves(opponentBefore);
      const oldGain = before.board[previousSquare] === after.board[target] ? Chess.see(opponentBefore,previousSquare,previousReplies) : 0;
      freshGain = Math.max(freshGain,gain - oldGain);
    });
    return Math.min(row.sacrifice,freshGain);
  }
  return {classifyRow, terminal, effectiveSacrifice, nonObvious};
});
