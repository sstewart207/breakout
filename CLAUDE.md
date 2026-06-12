# brealout — Three.js Breakout Clone

## Stack
- Three.js r128 (CDN), vanilla JS, no bundler
- Web Audio API for all SFX
- Script load order matters: ui → ball → bullets → paddle → powerups → enemies → bricks → main

## File map
- `index.html` — all CSS + script tags
- `js/ui.js` — score/lives/level display, float score pool (16 divs), combo timeout
- `js/ball.js` — Ball class; vx=0 on spawn is intentional (constructor randomizes it)
- `js/bullets.js` — bullet pool for laser powerup
- `js/paddle.js` — Paddle class, mouse tracking
- `js/powerups.js` — falling powerup capsules (MULTI_BALL, LASER, WIDE, SLOW, SHIELD)
- `js/enemies.js` — enemy system
- `js/bricks.js` — BrickGrid with InstancedMesh (up to 120 bricks); armored bricks (hp=2) on even rows at level 4+
- `js/main.js` — game loop, SFX module, ParticleSystem (120-slot pool), BallTrail, all state

## Known bugs / todo
- `bricks.js:89-90` — dead code: `hw` and `hh` vars defined inside `_hitBrick()` but never used
- `main.js:~638` — race condition: loseLife() and nextLevel() can fire in the same frame
- Ball horizontal drift — speed not normalized after wall bounces (only on spawn)

## Missing features
- High score (localStorage)
- Touch controls (touchmove on canvas → moveTo()) — needed for Android/Capacitor
- Varied brick patterns per level (currently just rows)
- Win condition / ending screen

## Dev server
```
npx serve . -l 3456
```
(use `-l` not `--port`)

## Android plan
Capacitor wrapper — needs touchmove listener on canvas before wrapping.
