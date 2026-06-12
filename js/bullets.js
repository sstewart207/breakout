class BulletManager {
  constructor(scene) {
    this.scene   = scene;
    this.bullets = [];
    this.cooldown = 0;
  }

  fire(x, y) {
    if (this.cooldown > 0) return;
    this.cooldown = 0.22;

    const geo = new THREE.CylinderGeometry(0.07, 0.07, 0.6, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffff00, emissive: 0x888800 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.5, 0);
    this.scene.add(mesh);
    this.bullets.push({ mesh, vy: 22 });
    SFX.shoot();
  }

  update(dt, brickGrid, enemyMgr, onScore) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.mesh.position.y += b.vy * dt;

      // Off top of screen
      if (b.mesh.position.y > 16) {
        this._remove(i);
        continue;
      }

      // Hit brick
      const hit = brickGrid.checkBulletHit(b.mesh.position);
      if (hit) {
        onScore(hit);
        this._remove(i);
        continue;
      }

      // Hit enemy
      if (enemyMgr && enemyMgr.checkBulletHit(b.mesh.position)) {
        onScore(150);
        this._remove(i);
        SFX.enemy();
      }
    }
  }

  _remove(i) {
    this.scene.remove(this.bullets[i].mesh);
    this.bullets.splice(i, 1);
  }

  clear() {
    this.bullets.forEach(b => this.scene.remove(b.mesh));
    this.bullets = [];
  }
}
