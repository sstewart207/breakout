// ─── Audio ────────────────────────────────────────────────────────────────────
const SFX = (() => {
  let ctx = null;
  let _noiseBuf = null; // pre-generated — reused every brick hit

  function getCtx() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      // Pre-generate noise buffer once at startup
      _noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.07, ctx.sampleRate);
      const d = _noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.round((Math.random() * 2 - 1) * 4) / 4;
    }
    return ctx;
  }
  function tone(freq, type, duration, gainVal = 0.18, detune = 0) {
    try {
      const c = getCtx();
      const osc = c.createOscillator();
      const g   = c.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value    = detune;
      g.gain.setValueAtTime(gainVal, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
      osc.connect(g); g.connect(c.destination);
      osc.start(); osc.stop(c.currentTime + duration);
    } catch (_) {}
  }
  return {
    paddle:     () => tone(260, 'square',   0.08),
    wall:       () => tone(180, 'square',   0.07, 0.12),
    brickHit: () => {
      try {
        const c = getCtx();
        const src = c.createBufferSource();
        src.buffer = _noiseBuf; // reuse pre-generated buffer — zero allocation
        const g = c.createGain();
        g.gain.setValueAtTime(0.18, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.07);
        src.connect(g); g.connect(c.destination); src.start();
        const osc = c.createOscillator();
        const g2  = c.createGain();
        osc.type = 'square'; osc.frequency.value = 260;
        g2.gain.setValueAtTime(0.08, c.currentTime);
        g2.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.05);
        osc.connect(g2); g2.connect(c.destination);
        osc.start(); osc.stop(c.currentTime + 0.05);
      } catch(_) {}
    },
    brickBreak: () => { tone(600, 'sawtooth', 0.06, 0.18); tone(300, 'sawtooth', 0.15, 0.18, -50); },
    powerup:    () => { [440, 660, 880].forEach((f, i) => setTimeout(() => tone(f, 'sine', 0.12, 0.2), i * 60)); },
    shoot:      () => tone(800, 'square',   0.05, 0.1),
    enemy:      () => { tone(200, 'sawtooth', 0.1, 0.2); tone(100, 'sawtooth', 0.18, 0.2, -100); },
    levelUp:    () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 'sine', 0.2, 0.2), i * 80)); },
    death:      () => { tone(300, 'sawtooth', 0.3, 0.25); tone(150, 'sawtooth', 0.5, 0.25); },
    gameOver:   () => { [400, 320, 240, 160].forEach((f, i) => setTimeout(() => tone(f, 'sawtooth', 0.25, 0.2), i * 120)); },
    sweep: (fromHz = 80, toHz = 2400, duration = 1.6, gainVal = 0.22) => {
      try {
        const c = getCtx();
        const osc = c.createOscillator();
        const g   = c.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(fromHz, c.currentTime);
        osc.frequency.exponentialRampToValueAtTime(toHz, c.currentTime + duration);
        g.gain.setValueAtTime(gainVal, c.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
        osc.connect(g); g.connect(c.destination);
        osc.start(); osc.stop(c.currentTime + duration);
      } catch(_) {}
    },
  };
})();

// ─── Renderer ─────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
// Start conservative — full-screen canvas at 2x DPR is 4x the pixels to shade
let curPixelRatio = Math.min(window.devicePixelRatio, 1.5);
renderer.setPixelRatio(curPixelRatio);
renderer.setClearColor(0x000008);
document.body.prepend(renderer.domElement);

// Adaptive resolution — drops DPR if frames run slow, raises it back when there's headroom
const _frameTimes = [];
function adaptResolution(dt) {
  _frameTimes.push(dt);
  if (_frameTimes.length < 60) return;          // sample ~1s
  const avg = _frameTimes.reduce((a, b) => a + b, 0) / _frameTimes.length;
  _frameTimes.length = 0;
  const maxDpr = Math.min(window.devicePixelRatio, 1.5);
  if (avg > 0.0208 && curPixelRatio > 0.75) {   // slower than ~48fps → downscale
    curPixelRatio = Math.max(0.75, curPixelRatio - 0.25);
    renderer.setPixelRatio(curPixelRatio);
  } else if (avg < 0.015 && curPixelRatio < maxDpr) { // faster than ~66fps → upscale
    curPixelRatio = Math.min(maxDpr, curPixelRatio + 0.25);
    renderer.setPixelRatio(curPixelRatio);
  }
}

