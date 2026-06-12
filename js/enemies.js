class EnemyManager {
  constructor(scene) {
    this.scene   = scene;
    this.enemies = [];
  }

  spawnRow(count, y) {
    const spacing = 22 / (count + 1);
    for (let i = 0; i < count; i++) {
      const x = -11 + spacing * (i + 1);
      this._createEnemy(x, y);
    }
  }

  _createEnemy(x, y) {
    const geo = new THREE.OctahedronGeometry(0.55);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff2255,
      emissive: 0x440011,
      metalness: 0.4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, 0);
    this.scene.add(mesh);
    this.enemies.push({ mesh, dir: Math.random() > 0.5 ? 1 : -1, speed: 2.5 + Math.random() * 1.5 });
  }

  update(dt) {
    for (const e of this.enemies) {
      e.mesh.position.x += e.dir * e.speed * dt;
      e.mesh.rotation.y += dt * 2;
      if (e.mesh.position.x > 11 || e.mesh.position.x < -11) {
        e.dir *= -1;
      }
    }
  }

  // Returns true and removes enemy if bullet hits
  checkBulletHit(bulletPos) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.mesh.position.x - bulletPos.x;
      const dy = e.mesh.position.y - bulletPos.y;
      if (Math.sqrt(dx*dx + dy*dy) < 0.8) {
        this.scene.remove(e.mesh);
        this.enemies.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  // Returns offset (-1..1) if ball hits an enemy, removes it; -99 = no hit
  checkBallHit(ballPos, ballR) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.mesh.position.x - ballPos.x;
      const dy = e.mesh.position.y - ballPos.y;
      if (Math.sqrt(dx*dx + dy*dy) < 0.9 + ballR) {
        const ox = (ballPos.x - e.mesh.position.x) / 0.9;
        this.scene.remove(e.mesh);
        this.enemies.splice(i, 1);
        SFX.enemy();
        return ox;
      }
    }
    return -99;
  }

  clear() {
    this.enemies.forEach(e => this.scene.remove(e.mesh));
    this.enemies = [];
  }
}
