[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/markxtime/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/markxtime/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Kickoff Clash

A complete 2-minute soccer match in the browser: **Azure FC** (blue, you) vs
**Crimson Rovers** (red, AI). Two 5-a-side teams on a marked pitch, two goals,
a ball with real flight, a scoreboard and a clock, and a full-time whistle with
a match report. No build step, no network requests, no libraries — open
`game/index.html` in desktop Chrome and play.

## How to play

- **Move** — WASD or arrow keys
- **Pass** — Space (or click the pitch to pass there, click a teammate to pass to them)
- **Shoot** — K (or J)
- **Sprint** — hold Shift (drains stamina; tired legs run slower)
- **Switch control** — click near a teammate while defending
- **Pause** — P or Esc
- **Mute** — M
- **Play again** — R after full time

You always control the blue player with the yellow ring. Control switches
automatically to the teammate nearest the ball, and to the receiver when you
pass. The goalkeeper guards the line and smothers fast shots; defenders press
and tackle; your teammates make supporting runs when you have the ball.

## The match

- 2 minutes, two 60-second halves; teams swap ends at half time.
- Kickoff after every goal; throw-ins, corners and goal kicks when the ball
  leaves the pitch.
- A goal brings a celebration: the crowd jumps, confetti falls, the scoreboard
  updates.
- Full time shows the score plus shots, passes, tackles and possession.

## Depth, not ball-chasing

- **Passing** leads the receiver's run and beats a press; a pass under
  pressure is the way out of trouble.
- **Pressing** wins the ball back: lean on the carrier and the tackle lands.
- **Shooting** rises and bends to the far corner; shoot from inside the box
  with space.
- **Stamina** rewards shaping a move: sprinting everywhere leaves the whole
  team walking late on.

## Sound

All sounds are synthesised with WebAudio (kick thump, referee's whistle,
crowd roar). Nothing is downloaded.

## Files

```
game/
  index.html        the page (canvas + status line, nothing else)
  src/
    config.js       tuning, pitch, teams, palette
    random.js       seeded random (deterministic screenshots)
    audio.js        synthesised sounds (WebAudio)
    input.js        keyboard + mouse
    players.js      squads, formation, running, stamina, tackling
    ball.js         ball physics, passes, shots, goals, out of bounds
    ai.js           pressing, covering, dribbling, passing, shooting
    match.js        clock, halves, kickoffs, restarts, score, stats
    render.js       pitch, goals, crowd, kits, ball, scoreboard, overlays
    shots.js        staged screenshot scenes (?shot=title|play|goal|end)
    main.js         boot, fixed-step loop, screens
```

## Screenshots

`?shot=title|play|goal|end&seed=N` stages a real scene by playing the match
forward with an autopilot, so every screenshot is a genuine render of the
game's own code.

## License

MIT — see `LICENSE`.
