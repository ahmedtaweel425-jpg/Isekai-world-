import * as THREE from 'three';
import { roadDist } from './Terrain.js';

// Ground route planner for escorts: A* over a coarse grid that knows the static colliders (city walls, houses,
// trees), water and slopes, and prefers the roads (which is where the city gates are).
const CELL = 3;

export function clearAt(world, x, z, r) {
  const C = world.colliders, s = C.cell;
  for (let cx = Math.floor((x - r) / s); cx <= Math.floor((x + r) / s); cx++) for (let cz = Math.floor((z - r) / s); cz <= Math.floor((z + r) / s); cz++) {
    const list = C.map.get(C._key(cx, cz)); if (!list) continue;
    for (const c of list) {
      if (c.t === 0) { if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return false; continue; }
      const dx = x - Math.max(c.minX, Math.min(x, c.maxX)), dz = z - Math.max(c.minZ, Math.min(z, c.maxZ));
      if (dx * dx + dz * dz < r * r) return false;
    }
  }
  return true;
}

// Returns [Vector3…] from `from` to `to` (both included), or null when there is no way through.
export function planRoute(world, from, to, radius = 1.8) {
  const pad = 160, x0 = Math.min(from.x, to.x) - pad, z0 = Math.min(from.z, to.z) - pad;
  const W = Math.ceil((Math.max(from.x, to.x) + pad - x0) / CELL), H = Math.ceil((Math.max(from.z, to.z) + pad - z0) / CELL), N = W * H;
  const X = (i) => x0 + (i % W + 0.5) * CELL, Z = (i) => z0 + (Math.floor(i / W) + 0.5) * CELL;
  const id = (p) => Math.floor((p.z - z0) / CELL) * W + Math.floor((p.x - x0) / CELL);
  const cost = new Float32Array(N), high = new Float32Array(N);   // cost: 0 unknown, -1 blocked
  const look = (i) => {
    if (cost[i]) return cost[i];
    const x = X(i), z = Z(i), y = high[i] = world.getHeight(x, z, 1e4);
    let c = clearAt(world, x, z, radius) ? 1 : -1;
    if (c > 0) { if (y < 0.3) c += 5; if (roadDist(x, z) > 7) c += 0.35; }
    return cost[i] = c;
  };
  // the nearest free cell to a point that may itself stand inside an obstacle's margin
  const free = (p) => {
    const c = id(p); if (look(c) > 0) return c;
    let best = -1, bd = 1e9; const cx = c % W, cz = Math.floor(c / W);
    for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
      if (cx + dx < 0 || cz + dz < 0 || cx + dx >= W || cz + dz >= H) continue;
      const i = (cz + dz) * W + cx + dx, d = dx * dx + dz * dz; if (d < bd && look(i) > 0) { bd = d; best = i; }
    }
    return best;
  };
  const S = free(from), G = free(to); if (S < 0 || G < 0) return null;
  const g = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), shut = new Uint8Array(N);
  const gx = G % W, gz = Math.floor(G / W), h = (i) => Math.hypot(i % W - gx, Math.floor(i / W) - gz);
  const heap = [], key = [];   // binary heap
  const push = (i, k) => { let n = heap.length; heap.push(i); key.push(k); while (n) { const p = (n - 1) >> 1; if (key[p] <= k) break; heap[n] = heap[p]; key[n] = key[p]; n = p; } heap[n] = i; key[n] = k; };
  const pop = () => {
    const top = heap[0], li = heap.pop(), lk = key.pop(), L = heap.length;
    if (L) { let n = 0; for (;;) { let c = 2 * n + 1; if (c >= L) break; if (c + 1 < L && key[c + 1] < key[c]) c++; if (key[c] >= lk) break; heap[n] = heap[c]; key[n] = key[c]; n = c; } heap[n] = li; key[n] = lk; }
    return top;
  };
  g[S] = 0; push(S, h(S));
  while (heap.length) {
    const i = pop(); if (shut[i]) continue; shut[i] = 1; if (i === G) break;
    const x = i % W, z = Math.floor(i / W);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dz) || x + dx < 0 || z + dz < 0 || x + dx >= W || z + dz >= H) continue;
      const j = i + dz * W + dx; if (shut[j]) continue;
      const c = look(j); if (c < 0) continue;
      if (dx && dz && (look(i + dx) < 0 || look(i + dz * W) < 0)) continue;   // never cut a corner
      const len = dx && dz ? 1.4142 : 1, rise = Math.abs(high[j] - high[i]) / (CELL * len);
      const v = g[i] + len * (c + Math.max(0, rise - 0.5) * 3);
      if (v < g[j]) { g[j] = v; prev[j] = i; push(j, v + h(j)); }
    }
  }
  if (prev[G] < 0 && G !== S) return null;
  const cells = []; for (let i = G; i >= 0; i = prev[i]) cells.push(i); cells.reverse();
  // straighten: skip cells while the direct line stays clear and dry (looking at most ~45 m ahead)
  const seen = (a, b) => {
    const ax = X(a), az = Z(a), bx = X(b), bz = Z(b), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5);
    for (let k = 1; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (!clearAt(world, x, z, radius) || (world.getHeight(x, z, 1e4) < 0.3 && cost[b] < 5)) return false; }
    return true;
  };
  const out = [new THREE.Vector3(from.x, 0, from.z)];
  for (let a = 0; a < cells.length - 1;) { let b = Math.min(cells.length - 1, a + 15); while (b > a + 1 && !seen(cells[a], cells[b])) b--; out.push(new THREE.Vector3(X(cells[b]), 0, Z(cells[b]))); a = b; }
  if (clearAt(world, to.x, to.z, radius)) out.push(new THREE.Vector3(to.x, 0, to.z));
  return out;
}