const scene  = new THREE.Scene();
scene.fog    = new THREE.FogExp2(0x000010, 0.012);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.set(0, -1, 32);
camera.lookAt(0, 1, 0);

// ─── Lighting — ambient + 1 directional only ──────────────────────────────────
scene.add(new THREE.AmbientLight(0x111122, 2.5));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.4);
dirLight.position.set(6, 12, 15);
scene.add(dirLight);

// ─── Starfield — cached refs so game loop never touches scene.children ────────
const starPointsArr = [];

function buildStarfield() {
  const count = 3000;
  const pos   = new Float32Array(count * 3);
  const col   = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i*3]   = (Math.random() - 0.5) * 160;
    pos[i*3+1] = (Math.random() - 0.5) * 100;
    pos[i*3+2] = -30 + Math.random() * -80;
    const b = 0.5 + Math.random() * 0.5;
    col[i*3]   = b * (0.6 + Math.random() * 0.4);
    col[i*3+1] = b * (0.6 + Math.random() * 0.4);
    col[i*3+2] = b;
  }
  const geo1 = new THREE.BufferGeometry();
  geo1.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo1.setAttribute('color',    new THREE.BufferAttribute(col, 3));
  const p1 = new THREE.Points(geo1, new THREE.PointsMaterial({ size: 0.22, vertexColors: true }));
  scene.add(p1);
  starPointsArr.push(p1);

  const band = 1800;
  const bp   = new Float32Array(band * 3);
  const bc   = new Float32Array(band * 3);
  for (let i = 0; i < band; i++) {
    const a = Math.random() * Math.PI * 2;
    bp[i*3]   = Math.cos(a) * (25 + Math.random() * 35);
    bp[i*3+1] = Math.sin(a * 0.15) * 9 + (Math.random() - 0.5) * 7;
    bp[i*3+2] = -70 + Math.random() * -20;
    const t = Math.random();
    bc[i*3]   = 0.4 + t * 0.5;
    bc[i*3+1] = 0.3 + t * 0.3;
    bc[i*3+2] = 0.7 + t * 0.3;
  }
  const geo2 = new THREE.BufferGeometry();
  geo2.setAttribute('position', new THREE.BufferAttribute(bp, 3));
  geo2.setAttribute('color',    new THREE.BufferAttribute(bc, 3));
  const p2 = new THREE.Points(geo2, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, opacity: 0.7 }));
  scene.add(p2);
  starPointsArr.push(p2);
}
buildStarfield();

function addNebula(x, y, z, color, opacity, size) {
  const geo = new THREE.PlaneGeometry(size, size * 0.6);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
  const m   = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.z = Math.random() * Math.PI;
  scene.add(m);
  return m;
}
const nebulas = [
  addNebula(-18,  8, -40, 0x220055, 0.14, 40),
  addNebula( 20, -5, -50, 0x003344, 0.10, 50),
  addNebula(  0, 14, -45, 0x110022, 0.16, 35),
];

// ─── Particles — single Points draw call via ShaderMaterial ──────────────────
const _particleVert = `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3  aColor;
  varying float vAlpha;
  varying vec3  vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (260.0 / -mv.z);
    gl_Position  = projectionMatrix * mv;
  }
`;
const _particleFrag = `
  varying float vAlpha;
  varying vec3  vColor;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    gl_FragColor = vec4(vColor, vAlpha * (1.0 - d * 1.8));
  }
`;

