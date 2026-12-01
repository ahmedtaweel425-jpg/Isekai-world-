import * as THREE from 'three';
import { clamp, damp, angleDamp, rand } from '../core/utils.js';

// Third-person orbit camera with smoothing, trauma-based shake, lock-on framing and a showcase mode.
export class CameraRig {
  constructor(camera, getHeight) {
    this.camera = camera;
    this.getHeight = getHeight;
    this.yaw = Math.PI; this.pitch = 0.32;
    this.dist = 9; this.targetDist = 9;
    this.focus = new THREE.Vector3();
    this.trauma = 0;
    this.mode = 'follow';
    this.showcaseAngle = 0;
    this.showcaseOffset = 0;
    this.fovKick = 0;
    this._tmp = new THREE.Vector3();
    this._look = new THREE.Vector3();
  }
  addShake(amount) { this.trauma = clamp(this.trauma + amount, 0, 1); }
  kickFov(v) { this.fovKick = Math.max(this.fovKick, v); }
  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  right(out = new THREE.Vector3()) { return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); }
  snapBehind(facing) { this.yaw = facing + Math.PI; }

  update(dt, rdt, target, look, settings, lockTarget) {
    const cam = this.camera;
    if (this.mode === 'showcase') {
      this.showcaseAngle += look.dx * 0.006;
      const c = this._tmp.copy(target.position);
      const r = 4.4 * (this.showcaseZoom || 1);
      const a = this.showcaseAngle + target.rotation.y;
      cam.position.set(c.x + Math.sin(a) * r, c.y + 1.55, c.z + Math.cos(a) * r);
      this._look.set(c.x, c.y + 1.15 * (this.showcaseZoom < 0.8 ? 1.25 : 1), c.z);
      cam.lookAt(this._look);
      if (this.showcaseOffset) { cam.translateX(this.showcaseOffset); }
      return;
    }
    const sens = 0.0028 * (settings.sensitivity || 1);
    this.yaw -= look.dx * sens;
    this.pitch += look.dy * sens * (settings.invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -0.45, 1.25);
    if (look.wheel) this.targetDist = clamp(this.targetDist + look.wheel * 1.2, 3.5, 22);

    const desiredFocus = this._tmp.copy(target.position); desiredFocus.y += 1.7;
    if (lockTarget && lockTarget.alive) {
      const dx = lockTarget.pos.x - target.position.x, dz = lockTarget.pos.z - target.position.z;
      const want = Math.atan2(-dx, -dz);
      this.yaw = angleDamp(this.yaw, want, 6, rdt);
      this.pitch = damp(this.pitch, 0.28 + (lockTarget.isBoss ? 0.12 : 0), 3, rdt);
      // frame between player and target
      desiredFocus.x += dx * 0.18; desiredFocus.z += dz * 0.18;
      desiredFocus.y += Math.min(4, (lockTarget.height || 2) * 0.15);
    }
    this.focus.x = damp(this.focus.x, desiredFocus.x, 14, rdt);
    this.focus.y = damp(this.focus.y, desiredFocus.y, 9, rdt);
    this.focus.z = damp(this.focus.z, desiredFocus.z, 14, rdt);
    if (this.focus.distanceToSquared(desiredFocus) > 400) this.focus.copy(desiredFocus);
    this.dist = damp(this.dist, this.targetDist, 6, rdt);

    const cp = Math.cos(this.pitch);
    cam.position.set(
      this.focus.x + Math.sin(this.yaw) * cp * this.dist,
      this.focus.y + Math.sin(this.pitch) * this.dist,
      this.focus.z + Math.cos(this.yaw) * cp * this.dist,
    );
    const gh = this.getHeight(cam.position.x, cam.position.z) + 0.6;
    if (cam.position.y < gh) cam.position.y = gh;
    cam.lookAt(this.focus);

    // Shake (trauma^2), decays in real time so it still works during hit-stop.
    if (this.trauma > 0) {
      const s = this.trauma * this.trauma;
      cam.position.x += rand(-1, 1) * s * 0.6;
      cam.position.y += rand(-1, 1) * s * 0.6;
      cam.rotation.z += rand(-1, 1) * s * 0.05;
      this.trauma = Math.max(0, this.trauma - rdt * 1.6);
    }
    const baseFov = window.innerWidth < window.innerHeight ? 75 : 62;
    this.fovKick = Math.max(0, this.fovKick - rdt * 18);
    const fov = baseFov + this.fovKick;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
