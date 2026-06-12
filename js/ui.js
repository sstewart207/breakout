const UI = {
  scoreEl:   document.getElementById('score'),
  livesEl:   document.getElementById('lives'),
  levelEl:   document.getElementById('level'),
  powerupEl: document.getElementById('powerup-box'),
  comboEl:   document.getElementById('combo-box'),
  overlay:   document.getElementById('overlay'),
  startBtn:  document.getElementById('start-btn'),
  _comboTimeout: null,

  setScore(n)  { this.scoreEl.textContent = n; },
  setLives(n)  { this.livesEl.textContent = n; },
  setLevel(n)  { this.levelEl.textContent = n; },

  setCombo(n) {
    if (n < 2) { this.comboEl.style.opacity = 0; return; }
    this.comboEl.textContent = `x${n} COMBO`;
    this.comboEl.style.opacity = 1;
    clearTimeout(this._comboTimeout);
    this._comboTimeout = setTimeout(() => { this.comboEl.style.opacity = 0; }, 1000);
  },

  showOverlay(title, sub, btnText) {
    this.overlay.querySelector('h1').textContent = title;
    this.overlay.querySelector('p').textContent  = sub;
    this.startBtn.textContent = btnText;
    this.overlay.classList.remove('hidden');
  },
  hideOverlay() { this.overlay.classList.add('hidden'); },

  showLevelComplete(nextLevel, cb) {
    const el   = document.getElementById('level-complete');
    const text = document.getElementById('level-complete-text');
    text.textContent = `LEVEL ${nextLevel}`;
    el.classList.add('show');
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(cb, 200);
    }, 1800);
  },

  setPowerups(list) {
    this.powerupEl.textContent = list.length ? '⚡ ' + list.join('  ') : '';
  },

  // Pool of reusable divs — no createElement/GC churn during combos
  _floatPool: [],
  _floatNext: 0,
  _initFloatPool() {
    for (let i = 0; i < 16; i++) {
      const el = document.createElement('div');
      el.className = 'float-score';
      el.style.opacity = '0';
      document.body.appendChild(el);
      this._floatPool.push(el);
    }
  },
  floatScore(screenX, screenY, text, color) {
    if (!this._floatPool.length) this._initFloatPool();
    const el = this._floatPool[this._floatNext];
    this._floatNext = (this._floatNext + 1) % this._floatPool.length;
    el.textContent = text;
    el.style.left  = screenX + 'px';
    el.style.top   = screenY + 'px';
    el.style.color = color;
    // Restart the CSS animation by forcing reflow on the class
    el.classList.remove('float-score');
    void el.offsetWidth; // reflow
    el.classList.add('float-score');
  },
};
