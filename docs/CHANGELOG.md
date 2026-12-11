# Changes

## 1.5.4.2

- PGN import hides the previous report. You can return to the same move without running the analysis again.
- The preview stops when the first report opens. Scores in the game list have their own column.
- Opening lessons roll back wrong moves and show a hint after three mistakes.
- The trainer gives playable alternatives more accurate grades.
- Aligned navigation icons and moved the launch logo closer to the title.

## 1.5.4.1

- Update prompts have an explicit Later action and stay open on backdrop taps and Back.
- Android downloads the matching release APK, verifies its GitHub SHA-256, package, version and signer, then opens the system installer.

## 1.5.4

- Added interactive opening lessons for either color and a full Traxler reference game. Opening analysis now starts at the displayed position.
- Expanded the offline puzzle set to 1,028 and added persistent unique solved counts.
- Added a board preview during PGN calculation and held exceptional grades until refinement. Tightened great moves and independent verification of sacrifices.
- Separated Android checkmate pulses and removed redundant engine progress and opening grading work.

## 1.5.3

- Collected a week of usage reports. Fixed large material blunders being softened in lost positions, tightened great-move conditions, refined sound-sacrifice detection and separated missed chances from newly losing moves.
- Deep review publishes a preliminary pass; Threads, Hash and refinement time are configurable. Android runs reviews in a separate foreground service with cancellation and durable partial results.
- Large PGNs use a header-only worker catalogue and replay only the selected game. Failed imports/refinements preserve the available report. Games and the last report are saved locally.
- Trainer solution replay uses one-second intervals. Offline fallback no longer waits for a slow online request; promotion closes when the run expires.
- Added 37 sourced traps and defensive branches, covering every bundled gambit guide.
- Fixed mixed-depth MultiPV handling, update retry after transient failures and clock changes caused by system-time corrections.

Measured deep review on one 73-ply desktop fixture: 54.2 → 42.7 s (21.3% less time); first report at 2.3 s. Default refinement budget changed from 2000 to 600 ms, so search depth can differ. This is not a phone benchmark. See [1.5.3 notes](update-1.5.3.md).

## 1.5.2.2

- Trainer precomputes the current position and canonical reply while the player thinks; assessments reuse pending/completed searches. Terminal positions need no search.
- Revealed solutions play on the board every 2.5 seconds, with move sounds and complete browsable history. Navigation pauses playback.
- Trainer promotion uses the same themed piece picker as play and analysis, including Escape cancellation.
- Fast PGN reports open after the initial pass while critical moves refine in the background. Move selection survives refinement; new imports cancel old jobs. Deep review retains its previous search budget.
- On the desktop Stockfish fixture (73 plies), initial report: 0.8 s; complete refinement: 4.9 s, versus 10.8 s previously. These are local measurements, not Android timing guarantees.

## 1.5.2.1

- Confirmed opening theory retains book badges; only moves outside the opening index receive engine grades.
- Opening review animates brilliant/great moves and plays check/checkmate sound and vibration on navigation.
- Trainer attempts move and play sound immediately; assessment follows asynchronously, with rollback on a wrong move or engine failure.
- 800/1200 presets use bounded MultiPV candidates and fixed search depths instead of arbitrary legal moves or low-skill randomness. Ratings remain approximate.
- Update checks understand four-part version numbers. Versions through 1.5.2 need a manual download of this hotfix.

## 1.5.2

- Fixed offline puzzle repetition: bundled and cached puzzles share persisted shuffled cycles per rating.
- Trainer checkmates now play the end sound and show mate/winner animations once; select chevrons sit inside their borders.
- Arrows start off on upgrade; later explicit choices persist. Added a shared vibration toggle.
- Added 800 Elo, reduced 1200 to skill 1, removed the duplicate 3500 preset.
- PGN entry is visible immediately; Paste reads the browser or Android clipboard and preserves input on failure.
- Added 20 opening families: 70 opening families, 616 opening lines, plus 11 mating lessons.
- Opening moves use full-strength before/after engine grades, never automatic book badges.
- Debounced public Masters continuations and example game PGN import, with saved offline data and no account requirement.

## 1.5.1

- GitHub update checks: version, short bilingual notes, full release link, ABI-specific APK and persistent opt-out.
- 600 offline puzzles plus anonymous online Lichess puzzles, validated cache and offline fallback.
- Trainer setup locks during a run; full-width start, concise labels, move history and direct retries without solution spoilers. Two failed attempts still allow credit; the third or help forfeits it. Removed UCI entry.
- Unlimited premove queues, projected pieces and whole-queue cancellation on an illegal move.
- Clock-aware bot search budgets and uninterrupted opponent move animations.
- Eleven basic mating lessons in a new Checkmates filter, with Russian and English notes.
- Theme-colored queen, settings focus spacing and equal aligned action buttons.

## 1.5.0

- Mixed offline trainer: 60 Lichess puzzles, engine feedback, practice, sprint and survival.
- Classic, Gruvbox and Catppuccin themes; four Lichess piece sets with previews.
- Three hints per game, each with an arrow, best-move badge and target tint.
- Double arrows jump five full moves across all history views.
- Subtle move colors and a distinct animated great-move badge.
- Random extra thinking time for bots in timed games, charged to the bot clock.
- Separated, bordered Cancel button in settings.

## 1.4.1

- Added capture.mp3 for captures and sound when stepping through opening lines.
- Premoves visibly place the piece on a softly red future square. Pending moves
  can be cancelled and are validated after the bot replies; recaptures, promotion
  and castling are supported. A fast bot reply no longer interrupts a held piece.
- Installed the selected queen and laurel icon, including APK PNG fallbacks,
  adaptive/themed launcher artwork, header and startup screen.

## 1.4.0

- Russian and English throughout the app, including opening plans and move explanations.
- Supplied Chess.com sounds for start, moves, check, castling, promotion,
  premoves, low time and game end; volume control and mute.
- Resignation confirmation, color-specific timeout badges and delayed result
  windows after the end sound and vibration plus 1.5 seconds.
- Reopen the game report from the board. Completed reviews open immediately;
  an active review continues in the analysis view without restarting.
- Tighter header alignment, more room above Start, centered license/source
  links and separated result buttons.
- Three optional Caissa SVG concepts in `docs/branding/`; the installed knight stays.

## 1.3.0

- Caissa name and green knight; APK PNG icon fallbacks.
- Bot presets, chess clocks, resignation and postgame accuracy/performance.
- Check haptics, volume slider and full-strength hints.
- Fixed check-square gaps and touch promotion dialog dismissal.

## 1.2.0

- Faster batch analysis, per-side move counts and cached evaluations.
- Piece movement, result badges, game-history navigation and opening lessons.
- 50 opening families, 395 variations and optional Lichess continuations.
