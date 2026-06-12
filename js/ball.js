class Ball {
  constructor(scene, x = 0, y = -8, vx = 0, vy = 0) {
    const geo = new THREE.SphereGeometry(0.42, 16, 16);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x004444,
      roughness: 0.3,
      metalness: 0.5,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(x, y, 0);
    scene.add(this.mesh);

    this.scene = scene;
    this.vx = vx || (Math.random() * 2 - 1) * 4;
    this.vy = vy || 7;
    this.speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    this.active = true;
  }

  update(dt) {
    if (!this.active) return;
    this.mesh.position.x += this.vx * dt;
    this.mesh.position.y += this.vy * dt;
  }

  // Normalise speed after any velocity change to avoid drift
  normalizeSpeed(target) {
    const s = Math.sqrt(this.vx * this.vx + this.vy * this.vy) || 1;
    this.vx = (this.vx / s) * target;
    this.vy = (this.vy / s) * target;
    this.speed = target;
  }

  // Returns true if ball went below the paddle (out of bounds)
  checkWalls(minX, maxX, maxY) {
    const r = 0.42;
    // Left / right
    if (this.mesh.position.x - r < minX) {
      this.mesh.position.x = minX + r;
      this.vx = Math.abs(this.vx);
      SFX.wall();
    }
    if (this.mesh.position.x + r > maxX) {
      this.mesh.position.x = maxX - r;
      this.vx = -Math.abs(this.vx);
      SFX.wall();
    }
    // Top
    if (this.mesh.position.y + r > maxY) {
      this.mesh.position.y = maxY - r;
      this.vy = -Math.abs(this.vy);
      SFX.wall();
    }
    // Bottom — ball lost
    if (this.mesh.position.y < -16) {
      return true;
    }
    return false;
  }

  // Bounce off paddle; offset (-1..1) controls angle
  bounceOffPaddle(paddleY, offset) {
    this.mesh.position.y = paddleY + 0.6 + 0.35;
    const angle = offset * (Math.PI / 3); // max 60° from vertical
    const s = this.speed;
    this.vx = Math.sin(angle) * s;
    this.vy = Math.abs(Math.cos(angle) * s);
    SFX.paddle();
  }

  remove() {
    this.scene.remove(this.mesh);
    this.active = false;
  }
}
