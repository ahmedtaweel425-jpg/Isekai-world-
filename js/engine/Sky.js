import * as THREE from 'three';
import { lerp, clamp, TAU } from '../core/utils.js';

// Keyframed anime-style palette across the day (t: 0=midnight, .25=sunrise, .5=noon, .75=sunset).
const KEYS = [
  { t: 0.00, top: 0x060418, hor: 0x1a1446, sun: 0x8090ff, li: 0.5, amb: 0.55, fog: 0x1c1640 },
  { t: 0.22, top: 0x1c1650, hor: 0x6a3c7a, sun: 0xff9a6a, li: 0.5, amb: 0.5, fog: 0x4a3060 },
  { t: 0.27, top: 0x4a7ad8, hor: 0xffa070, sun: 0xffc080, li: 1.2, amb: 0.5, fog: 0xd8a090 },
  { t: 0.35, top: 0x3a86f0, hor: 0xa8d4ff, sun: 0xfff2d8, li: 2.2, amb: 0.65, fog: 0xa8ccff },
  { t: 0.50, top: 0x2f7ff0, hor: 0xb8dcff, sun: 0xffffff, li: 2.6, amb: 0.7, fog: 0xb0d0ff },
  { t: 0.66, top: 0x3a76e0, hor: 0xc0d0ff, sun: 0xfff0d0, li: 2.2, amb: 0.65, fog: 0xb0c8f0 },
  { t: 0.74, top: 0x5a4ab0, hor: 0xff7a5a, sun: 0xff8a50, li: 1.2, amb: 0.5, fog: 0xd08070 },
  { t: 0.79, top: 0x221a5a, hor: 0x8a3a6a, sun: 0xff6a8a, li: 0.55, amb: 0.5, fog: 0x4a2850 },
  { t: 1.00, top: 0x060418, hor: 0x1a1446, sun: 0x8090ff, li: 0.5, amb: 0.55, fog: 0x1c1640 },
];
const ca = new THREE.Color(), cb = new THREE.Color();
function lerpColor(a, b, t, out) { ca.setHex(a); cb.setHex(b); return out.copy(ca).lerp(cb, t); }

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.time = 0.36;
    this.dayLength = 600; // seconds per full day
    this.paused = false;
    this.sunDir = new THREE.Vector3();
    this.nightFactor = 0;

    this.uniforms = {
      top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() },
      sunDir: { value: this.sunDir }, night: { value: 0 }, time: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
      fragmentShader: `
        uniform vec3 top, horizon, sunColor, sunDir; uniform float night, time; varying vec3 vDir;
        float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h1(i),h1(i+vec2(1,0)),f.x), mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec3 d = normalize(vDir); float h = d.y;
          vec3 col = mix(horizon, top, pow(clamp(h,0.,1.), 0.55));
          col = mix(col, horizon*0.55, smoothstep(0.0,-0.25,h));
          float sd = max(dot(d, sunDir), 0.);
          col += sunColor * (pow(sd, 900.)*4. + pow(sd, 10.)*0.28 + pow(sd,3.)*0.08);
          float md = max(dot(d, -sunDir), 0.);
          col += vec3(0.85,0.9,1.)*(pow(md,1800.)*3.) * night + vec3(0.25,0.3,0.6)*pow(md,24.)*0.25*night;
          vec3 p = d*190.; vec3 ip = floor(p);
          float r = fract(sin(dot(ip, vec3(12.9898,78.233,45.164)))*43758.5453);
          float star = step(0.9965, r) * (1. - smoothstep(0.05, 0.42, length(fract(p)-0.5)));
          col += vec3(star*(0.7+0.3*sin(time*3.+r*90.))) * night * smoothstep(0.0,0.25,h);
          // aurora ribbons at night
          float au = smoothstep(0.15,0.6,h) * (1.-smoothstep(0.6,0.95,h));
          float band = n2(vec2(d.x*4.+time*0.05, d.z*4.)) * n2(vec2(d.x*9.-time*0.08, d.z*2.));
          col += vec3(0.2,1.0,0.6)*band*au*night*0.55 + vec3(0.6,0.2,1.)*band*au*night*0.25;
          // drifting clouds
          if (h > 0.0) {
            vec2 uv = d.xz/(h+0.12)*1.6 + vec2(time*0.012, time*0.006);
            float c = n2(uv)*0.55 + n2(uv*2.3)*0.3 + n2(uv*5.1)*0.15;
            c = smoothstep(0.52, 0.85, c) * smoothstep(0.0, 0.3, h);
            vec3 cc = mix(horizon*1.15 + sunColor*0.15, vec3(0.15,0.13,0.3), night);
            col = mix(col, cc, c*0.75);
          }
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.shadow.camera.left = -70; this.sun.shadow.camera.right = 70;
    this.sun.shadow.camera.top = 70; this.sun.shadow.camera.bottom = -70;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 400;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a3a2a, 0.6);
    scene.add(this.hemi);
    this.lightColor = new THREE.Color();
  }
  setShadowSize(s) {
    this.sun.shadow.mapSize.set(s, s);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }
  sample() {
    const t = this.time;
    let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].t < t) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    return { a, b, f: clamp((t - a.t) / (b.t - a.t), 0, 1) };
  }
  hourString() {
    const hrs = (this.time * 24 + 24) % 24;
    const h = Math.floor(hrs), m = Math.floor((hrs - h) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
  isNight() { return this.nightFactor > 0.5; }
  update(dt, focus, camera, fog, elapsed) {
    if (!this.paused) this.time = (this.time + dt / this.dayLength) % 1;
    const ang = (this.time - 0.25) * TAU;
    this.sunDir.set(Math.cos(ang) * 0.75, Math.sin(ang), 0.42).normalize();
    const { a, b, f } = this.sample();
    lerpColor(a.top, b.top, f, this.uniforms.top.value);
    lerpColor(a.hor, b.hor, f, this.uniforms.horizon.value);
    lerpColor(a.sun, b.sun, f, this.uniforms.sunColor.value);
    lerpColor(a.fog, b.fog, f, fog.color);
    this.nightFactor = clamp(1 - (this.sunDir.y + 0.1) / 0.3, 0, 1);
    this.uniforms.night.value = this.nightFactor;
    this.uniforms.time.value = elapsed;
    this.dome.position.copy(camera.position);

    // Sun by day, moon by night (moon is opposite the sun).
    const lightDir = this.sunDir.y > -0.05 ? this.sunDir : this.sunDir.clone().negate();
    const li = lerp(a.li, b.li, f);
    this.sun.intensity = this.sunDir.y > -0.05 ? li : 0.75;
    lerpColor(a.sun, b.sun, f, this.lightColor);
    if (this.sunDir.y <= -0.05) this.lightColor.setHex(0x8fa0ff);
    this.sun.color.copy(this.lightColor);
    this.sun.position.copy(focus).addScaledVector(lightDir, 160);
    this.sun.target.position.copy(focus);
    this.hemi.intensity = lerp(a.amb, b.amb, f) + 0.15 + (this.ambientBoost || 0);
    this.hemi.color.copy(this.uniforms.horizon.value).lerp(new THREE.Color(0xffffff), 0.4);
    this.blood = (this.blood || 0) + ((this.bloodMoon ? 1 : 0) - (this.blood || 0)) * Math.min(1, dt * 1.5 + 0.002);
    if (this.blood > 0.01) {
      const red = new THREE.Color(0x8a0010);
      this.uniforms.top.value.lerp(new THREE.Color(0x200004), this.blood);
      this.uniforms.horizon.value.lerp(red, this.blood);
      fog.color.lerp(new THREE.Color(0x3a0008), this.blood);
      this.sun.color.lerp(new THREE.Color(0xff3040), this.blood);
      this.uniforms.night.value = Math.max(this.uniforms.night.value, this.blood);
    }
  }
}
