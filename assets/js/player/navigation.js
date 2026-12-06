/**
 * Navigation assistée : délègue la grille de marche et A* au module Rust WebAssembly (`WasmNavGrid`),
 * avec repli JS pur si WASM est indisponible.
 */
import { getWasm } from "../core/wasm.js";

const CELL = 0.25;
const CLEAR = 0.42; // rayon du visiteur + marge : le chemin ne frôle pas les murs

export function createNavigation(plan) {
  const wasm = getWasm();
  if (wasm?.WasmNavGrid) {
    const grid = new wasm.WasmNavGrid(JSON.stringify(plan));
    return {
      snap(x, z, max = 12) {
        return grid.snap(x, z, max) ?? null;
      },
      walkable(x, z) {
        return Boolean(grid.walkable(x, z));
      },
      path(ax, az, bx, bz) {
        return grid.find_path(ax, az, bx, bz) ?? null;
      },
    };
  }
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const r of plan.rooms) {
    x0 = Math.min(x0, r.min[0]); z0 = Math.min(z0, r.min[1]);
    x1 = Math.max(x1, r.max[0]); z1 = Math.max(z1, r.max[1]);
  }
  const W = Math.ceil((x1 - x0) / CELL) + 1;
  const H = Math.ceil((z1 - z0) / CELL) + 1;
  const free = new Uint8Array(W * H);
  const cols = plan.colliders.map(([a, b, c, d]) => ({ x0: a - CLEAR, z0: b - CLEAR, x1: c + CLEAR, z1: d + CLEAR, cx0: a, cz0: b, cx1: c, cz1: d }));
  const inRoom = (x, z) => plan.rooms.some((r) => x >= r.min[0] - 0.45 && x <= r.max[0] + 0.45 && z >= r.min[1] - 0.45 && z <= r.max[1] + 0.45);
  for (let j = 0; j < H; j++) {
    const z = z0 + j * CELL;
    for (let i = 0; i < W; i++) {
      const x = x0 + i * CELL;
      if (!inRoom(x, z)) continue;
      let ok = true;
      for (const c of cols) {
        if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue;
        const nx = Math.max(c.cx0, Math.min(x, c.cx1));
        const nz = Math.max(c.cz0, Math.min(z, c.cz1));
        if ((x - nx) ** 2 + (z - nz) ** 2 < CLEAR * CLEAR) { ok = false; break; }
      }
      free[j * W + i] = ok ? 1 : 0;
    }
  }

  const cellOf = (x, z) => [Math.round((x - x0) / CELL), Math.round((z - z0) / CELL)];
  const ok = (i, j) => i >= 0 && j >= 0 && i < W && j < H && free[j * W + i] === 1;
  const posOf = (i, j) => [x0 + i * CELL, z0 + j * CELL];

  /** Case libre la plus proche (spirale), ou null au-delà de `max` cases. */
  function nearestFree(x, z, max = 12) {
    const [ci, cj] = cellOf(x, z);
    if (ok(ci, cj)) return [ci, cj];
    let best = null, bd = Infinity;
    for (let r = 1; r <= max && !best; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !ok(ci + di, cj + dj)) continue;
          const d = di * di + dj * dj;
          if (d < bd) { bd = d; best = [ci + di, cj + dj]; }
        }
      }
    }
    return best;
  }

  /** Ligne de vue sur la grille (pas d'un quart de case). */
  function clear(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(len / (CELL * 0.5));
    for (let k = 1; k < n; k++) {
      const [i, j] = cellOf(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      if (!ok(i, j)) return false;
    }
    return true;
  }

  /* A* : tas binaire sur f = g + h (distance octile) */
  const g = new Float32Array(W * H);
  const from = new Int32Array(W * H);
  const seen = new Uint32Array(W * H);
  let stamp = 0;
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

  function search(s, t) {
    stamp++;
    const heap = [];
    const push = (k, f) => {
      heap.push([f, k]);
      let n = heap.length - 1;
      while (n > 0) {
        const p = (n - 1) >> 1;
        if (heap[p][0] <= heap[n][0]) break;
        [heap[p], heap[n]] = [heap[n], heap[p]];
        n = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const end = heap.pop();
      if (heap.length) {
        heap[0] = end;
        let n = 0;
        for (;;) {
          const l = 2 * n + 1, r = l + 1;
          let m = n;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === n) break;
          [heap[m], heap[n]] = [heap[n], heap[m]];
          n = m;
        }
      }
      return top;
    };
    const h = (i, j) => {
      const dx = Math.abs(i - t[0]), dy = Math.abs(j - t[1]);
      return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    };
    const sk = s[1] * W + s[0];
    const tk = t[1] * W + t[0];
    g[sk] = 0; from[sk] = -1; seen[sk] = stamp;
    push(sk, h(s[0], s[1]));
    let guard = 0;
    while (heap.length && guard++ < 120000) {
      const [, k] = pop();
      if (k === tk) break;
      const i = k % W, j = (k / W) | 0;
      for (const [di, dj, c] of NB) {
        const ni = i + di, nj = j + dj;
        if (!ok(ni, nj)) continue;
        if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue; // pas de coin coupé
        const nk = nj * W + ni;
        const ng = g[k] + c;
        if (seen[nk] === stamp && ng >= g[nk]) continue;
        seen[nk] = stamp; g[nk] = ng; from[nk] = k;
        push(nk, ng + h(ni, nj));
      }
    }
    if (seen[tk] !== stamp) return null;
    const cells = [];
    for (let k = tk; k !== -1; k = from[k]) cells.push(k);
    return cells.reverse().map((k) => posOf(k % W, (k / W) | 0));
  }

  return {
    /** Point de marche valide le plus proche, ou null. */
    snap(x, z, max) {
      const c = nearestFree(x, z, max);
      return c ? posOf(c[0], c[1]) : null;
    },
    walkable(x, z) {
      const [i, j] = cellOf(x, z);
      return ok(i, j);
    },
    /** Chemin lissé [[x, z], …] de (ax, az) à (bx, bz), ou null. */
    path(ax, az, bx, bz) {
      const s = nearestFree(ax, az, 6);
      const t = nearestFree(bx, bz);
      if (!s || !t) return null;
      const raw = search(s, t);
      if (!raw) return null;
      raw[0] = [ax, az];
      const out = [raw[0]];
      let k = 0;
      while (k < raw.length - 1) {
        let far = raw.length - 1;
        while (far > k + 1 && !clear(raw[k][0], raw[k][1], raw[far][0], raw[far][1])) far--;
        out.push(raw[far]);
        k = far;
      }
      return out;
    },
  };
}
