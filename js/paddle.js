class Paddle {
  constructor(scene) {
    this.normalWidth = 4;
    this.wideWidth   = 7;
    this.height = 0.55;
    this.depth  = 0.55;

    const geo = new THREE.BoxGeometry(this.normalWidth, this.height, this.depth);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff6600,
      emissive: 0x331100,
      metalness: 0.6,
      roughness: 0.3,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.set(0, -12, 0);
    scene.add(this.mesh);

    this.scene    = scene;
    this.currentW = this.normalWidth;
    this.targetW  = this.normalWidth;
    this.x        = 0;
    this.minX     = -11;
    this.maxX     = 11;
  }

  get y() { return this.mesh.position.y; }
  get width() { return this.currentW; }

  moveTo(worldX) {
    const hw = this.currentW / 2;
    this.x = Math.max(this.minX + hw, Math.min(this.maxX - hw, worldX));
    this.mesh.position.x = this.x;
  }

  setWide(isWide) {
    this.targetW = isWide ? this.wideWidth : this.normalWidth;
  }

  update(dt) {
    if (Math.abs(this.currentW - this.targetW) > 0.01) {
      this.currentW += (this.targetW - this.currentW) * Math.min(1, dt * 8);
      this.mesh.scale.x = this.currentW / this.normalWidth;
    }
  }

  // Returns offset -1..1 based on where ball hit the paddle
  hitOffset(ballX) {
    return (ballX - this.mesh.position.x) / (this.currentW / 2);
  }

  // AABB overlap check with ball
  overlaps(ballPos, ballR) {
    const hw = this.currentW / 2;
    const hh = this.height / 2;
    return (
      ballPos.x > this.mesh.position.x - hw - ballR &&
      ballPos.x < this.mesh.position.x + hw + ballR &&
      ballPos.y > this.mesh.position.y - hh - ballR &&
      ballPos.y < this.mesh.position.y + hh + ballR
    );
  }
}