class ParticleSystem {
  constructor(scene, poolSize = 120) {
    this.poolSize = poolSize;
    this._pPos   = new Float32Array(poolSize * 3);
    this._pSize  = new Float32Array(poolSize);
    this._pAlpha = new Float32Array(poolSize);
    this._pColor = new Float32Array(poolSize * 3);
    this._vx     = new Float32Array(poolSize);
    this._vy     = new Float32Array(poolSize);
    this._life   = new Float32Array(poolSize);
    this._maxLife= new Float32Array(poolSize);
    this._active = new Uint8Array(poolSize);
    this._next   = 0;
    this._c      = new THREE.Color();

    // Move all inactive points off-screen
    for (let i = 0; i < poolSize; i++) this._pPos[i*3+2] = -9999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this._pPos,   3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize',    new THREE.BufferAttribute(this._pSize,  1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha',   new THREE.BufferAttribute(this._pAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor',   new THREE.BufferAttribute(this._pColor, 3).setUsage(THREE.DynamicDrawUsage));

    const mat = new THREE.ShaderMaterial({
      vertexShader:   _particleVert,
      fragmentShader: _particleFrag,
      transparent: true,
      depthWrite:  false,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this._geo = geo;
  }

  burst(x, y, color, count = 12) {
    this._c.setHex(color);
    for (let i = 0; i < count; i++) {
      const idx = this._next;
      this._next = (this._next + 1) % this.poolSize;
      this._pPos[idx*3]   = x + (Math.random()-0.5)*0.5;
      this._pPos[idx*3+1] = y + (Math.random()-0.5)*0.5;
      this._pPos[idx*3+2] = (Math.random()-0.5)*0.5;
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.8;
      const speed = 4 + Math.random() * 8;
      this._vx[idx] = Math.cos(angle) * speed;
      this._vy[idx] = Math.sin(angle) * speed;
      const life = 0.35 + Math.random() * 0.35;
      this._life[idx]    = life;
      this._maxLife[idx] = life;
      this._active[idx]  = 1;
      this._pColor[idx*3]   = this._c.r;
      this._pColor[idx*3+1] = this._c.g;
      this._pColor[idx*3+2] = this._c.b;
      this._pSize[idx]  = 6 + Math.random() * 8;
      this._pAlpha[idx] = 1;
    }
  }

  explosion(x, y) {
    this.burst(x, y, 0xff2244, 16);
    this.burst(x, y, 0xff8800, 8);
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < this.poolSize; i++) {
      if (!this._active[i]) continue;
      dirty = true;
      this._pPos[i*3]   += this._vx[i] * dt;
      this._pPos[i*3+1] += this._vy[i] * dt;
      this._vy[i] -= 5 * dt;
      this._life[i] -= dt;
      if (this._life[i] <= 0) {
        this._active[i]  = 0;
        this._pSize[i]   = 0;
        this._pAlpha[i]  = 0;
        this._pPos[i*3+2] = -9999; // move off-screen
      } else {
        const t = this._life[i] / this._maxLife[i];
        this._pAlpha[i] = t;
        this._pSize[i]  = t * 10;
      }
    }
    if (dirty) {
      this._geo.attributes.position.needsUpdate = true;
      this._geo.attributes.aSize.needsUpdate    = true;
      this._geo.attributes.aAlpha.needsUpdate   = true;
      this._geo.attributes.aColor.needsUpdate   = true;
    }
  }
}

// ─── Ball trail — single Line draw call ───────────────────────────────────────
class BallTrail {
  constructor(scene, length = 20) {
    this.length = length;
    this.scene  = scene;
    this._positions = new Float32Array(length * 3);
    // Start all positions off-screen
    for (let i = 0; i < length; i++) this._positions[i*3+2] = -9999;
    this._head = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this._positions, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.LineBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.55 });
    this.line = new THREE.Line(geo, mat);
    this.line.frustumCulled = false;
    scene.add(this.line);
    this._geo = geo;
  }

  update(ballPos) {
    // Shift all points left by one (drop oldest), append newest at the end.
    // Keeps the line chronological so it never snaps across the screen.
    this._positions.copyWithin(0, 3);
    const last = (this.length - 1) * 3;
    this._positions[last]   = ballPos.x;
    this._positions[last+1] = ballPos.y;
    this._positions[last+2] = ballPos.z;
    this._geo.attributes.position.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < this.length; i++) this._positions[i*3+2] = -9999;
    this._geo.attributes.position.needsUpdate = true;
    this._head = 0;
  }

  remove() { this.scene.remove(this.line); }
}

