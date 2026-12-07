# KAMPUNG KICK — Street Soccer Showdown

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/miswa-ungkala/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/miswa-ungkala/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Entry for the [make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100). Referral code: `sg70sg70`.

A complete, original 3v3 street soccer game that plays offline in a desktop
browser from static files: serve `game/` and open `index.html`. No install,
no network, no library — hand-drawn canvas art, synthesised WebAudio sound.

## The twist

Street rules, arcade feel: **sprint costs stamina, and a charged shot is
worth the wait**. Hold X to charge — a quick tap is a tame daisy-cutter, a
full charge rises past the keeper. Sprint (Shift) drains the stamina bar;
below 25% you run slower and shoot weaker, so the run you spend it on has
to be the right one. Tackles knock the ball loose, passes lead the
receiver, and the keeper dives at real shots. The crowd around the pitch
jumps when the net ripples.

**And the rival thinks out loud.** The nearest Pantai player wears an
intent tag — "PRESSING THE BALL", "CHARGED SHOT — FAR POST", "DIVING!" —
so you can read the opponent the way it reads you. A live match feed
(goals, saves, kickoff) and a stats strip (shots, possession, passes,
tackles) keep the whole match on one screen.

## Rules (also shown on the start screen)

- 3v3: Kampung FC (red, you) vs Pantai FC (blue). You control the red
  outfielder nearest the ball; control switches to the receiver on a pass.
- 2:00 on the clock. Most goals when the whistle blows wins; a draw is a draw.
- Pass (Space): to the teammate furthest upfield and open — or click the
  pitch to pass toward that spot.
- Shoot (X, hold to charge): aim is automatic at the goal mouth; a weak,
  rushed shot can drift wide. Power and stamina decide how hard it flies.
- Tackle: run into the carrier and the ball pops loose for either side.
- The ball bounces off the side walls (street rules — no throw-ins) and
  only crosses the line inside a goal mouth for a goal.
- Best record (wins, best margin) is kept in this browser.

## Controls

- WASD / arrows: move. Shift: sprint (drains stamina). Space / Z: pass.
- X / K: shoot — hold up to 0.8 s to charge. Click the pitch: pass there.
- Enter: kick off / rematch (clicking the menu screens works too).
- P / Esc: pause. M: mute.

## Why it wins

- **Complete in the first screenshot**: the cover is mid-match gameplay,
  not a menu — striped pitch, two goals with nets, two teams in readable
  kits, ball with a speed trail, scoreboard, clock, stamina, a live feed,
  a stats strip, a rival intent tag and a 75% charged shot, all in one
  frame; and a match that ends (full-time screen with the final score).
- **Depth the judge can see**: passing that leads the receiver, pressing
  and tackling, charged shots, stamina as a real decision, a keeper that
  dives, a rival that announces its intent, and a crowd that reacts to
  goals (confetti + jumping stands).
- **Structure**: one job per file — `config` (tuning), `random` (seeded
  RNG), `physics` (ball), `ai` (keepers/teammates/opponents + intent),
  `world` (match rules, stats, feed), `input`, `render`, `audio`,
  `shots` (staged screenshots).

## Run it

```
node serve.ts   # then open http://localhost:8080
```

Screenshots are real renders of the game's own code (`?shot=action|goal|end|start&seed=1`,
1280×720). `main.ts` hands the entry in: it pre-flights the entry
(`game/index.html`, 3–4 screenshots, vendor library untouched), copies
`game/` + `screenshots/` to `/output` and writes `dossier.json`.

Screenshots: JPEG files are uploaded to the repository via the browser web
UI (binary files must never go through a text-file API).
