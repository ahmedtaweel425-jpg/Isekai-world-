// Unified input: keyboard + mouse (pointer lock) + virtual touch controls feed one action map.
const BINDINGS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  attack: ['Mouse0'], parry: ['Mouse2', 'KeyQ'], dash: ['ShiftLeft', 'ShiftRight'], jump: ['Space'],
  ult: ['KeyR'], lock: ['Tab', 'KeyT', 'Mouse1'], menu: ['Escape'], grimoire: ['KeyG', 'KeyK'], party: ['KeyP'], inventory: ['KeyI'], map: ['KeyM'], journal: ['KeyJ'], kingdom: ['KeyU'], tame: ['KeyF'], mount: [],   // Shift+H (Expansion 7: H toggles the quest tracker)
  potion: ['KeyZ'],
  creator: ['KeyC'], creativePanel: ['KeyB'], fly: ['KeyV'], descend: ['ControlLeft', 'KeyX'], interact: ['KeyE'],
  skill1: ['Digit1'], skill2: ['Digit2'], skill3: ['Digit3'], skill4: ['Digit4'], skill5: ['Digit5'], skill6: ['Digit6'],
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressedSet = new Set();
    this.lookDX = 0; this.lookDY = 0; this.wheel = 0;
    this.touchMove = { x: 0, y: 0 };
    this.virtualHold = new Set();
    this.enabled = true;
    this.pointerLocked = false;
    this.dragging = false;
    this.wantLock = false;
    this.onLockLost = null;
    this._reverse = new Map();
    for (const [act, keys] of Object.entries(BINDINGS)) for (const k of keys) {
      if (!this._reverse.has(k)) this._reverse.set(k, []);
      this._reverse.get(k).push(act);
    }
    this._bind();
  }

  _press(code) {
    if (!this.down.has(code)) for (const a of this._reverse.get(code) || []) this.pressedSet.add(a);
    this.down.add(code);
  }
  _release(code) { this.down.delete(code); }

  _bind() {
    window.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      this._press(e.code);
    });
    window.addEventListener('keyup', (e) => this._release(e.code));
    window.addEventListener('blur', () => { this.down.clear(); this.virtualHold.clear(); });

    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('mousedown', (e) => {
      if (this.wantLock && !this.pointerLocked && c.requestPointerLock) {
        try { const p = c.requestPointerLock(); if (p?.catch) p.catch(() => {}); } catch { /* ignore */ }
      }
      this.dragging = true;
      this._press('Mouse' + e.button);
    });
    window.addEventListener('mouseup', (e) => { this.dragging = false; this._release('Mouse' + e.button); });
    window.addEventListener('mousemove', (e) => {
      if (this.pointerLocked || (this.dragging && e.buttons)) {
        this.lookDX += e.movementX || 0; this.lookDY += e.movementY || 0;
      }
    });
    c.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      const was = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === c;
      if (was && !this.pointerLocked && this.onLockLost) this.onLockLost();
    });
  }

  releaseLock() {
    this.wantLock = false;
    if (document.pointerLockElement) {
      const cb = this.onLockLost; this.onLockLost = null;
      document.exitPointerLock();
      setTimeout(() => { this.onLockLost = cb; }, 50);
    }
  }

  isDown(action) {
    if (this.virtualHold.has(action)) return true;
    for (const k of BINDINGS[action] || []) if (this.down.has(k)) return true;
    return false;
  }
  pressed(action) { return this.enabled && this.pressedSet.has(action); }
  virtualPress(action) { this.pressedSet.add(action); }
  setHold(action, on) { if (on) this.virtualHold.add(action); else this.virtualHold.delete(action); }

  moveVector() {
    let x = 0, y = 0;
    if (!this.enabled) return { x, y };
    if (this.isDown('forward')) y += 1;
    if (this.isDown('back')) y -= 1;
    if (this.isDown('left')) x -= 1;
    if (this.isDown('right')) x += 1;
    x += this.touchMove.x; y += this.touchMove.y;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }
  consumeLook() { const r = { dx: this.lookDX, dy: this.lookDY, wheel: this.wheel }; this.lookDX = this.lookDY = 0; this.wheel = 0; return r; }
  endFrame() { this.pressedSet.clear(); }
}