// ─── Field boundaries ─────────────────────────────────────────────────────────
const FIELD = { minX: -12, maxX: 12, maxY: 14 };
function addWallLine(x1, y1, x2, y2) {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(x1, y1, 0), new THREE.Vector3(x2, y2, 0),
  ]);
  scene.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x004488, opacity: 0.5, transparent: true })));
}
addWallLine(FIELD.minX, -15, FIELD.minX, FIELD.maxY);
addWallLine(FIELD.maxX, -15, FIELD.maxX, FIELD.maxY);
addWallLine(FIELD.minX, FIELD.maxY, FIELD.maxX, FIELD.maxY);

// ─── Game objects ─────────────────────────────────────────────────────────────
const paddle    = new Paddle(scene);
const brickGrid = new BrickGrid(scene);
const bulletMgr = new BulletManager(scene);
const powerupMgr= new PowerUpManager(scene);
const enemyMgr  = new EnemyManager(scene);
const particles = new ParticleSystem(scene);

let balls      = [];
let trails     = [];
let score      = 0;
let lives      = 3;
let level      = 1;
let running    = false;
let gunActive  = false;
let nebulaFrame= 0;
let combo      = 0;
let comboTimer = 0;
let shakeAmt   = 0;
let paused     = false;
const pauseEl  = document.getElementById('pause-overlay');
const COMBO_WINDOW = 1.0;
const flashEl  = document.getElementById('flash');

// ─── Input ────────────────────────────────────────────────────────────────────
const mouse  = { x: 0, y: 0 };
const ray    = new THREE.Raycaster();
const plane  = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const target = new THREE.Vector3();
const keys   = {};
const PADDLE_KB_SPEED = 22;

window.addEventListener('mousemove', e => {
  mouse.x =  (e.clientX / window.innerWidth)  * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});
