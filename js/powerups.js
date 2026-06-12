const POWERUP_TYPES = {
  MULTI_BALL:   { color: 0x00ffff, label: 'MULTI-BALL', duration: 0 },
  GUN:          { color: 0xffff00, label: 'GUN',        duration: 10 },
  WIDE_PADDLE:  { color: 0xff00ff, label: 'WIDE',       duration: 12 },
};

class PowerUpManager {
  constructor(scene) {
    this.scene   = scene;
    this.falling = [];   // items on screen
    this.active  = {};   // type -> seconds remaining (0 = instant/consumed)
    this.timers  = {};
  }

  // Called by BrickGrid when a brick is destroyed
  spawnAt(x, y) {
    this._dryStreak = (this._dryStreak || 0) + 1;
    // 55% chance, plus guaranteed drop if 4 breaks in a row with nothing
    if (Math.random() > 0.55 && this._dryStreak < 4) return;
    this._dryStreak = 0;
    const keys  = Object.keys(POWERUP_TYPES);
    const type  = keys[Math.floor(Math.random() * keys.length)];
    const def   = POWERUP_TYPES[type];

    const geo  = new THREE.SphereGeometry(0.35, 8, 8);
    const mat  = new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.4 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, 0);
    this.scene.add(mesh);
    this.falling.push({ mesh, type });
  }

  update(dt, paddle, onCollect) {
    // Tick active timers
    for (const type in this.timers) {
      this.timers[type] -= dt;
      if (this.timers[type] <= 0) {
        delete this.timers[type];
        delete this.active[type];
        onCollect('expired', type);
      }
    }

    // Move falling powerups
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const p = this.falling[i];
      p.mesh.position.y -= 4 * dt;
      p.mesh.rotation.z += dt * 2;

      // Off screen
      if (p.mesh.position.y < -16) {
        this._removeFalling(i);
        continue;
      }

      // Paddle catch
      const hw = paddle.width / 2;
      const px = paddle.mesh.position.x;
      const py = paddle.mesh.position.y;
      if (
        p.mesh.position.x > px - hw &&
        p.mesh.position.x < px + hw &&
        p.mesh.position.y > py - 0.5 &&
        p.mesh.position.y < py + 0.8
      ) {
        this._apply(p.type, onCollect);
        this._removeFalling(i);
        SFX.powerup();
      }
    }
  }

  _apply(type, onCollect) {
    const def = POWERUP_TYPES[type];
    this.active[type] = true;
    if (def.duration > 0) {
      this.timers[type] = def.duration;
    }
    onCollect('collected', type);
  }

  isActive(type) { return !!this.active[type]; }

  clearFalling() {
    this.falling.forEach(p => this.scene.remove(p.mesh));
    this.falling = [];
  }

  clearAll() {
    this.clearFalling();
    this.active = {};
    this.timers = {};
  }

  _removeFalling(i) {
    this.scene.remove(this.falling[i].mesh);
    this.falling.splice(i, 1);
  }

  getActiveLabels() {
    return Object.keys(this.active).map(t => POWERUP_TYPES[t].label);
  }
}
