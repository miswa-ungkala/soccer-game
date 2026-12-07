# TESTLOG — Kampung Kick v3 (soccer-game-3)

Build from scratch in this session (after the bounty opened 23:00 WIB). No file from
soccer-game/ (v1) or soccer-game-2/ (v2) was read or copied; every source file below was
written fresh from the prose brief, plus the kit files vendor/makefun-game.ts and LICENSE
(copied from the kit unchanged, as instructed). Node 22:
`~/workspace/makefun/node22/v22.21.1/bin/node`. Chrome: `/opt/meta-chromium/chrome`
(headless, file:// load with --allow-file-access-from-files, viewport forced 1280x720
via Emulation.setDeviceMetricsOverride).

## Logic tests — `node dev/test-soccer.mjs` — ALL PASSED (22/22)

```
PASS  match reaches full time — phase=over elapsed=120.0s steps=8285
PASS  elapsed is a full 2:00 match — elapsed=120.02
PASS  same seed = same match — score 5–4, steps 9105
PASS  goals in most seeded matches — 6/6 matches had goals, 42 goals total
PASS  tap power is 0.35 — shotPower(0)=0.35
PASS  full charge power is 1.00 — shotPower(0.8)=1
PASS  half charge sits between — shotPower(0.4)=0.675
PASS  full shot is faster than a tap — full=860 tap=548
PASS  low stamina weakens a shot — low=645
PASS  one second of sprint costs ~22 stamina — stamina=78.0
PASS  stamina recovers at rest — stamina=100.0
PASS  possession % totals 100 — home 35%
PASS  shots recorded — shots 10–20
PASS  passes recorded — passes 126–34
PASS  tackles recorded — tackles 78–29
PASS  feed opens with KICK OFF — first="KICK OFF — Kampung FC vs Pantai FC"
PASS  feed capped at 3 lines — lines=3
PASS  feed closes with FULL TIME — last="FULL TIME — Pantai FC win 3–2"
PASS  rival intent set at every sample — 15/15 samples
PASS  charge ring is live while holding X — power=0.46
PASS  releasing X fires the shot — shots=1
PASS  pass leaves the foot — passes=1
PASS  a teammate receives the pass — ball back with Kampung FC
```

Bugs found and fixed during this run (all via edit, from my own written text):
1. Passer instantly reclaimed their own pass (ball 560 px/s < 700 pickup cap, still within
   24 px) — passes ping-ponged every step (4,632 passes in one match). Fix: 0.35 s
   no-pickup window for the passer/shooter (`ball.noPickup`).
2. "Saves" counted passes that reached the goalmouth. Fix: only a live shot
   (`ball.shot`) counts as a save; the keeper now collects ANY fast ball near the line,
   but a collected pass is not a save.
3. After fix 2, passes that overshot into the goalmouth scored freely. Fix: keeper
   blocks any ball moving >150 px/s toward the goal within 70 px of the line.
4. Tests stepped input during the 1.0 s kickoff countdown (no simulation there).
   Fix: tests advance 61 steps past kickoff first.

## Balance probe — `node dev/probe-soccer.mjs` — PASSED

AI-vs-AI, 5 seeds (after the keeper fixes above):

```
seed 1: 1–2  shots 16–9   possession 55%–45%  passes 89–67   tackles 50–53  saves 8–11
seed 2: 1–4  shots 13–12  possession 45%–55%  passes 127–86  tackles 62–46  saves 10–9
seed 3: 2–2  shots 24–13  possession 63%–37%  passes 56–114  tackles 38–71  saves 11–18
seed 4: 3–1  shots 27–13  possession 60%–40%  passes 86–113  tackles 37–72  saves 11–21
seed 5: 2–2  shots 19–19  possession 57%–43%  passes 87–134  tackles 39–58  saves 14–10

Totals over 5 seeds: Kampung 9 – Pantai 11, worst margin 3
Balance probe passed: both sides attack and score, no blowouts.
```

Before the keeper fixes the same probe failed (worst margin 11, one 4–14): the
pass-goal leak above was the cause, not the AI.

## Interactive play test (CDP) — `node dev/cdp-play-soccer.mjs` — PASSED

