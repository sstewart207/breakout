const ROW_COLORS = [
  0xff3333, 0xff7700, 0xffee00,
  0x33ff88, 0x00ccff, 0xcc44ff,
  0xff33cc, 0xffffff,
];

const _dummy   = new THREE.Object3D();
const _color   = new THREE.Color();
const _zeroScale = new THREE.Matrix4().makeScale(0, 0, 0);

class BrickGrid {
  constructor(scene) {
    this.scene   = scene;
    this.bricks  = [];   // metadata per brick
    this.iMesh   = null; // InstancedMesh
    this.maxBricks = 120;
  }

  build(level) {
    this.clear();
    this._aliveCount = 0;

    const rows   = Math.min(3 + level, 10);
    const cols   = Math.min(7 + Math.floor(level / 2), 10);
    const bW     = 2.1;
    const bH     = 0.8;
    const bD     = 1.4;
    const padX   = 0.15;
    const padY   = 0.22;
    const startX = -(cols * (bW + padX)) / 2 + (bW + padX) / 2;
    const startY = 10;
    const total  = rows * cols;

    const geo = new THREE.BoxGeometry(bW, bH, bD);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.35 });
    this.iMesh = new THREE.InstancedMesh(geo, mat, total);
    this.iMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.iMesh);

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const color   = ROW_COLORS[r % ROW_COLORS.length];
      const armored = level >= 4 && r % 2 === 0;
      const hp      = armored ? 2 : 1;

      for (let c = 0; c < cols; c++) {
        const x = startX + c * (bW + padX);
        const y = startY - r * (bH + padY);

        _dummy.position.set(x, y, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.iMesh.setMatrixAt(idx, _dummy.matrix);

        _color.setHex(armored ? 0x778899 : color);
        this.iMesh.setColorAt(idx, _color);

        this.bricks.push({ idx, hp, maxHp: hp, baseColor: color, armored, x, y, alive: true });
        this._aliveCount++;
        idx++;
      }
    }
    this.iMesh.instanceMatrix.needsUpdate = true;
    this.iMesh.instanceColor.needsUpdate  = true;
  }

  _kill(i) {
    this.iMesh.setMatrixAt(this.bricks[i].idx, _zeroScale);
    this.iMesh.instanceMatrix.needsUpdate = true;
    this.bricks[i].alive = false;
    this._aliveCount--;
  }

  _flashWhite(i) {
    _color.setHex(0xffffff);
    this.iMesh.setColorAt(this.bricks[i].idx, _color);
    this.iMesh.instanceColor.needsUpdate = true;
    const b = this.bricks[i];
    setTimeout(() => {
      if (!b.alive || !this.iMesh) return;
      _color.setHex(b.armored ? 0x555566 : b.baseColor);
      this.iMesh.setColorAt(b.idx, _color);
      this.iMesh.instanceColor.needsUpdate = true;
    }, 90);
  }

  _hitBrick(i, velRef) {
    const b  = this.bricks[i];
    const hw = 1.05 + 0.42;
    const hh = 0.4  + 0.42;
    // bounce axis already determined by caller
    b.hp--;
    if (b.hp <= 0) {
      this._kill(i);
      SFX.brickBreak();
      return { score: b.armored ? 200 : 100, x: b.x, y: b.y, color: b.baseColor };
    }
    this._flashWhite(i);
    SFX.brickHit();
    return { score: 50, x: b.x, y: b.y, color: b.baseColor };
  }

  checkBallHit(ballPos, ballR, velRef) {
    for (let i = 0; i < this.bricks.length; i++) {
      if (!this.bricks[i].alive) continue;
      const b  = this.bricks[i];
      const hw = 1.05 + ballR;
      const hh = 0.4  + ballR;
      if (
        ballPos.x > b.x - hw && ballPos.x < b.x + hw &&
        ballPos.y > b.y - hh && ballPos.y < b.y + hh
      ) {
        const overlapX = hw - Math.abs(ballPos.x - b.x);
        const overlapY = hh - Math.abs(ballPos.y - b.y);
        if (overlapX < overlapY) velRef.vx *= -1;
        else                     velRef.vy *= -1;
        return this._hitBrick(i, velRef);
      }
    }
    return null;
  }

  checkBulletHit(bulletPos) {
    for (let i = 0; i < this.bricks.length; i++) {
      if (!this.bricks[i].alive) continue;
      const b = this.bricks[i];
      if (
        bulletPos.x > b.x - 1.05 && bulletPos.x < b.x + 1.05 &&
        bulletPos.y > b.y - 0.4  && bulletPos.y < b.y + 0.4
      ) {
        return this._hitBrick(i, null);
      }
    }
    return null;
  }

  get count() { return this._aliveCount || 0; }

  clear() {
    if (this.iMesh) {
      this.scene.remove(this.iMesh);
      this.iMesh.geometry.dispose();
      this.iMesh = null;
    }
    this.bricks = [];
  }
}
