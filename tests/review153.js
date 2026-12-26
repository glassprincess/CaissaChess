"use strict";
const assert = require("assert");
const MR = require("../assets/web/review.js");
const Classification = require("../assets/web/move-classification.js");
const Opening = require("../assets/web/opening-review.js");
const Chess = require("../assets/web/chess.js");
let failed = 0, passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("ok " + name); }
  catch (e) { failed++; console.error("FAIL " + name + ": " + e.message); }
}
function cp(value) { return {type:"cp",value:value}; }
function mate(value) { return {type:"mate",value:value}; }
function line(move, value, depth) { return {move:move,eval:cp(value),depth:depth || 18}; }
function grade(options) {
  return MR.classify(Object.assign({played:"a1a2",bestmove:"b1b2",before:cp(0),after:cp(0)},options)).key;
}
function row(fen, uci) {
  const before = Chess.fromFen(fen), move = Chess.legalMoves(before).find(function (m) { return Chess.uci(m) === uci; });
  assert.ok(move, "legal fixture move " + uci);
  const after = Chess.apply(before, move);
  return {fenBefore:fen,fenAfter:Chess.toFen(after),uci:uci,color:before.turn,
    legalCount:Chess.legalMoves(before).length,sacrifice:Chess.sacrificeLoss(before,after,uci)};
}
function search(lines) { return {bestmove:lines[0].move,lines:lines}; }
test("large CP deterioration remains a blunder in a lost position", function () {
  assert.strictEqual(grade({before:cp(-900),after:cp(1800)}),"blunder");
});
test("smaller avoidable deterioration in a lost position gets a CP floor", function () {
  assert.strictEqual(grade({before:cp(-1000),after:cp(1250)}),"mistake");
});
test("best forced material concessions and retained mates stay sound", function () {
  assert.strictEqual(grade({played:"b1b2",before:cp(-1000),after:cp(1800),sacrifice:9}),"best");
  assert.strictEqual(grade({before:mate(3),after:mate(-8),sacrifice:9}),"excellent");
  assert.strictEqual(grade({before:mate(-5),after:mate(3)}),"excellent");
});
test("newly losing material is a blunder, not a missed win", function () {
  assert.strictEqual(grade({before:cp(800),after:cp(400)}),"blunder");
  assert.strictEqual(grade({before:cp(800),after:cp(-50),sacrifice:5}),"blunder");
  assert.strictEqual(grade({before:mate(3),after:cp(500)}),"blunder");
});
test("lost winning tactic or mate that leaves a playable position is missed", function () {
  assert.strictEqual(grade({before:cp(800),after:cp(-100)}),"missed");
  assert.strictEqual(grade({before:mate(3),after:cp(0)}),"missed");
});
test("stale optimistic played MultiPV cannot hide a blunder", function () {
  assert.strictEqual(grade({before:cp(0),after:cp(900),lines:[line("b1b2",0,18),line("a1a2",0,12)]}),"blunder");
});
test("stale pessimistic played MultiPV cannot invent a blunder", function () {
  assert.strictEqual(grade({before:cp(0),after:cp(0),lines:[line("b1b2",0,18),line("a1a2",-900,12)]}),"excellent");
});
test("stale mate line cannot claim retained mate", function () {
  assert.strictEqual(grade({before:mate(3),after:cp(500),lines:[{move:"b1b2",eval:mate(3),depth:18},{move:"a1a2",eval:mate(5),depth:12}]}),"blunder");
});
test("same-depth MultiPV remains preferred over separate-search noise", function () {
  assert.strictEqual(grade({before:cp(0),after:cp(900),lines:[line("b1b2",0),line("a1a2",-10)]}),"excellent");
});
test("a routine best move is not great without non-obvious board evidence", function () {
  assert.strictEqual(grade({played:"b1b2",lines:[line("b1b2",0),line("a1a2",-300)]}),"best");
});
test("a unique quiet critical resource can be great", function () {
  assert.strictEqual(grade({played:"b1b2",nonObvious:true,lines:[line("b1b2",0),line("a1a2",-300)]}),"great");
});
test("great requires genuinely critical and sufficiently deep alternatives", function () {
  assert.strictEqual(grade({played:"b1b2",nonObvious:true,before:cp(-800),after:cp(800),lines:[line("b1b2",-800),line("a1a2",-1400)]}),"best");
  assert.strictEqual(grade({played:"b1b2",nonObvious:true,lines:[line("b1b2",0,8),line("a1a2",-300,8)]}),"best");
});
test("sound defensive sacrifice slightly below equality can be brilliant", function () {
  assert.strictEqual(grade({played:"b1b2",before:cp(-15),after:cp(15),sacrifice:3}),"brilliant");
});
test("unique sound sacrifice in a moderately winning position can be brilliant", function () {
  assert.strictEqual(grade({played:"b1b2",before:cp(650),after:cp(-650),sacrifice:2,lines:[line("b1b2",650),line("a1a2",0)]}),"brilliant");
});
test("ordinary winning sacrifices and unsound offers are not overflagged", function () {
  assert.notStrictEqual(grade({played:"b1b2",before:cp(650),after:cp(-650),sacrifice:2}),"brilliant");
  assert.notStrictEqual(grade({before:cp(0),after:cp(40),sacrifice:3}),"brilliant");
});
test("a contradictory follow-up score vetoes a brilliant badge", function () {
  assert.notStrictEqual(grade({played:"b1b2",before:cp(0),after:cp(350),sacrifice:3,
    lines:[line("b1b2",0),line("a1a2",-300)]}),"brilliant");
  assert.notStrictEqual(grade({played:"b1b2",before:cp(0),after:cp(0),sacrifice:3,
    allowSpecial:false}),"brilliant");
});
test("stale alternatives cannot turn an unavoidable trapped piece into a brilliant sacrifice", function () {
  const trapped = row("4k3/8/8/8/8/8/Pp5B/RN2K3 w - - 0 1","h2g3");
  assert.strictEqual(Classification.effectiveSacrifice(trapped,[line(trapped.uci,0,18),line("b1c3",-300,12)]),0);
});
[
  ["3r1qk1/8/8/8/8/8/8/Q5K1 w - - 0 1","a1d4","a1b2"],
  ["q5k1/8/8/8/8/8/8/3R1QK1 b - - 0 1","a8d5","a8b7"]
].forEach(function (fixture) {
  test("board queen blunder and shared opening grade for " + fixture[1], function () {
    const r = row(fixture[0],fixture[1]);
    assert.ok(r.sacrifice >= 9);
    const before = search([line(fixture[2],-900,18),line(r.uci,-910,12)]);
    const after = search([line("d8d4",1800)]);
    const annotated = Classification.classifyRow(Object.assign({},r),0,[before,after]);
    assert.strictEqual(annotated.key,"blunder");
    assert.strictEqual(Opening.grade(r,before,after).key,"blunder");
    assert.strictEqual(annotated.loss, Math.max(0,MR.winPercent(-900)-MR.winPercent(-1800)),"accuracy uses the same accepted score as the category");
  });
});
test("theory, forced moves and terminal mates retain priority", function () {
  const r = row("3r1qk1/8/8/8/8/8/8/Q5K1 w - - 0 1","a1d4");
  assert.strictEqual(Classification.classifyRow(Object.assign({},r,{book:true}),0,[]).key,"book");
  assert.strictEqual(Classification.classifyRow(Object.assign({},r,{legalCount:1}),0,[]).key,"forced");
  const m = row("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1","a1a8");
  assert.strictEqual(Classification.classifyRow(m,0,[search([line("a1a8",0)])]).key,"best");
});
test("mundane opening pawn move cannot become great from a score gap", function () {
  const r = row(Chess.toFen(Chess.startState()),"e2e4");
  assert.strictEqual(Opening.grade(r,search([line("e2e4",0),line("d2d4",-300)]),search([line("e7e5",0)])).key,"best");
});
test("quiet rook defence in Lichess 00aG8 wins only with Rb6", function () {
  const r = row("1r3k2/p4ppp/2r5/5N2/P2P4/8/2P2PPP/3Q2K1 b - - 4 23","c6b6");
  const after = search([line("g1f1",-236,12)]);
  const best = line("c6b6",225,12);
  function classify(second,reply) {
    return Classification.classifyRow({...r},0,[search([best,second]),reply || after]).key;
  }
  assert.strictEqual(classify(line("g7g6",-526,12)),"great");
  assert.strictEqual(classify(line("g7g6",-526,11)),"best");
  assert.strictEqual(classify(line("g7g6",190,12)),"best");
  assert.strictEqual(classify(line("g7g6",-526,12),search([line("g1f1",80,12)])),"best");
});
test("only quiet move converting equality into an advantage", function () {
  assert.strictEqual(grade({played:"b1b2",nonObvious:true,before:cp(210),after:cp(-205),
    lines:[line("b1b2",210,15),line("a1a2",0,15)]}),"great");
});
console.log(passed + " passed, " + failed + " failed");
if (failed) process.exitCode = 1;