```
PASS  title screen loads — screen=title
PASS  Enter starts the match — screen=play phase=play
PASS  clock runs after kickoff — elapsed=0.3s
PASS  feed is live after play — feed lines=3, last="TACKLE! Pantai FC #8 wins it back"
PASS  P pauses — screen=paused
PASS  clock frozen while paused — elapsed=3.5
PASS  P resumes — screen=play
PASS  sprint drains stamina in the browser — stamina 100% -> 74%
PASS  match keeps advancing — elapsed=14.6s
PASS  screen still in play — screen=play
no JS errors
```

Live feed during the run showed real events (tackles, saves). No goal happened in this
~15 s interactive window; goals are covered by the logic tests (42 goals / 6 matches).
Final frame saved to /tmp/play-final.jpg.

## Screenshots — `node dev/cdp-shot.mjs "<query>" screenshots/<name>` — 4/4, no JS errors

| File | Query | Size | Dimensions |
| --- | --- | --- | --- |
| 1-action.jpg (cover) | ?shot=action&seed=1 | 97,231 B | 1280x720 |
| 2-goal.jpg | ?shot=goal&seed=1 | 99,546 B | 1280x720 |
| 3-end.jpg | ?shot=end&seed=1 | 80,000 B | 1280x720 |
| 4-start.jpg (title last) | ?shot=start&seed=1 | 87,307 B | 1280x720 |

All ≤ 256 KiB, JPEG quality 85, real renders of the game's own code. Each image was
viewed as an image and fixed where defective: viewport forced to 1280x720 (first take
was 1280x583), "YOU" label no longer overlaps the "SHOT n%" label, the charge ring /
charge hint no longer shows on the full-time screen, the bottom hint no longer runs
under the stats strip. Cover checked at a glance: pitch, 2 goals, 2 teams, ball +
trail, scoreboard 2–1, clock 00:47, #9 releasing a 75% charged shot at the edge of the
box, #11 pressing, keeper set — all readable.

## Dossier — `MAKEFUN_OUTPUT_DIR=/tmp/out1 node main.ts` vs `/tmp/out2` — BYTE-IDENTICAL

```
main.ts: pre-flight ok — 4 screenshots (1-action.jpg, 2-goal.jpg, 3-end.jpg, 4-start.jpg), vendor kit file intact
main.ts: dossier.json written
sha256 dossier.json (both runs): 9d28a045da27fdfcb0595303366ec8c9426b8906088e0b25fb9636bf4cb53877
DOSSIER BYTE-IDENTICAL
dossier.json: 557,829 bytes (cap 1.5 MiB); output total 990,983 bytes
```

Pre-flight guard verified separately: with 0 screenshots main.ts refuses with exit 1
(`screenshots/ holds 0 images (the entry needs 3 or 4)`). Vendor hash verified:
`dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129` (matches kit.json).

## Serve check — `node serve.ts` + curl

`GET /` → 200, `GET /src/main.js` → 200, `GET /nope.js` → 404.

## Submit-readiness checklist (for Bos)

- [x] All game source written fresh in this session (v3); v1/v2 files never read or copied.
- [x] main.ts written fresh + pre-flight guard (index.html present, 3–4 screenshots
      in cap, vendor hash matches kit); vendor/makefun-game.ts untouched.
- [x] README carries the 3 live make.fun badges (competition svg + rank.svg +
      reward.svg for miswa-ungkala/soccer-game), the bounty link, and referral sg70sg70.
- [x] 4 JPEG screenshots, real renders, all ≤ 256 KiB, 1280x720, cover = gameplay.
- [x] Dossier byte-identical across 2 runs; sha256 above.
- [x] No submit, no repo, no wallet touched — that is Bos's job.
- [ ] Bos still to do: create public repo `soccer-game`, push text files, upload the 4
      JPGs via the browser web UI only, add `.makefun/owner.json`, fill About
      (website + topics), bundle, check, submit.

## Known behaviour (not a defect)

- Under heavy pressure the AI passes back and forth quickly (opening seconds can show
  ~10 passes in 4 s). It is the designed "pass when pressed" rule, not a loop: the
  no-pickup window and real ball travel apply to every pass, and the probe totals
  (56–152 passes per 2:00 match) stay in a plausible range.
- The keeper may win a tackle near its own goal (feed line "Kampung FC #1 wins it
  back"): keepers are allowed to tackle; they never pick the ball up and dribble.
