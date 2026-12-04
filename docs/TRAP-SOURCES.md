# Opening traps

`assets/web/opening-traps.json` contains 37 trap lines and defensive branches, with Russian and English notes. Each entry links to its Lichess study chapter. The set covers every gambit guide currently bundled with Caissa, plus Italian, Fried Liver, Traxler and other openings.

Move sequences were checked with Caissa's legal move parser. The defensive branches were generated with Stockfish; they show one way to avoid the trap, rather than a unique or forced defence. Public study labels are not treated as engine verdicts. Explanations were written for Caissa; study comments were not copied.

To rebuild, set `STOCKFISH` to a local UCI executable and run:

```sh
node tools/build-opening-traps153.js
node tests/opening-traps.js
```

The chapter URLs and critical moves are recorded in the generator. Engine versions and search budgets may produce different defensive continuations.
