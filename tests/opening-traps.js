"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const Pgn = require("../assets/web/pgn.js");
const source = path.join(__dirname,"../assets/web/opening-traps.json");
assert.ok(fs.existsSync(source),"sourced opening trap data exists");
const traps = JSON.parse(fs.readFileSync(source,"utf8")).traps;
const guides = require("../assets/web/opening-guides.json").guides;
assert.ok(traps.length >= 25 && traps.length <= 45,"curated trap set has useful breadth");
const ids = new Set(), families = new Set(guides.map(function (g) { return g.id; }));
traps.forEach(function (trap) {
  assert.ok(trap.id && !ids.has(trap.id),"unique trap id " + trap.id); ids.add(trap.id);
  assert.ok(/^https:\/\/lichess\.org\/study\/[A-Za-z0-9]{8}\/[A-Za-z0-9]{8}$/.test(trap.source),"direct chapter source " + trap.id);
  assert.ok(trap.familyIds.length && trap.familyIds.every(function (id) { return families.has(id); }),"known guide families " + trap.id);
  ["ru","en"].forEach(function (lang) { assert.ok(trap.name[lang] && trap.idea[lang],"bilingual overview " + trap.id); });
  [trap,trap.avoidance].forEach(function (branch) {
    const parsed = Pgn.parse(branch.line);
    assert.deepStrictEqual(parsed.errors,[],"legal PGN " + trap.id);
    assert.strictEqual(parsed.games.length,1);
    assert.ok(parsed.games[0].moves.length >= 6,"substantive branch " + trap.id);
    ["ru","en"].forEach(function (lang) {
      assert.strictEqual(branch.notes[lang].length,parsed.games[0].moves.length,"per-ply notes " + trap.id + " " + lang);
      assert.ok(branch.notes[lang].every(function (n) { return typeof n === "string" && n.length >= 15; }),"real notes " + trap.id);
    });
  });
  const main = Pgn.parse(trap.line).games[0].moves.map(function (m) { return m.uci; });
  const avoid = Pgn.parse(trap.avoidance.line).games[0].moves.map(function (m) { return m.uci; });
  let common = 0;
  while (common < Math.min(main.length,avoid.length) && main[common] === avoid[common]) common++;
  assert.ok(common >= 4 && common < Math.min(main.length,avoid.length),"avoidance branches before the trap " + trap.id);
});
guides.filter(function (g) { return /гамбит|gambit/i.test(g.name); }).forEach(function (guide) {
  assert.ok(traps.some(function (trap) { return trap.familyIds.indexOf(guide.id) >= 0; }),"gambit coverage " + guide.id);
});
["italian","fried-liver","traxler"].forEach(function (id) {
  assert.ok(traps.some(function (trap) { return trap.familyIds.indexOf(id) >= 0; }),"popular tactical opening " + id);
});
console.log("ok " + traps.length + " sourced traps: legal main/avoidance lines, bilingual per-ply notes, all gambit guides covered");