window.addEventListener('click', () => {
  if (!running || !gunActive) return;
  bulletMgr.fire(paddle.mesh.position.x, paddle.mesh.position.y);
});
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'Space' && running && gunActive) bulletMgr.fire(paddle.mesh.position.x, paddle.mesh.position.y);
  if (['ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyN' && e.shiftKey && running) brickGrid.clear();
  if (e.code === 'Escape' && running) {
    paused = !paused;
    pauseEl.classList.toggle('hidden', !paused);
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ─── FX helpers ───────────────────────────────────────────────────────────────
function screenFlash(cssColor) {
  flashEl.style.backgroundColor = cssColor;
  flashEl.style.opacity = '0.12';
  setTimeout(() => { flashEl.style.opacity = '0'; }, 80);
}
function shake(amount) { shakeAmt = amount; }

const _scrV = new THREE.Vector3();
function worldToScreen(wx, wy) {
  _scrV.set(wx, wy, 0).project(camera);
  return {
    x: (_scrV.x + 1) / 2 * window.innerWidth,
    y: -(_scrV.y - 1) / 2 * window.innerHeight,
  };
}

// ─── Game helpers ─────────────────────────────────────────────────────────────
function spawnBall(vx, vy) {
  const b = new Ball(scene, paddle.mesh.position.x, paddle.mesh.position.y + 1.2, vx, vy);
  b.normalizeSpeed(22 + level * 0.8);
  balls.push(b);
  trails.push(new BallTrail(scene, 20));
}

function addScore(val, wx, wy, color) {
  score += val;
  UI.setScore(score);
  if (wx !== undefined) {
    const s = worldToScreen(wx, wy);
    UI.floatScore(s.x, s.y, `+${val}`, color || '#fff');
  }
}

function onPowerupEvent(event, type) {
  if (event === 'collected') {
    if (type === 'MULTI_BALL')  { spawnBall(); spawnBall(); }
    if (type === 'GUN')          gunActive = true;
    if (type === 'WIDE_PADDLE')  paddle.setWide(true);
  } else if (event === 'expired') {
    if (type === 'GUN')          gunActive = false;
    if (type === 'WIDE_PADDLE')  paddle.setWide(false);
  }
  UI.setPowerups(powerupMgr.getActiveLabels());
}

function onBrickDestroyed(result) {
  comboTimer = COMBO_WINDOW;
  combo++;
  const mult   = Math.min(combo, 8);
  const actual = result.score * mult;
  const css    = '#' + (result.color || 0xffffff).toString(16).padStart(6, '0');
  addScore(actual, result.x, result.y, css);
  UI.setCombo(combo);
  screenFlash(css);
  shake(mult >= 4 ? 0.25 : 0.1);
  if (combo === 5) SFX.sweep(300, 1200, 0.35, 0.12);
  if (combo === 8) SFX.sweep(400, 2400, 0.4,  0.15);
  powerupMgr.spawnAt(result.x, result.y);
  particles.burst(result.x, result.y, result.color || 0xffffff);
}

function loseLife() {
  lives--;
  UI.setLives(lives);
  SFX.death();
  balls.forEach(b => b.remove());   balls = [];
  trails.forEach(t => t.remove());  trails = [];
  bulletMgr.clear();
  if (lives <= 0) { endGame(false); return; }
  spawnBall();
}

function nextLevel() {
  running = false;
  level++;
  SFX.levelUp();
  SFX.sweep(60, 2800, 1.8, 0.18);
  balls.forEach(b => b.remove());   balls = [];
  trails.forEach(t => t.remove());  trails = [];
  bulletMgr.clear();
  powerupMgr.clearAll();
  gunActive = false;
  paddle.setWide(false);
  enemyMgr.clear();
  for (let i = 0; i < 6; i++) {
    setTimeout(() => {
      particles.burst(
        (Math.random()-0.5)*18, (Math.random()-0.5)*10,
        [0x00ffff, 0xff00ff, 0xffff00, 0xff8800][Math.floor(Math.random()*4)], 18
      );
    }, i * 280);
  }
  UI.showLevelComplete(level, () => {
    brickGrid.build(level);
    if (level >= 4) enemyMgr.spawnRow(Math.min(2 + Math.floor((level-4)/2), 5), 7);
    UI.setLevel(level);
    UI.setPowerups([]);
    spawnBall();
    running = true;
  });
}

function startGame() {
  score = 0; lives = 3; level = 1; running = true; gunActive = false;
  UI.setScore(0); UI.setLives(3); UI.setLevel(1); UI.setPowerups([]);
  UI.hideOverlay();
  balls.forEach(b => b.remove());   balls = [];
  trails.forEach(t => t.remove());  trails = [];
  bulletMgr.clear(); powerupMgr.clearAll(); enemyMgr.clear();
  brickGrid.build(level);
  spawnBall();
}

function endGame(won) {
  running = false;
  if (won)  UI.showOverlay('YOU WIN',    `Score: ${score}`, 'PLAY AGAIN');
  else    { SFX.gameOver(); UI.showOverlay('GAME OVER', `Score: ${score}`, 'TRY AGAIN'); }
}

UI.startBtn.addEventListener('click', startGame);
document.getElementById('pause-restart').addEventListener('click', () => {
  paused = false; pauseEl.classList.add('hidden'); startGame();
});
document.getElementById('pause-quit').addEventListener('click', () => {
  paused = false; running = false; pauseEl.classList.add('hidden');
  balls.forEach(b => b.remove());   balls = [];
  trails.forEach(t => t.remove());  trails = [];
  bulletMgr.clear(); powerupMgr.clearAll(); enemyMgr.clear(); brickGrid.clear();
  UI.showOverlay('BREAKOUT', 'Move mouse to control paddle • Click / SPACE to shoot (when armed)', 'PLAY');
});

// ─── Debug ────────────────────────────────────────────────────────────────────
let stats = null;
if (typeof Stats !== 'undefined') {
  stats = new Stats();
  stats.showPanel(0); // 0=fps, 1=ms, 2=mem — click to cycle
  stats.dom.style.cssText = 'position:absolute;top:0;right:0;cursor:pointer;opacity:0.9;z-index:999';
  document.body.appendChild(stats.dom);
} else {
  console.warn('stats.js failed to load — FPS panel disabled, game still runs');
}
const dcEl = document.getElementById('drawcalls');

// ─── Game loop ─────────────────────────────────────────────────────────────────
let last = 0;
function loop(ts) {
  if (stats) stats.begin();
  requestAnimationFrame(loop);
  const dt = Math.min((ts - last) / 1000, 0.05);
  last = ts;
  nebulaFrame++;

  // Starfield drift — cached refs, not scene traversal
  starPointsArr[0].rotation.z += dt * 0.002;
  starPointsArr[1].rotation.z += dt * 0.001;

  // Nebula pulse — throttled to every 30 frames (imperceptible visually)
  if (nebulaFrame % 30 === 0) {
    const t = nebulaFrame * 0.016 * 0.3;
    nebulas[0].material.opacity = 0.08 + Math.sin(t)         * 0.05;
    nebulas[1].material.opacity = 0.06 + Math.sin(t + 2.1)   * 0.04;
    nebulas[2].material.opacity = 0.10 + Math.sin(t + 4.2)   * 0.05;
  }

  particles.update(dt);

  if (paused) { renderer.render(scene, camera); return; }

  // Combo decay
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) { combo = 0; UI.setCombo(0); }
  }

  // Camera shake
  if (shakeAmt > 0.01) {
    camera.position.x = (Math.random()-0.5) * shakeAmt;
    camera.position.y = -1 + (Math.random()-0.5) * shakeAmt;
    shakeAmt *= 0.82;
  } else if (shakeAmt > 0) {
    shakeAmt = 0;
    camera.position.x = 0;
    camera.position.y = -1;
  }

  if (!running) { renderer.render(scene, camera); return; }

  // Paddle
  ray.setFromCamera(mouse, camera);
  ray.ray.intersectPlane(plane, target);
  paddle.moveTo(target.x);
  if (keys['ArrowLeft'])  paddle.moveTo(paddle.x - PADDLE_KB_SPEED * dt);
  if (keys['ArrowRight']) paddle.moveTo(paddle.x + PADDLE_KB_SPEED * dt);
  paddle.update(dt);

  // Bullets
  bulletMgr.update(dt, brickGrid, enemyMgr, (result) => {
    if (result && typeof result === 'object') onBrickDestroyed(result);
    else addScore(result);
  });

  powerupMgr.update(dt, paddle, onPowerupEvent);
  enemyMgr.update(dt);

  // Balls
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    if (!b.active) { trails[i]?.remove(); balls.splice(i,1); trails.splice(i,1); continue; }

    b.update(dt);
    trails[i]?.update(b.mesh.position);

    if (b.checkWalls(FIELD.minX, FIELD.maxX, FIELD.maxY)) {
      b.remove(); trails[i]?.remove(); balls.splice(i,1); trails.splice(i,1); continue;
    }

    if (b.vy < 0 && paddle.overlaps(b.mesh.position, 0.42)) {
      const offset = paddle.hitOffset(b.mesh.position.x);
      b.bounceOffPaddle(paddle.y, Math.max(-0.95, Math.min(0.95, offset)));
    }

    const eOx = enemyMgr.checkBallHit(b.mesh.position, 0.42);
    if (eOx !== -99) {
      b.vy *= -1;
      addScore(150, b.mesh.position.x, b.mesh.position.y, '#ff2244');
      particles.explosion(b.mesh.position.x, b.mesh.position.y);
      screenFlash('#ff0000');
      shake(0.3);
    }

    const vel = { vx: b.vx, vy: b.vy };
    const hit = brickGrid.checkBallHit(b.mesh.position, 0.42, vel);
    if (hit) { b.vx = vel.vx; b.vy = vel.vy; onBrickDestroyed(hit); }
  }

  if (balls.length === 0 && running)    loseLife();
  if (brickGrid.count === 0 && running) nextLevel();

  renderer.render(scene, camera);
  adaptResolution(dt);
  if (nebulaFrame % 10 === 0) {
    const i = renderer.info.render;
    dcEl.textContent = `draw: ${i.calls}  tris: ${i.triangles}  dpr: ${curPixelRatio.toFixed(2)}`;
  }
  if (stats) stats.end();
}
requestAnimationFrame(loop);
