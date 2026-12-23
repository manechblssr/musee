use std::cmp::Ordering;
use std::collections::BinaryHeap;

use crate::plan::MuseumPlan;

const CELL: f64 = 0.25;
const CLEAR: f64 = 0.42;
const SQRT2: f64 = std::f64::consts::SQRT_2;

#[derive(Debug, Clone, Copy)]
struct Node {
    f: f64,
    idx: usize,
}

impl PartialEq for Node {
    fn eq(&self, other: &Self) -> bool {
        self.idx == other.idx
    }
}

impl Eq for Node {}

impl PartialOrd for Node {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Node {
    fn cmp(&self, other: &Self) -> Ordering {
        other
            .f
            .total_cmp(&self.f)
            .then_with(|| self.idx.cmp(&other.idx))
    }
}

/// Grille de marche A* (8 voisins + heuristique octile + lissage par ligne de vue).
#[derive(Debug, Clone)]
pub struct NavGrid {
    x0: f64,
    z0: f64,
    w: usize,
    h: usize,
    free: Vec<bool>,
}

impl NavGrid {
    #[must_use]
    pub fn from_plan(plan: &MuseumPlan) -> Self {
        let mut x0 = f64::INFINITY;
        let mut z0 = f64::INFINITY;
        let mut x1 = f64::NEG_INFINITY;
        let mut z1 = f64::NEG_INFINITY;
        for r in &plan.rooms {
            x0 = x0.min(r.min[0]);
            z0 = z0.min(r.min[1]);
            x1 = x1.max(r.max[0]);
            z1 = z1.max(r.max[1]);
        }
        let w = ((x1 - x0) / CELL).ceil().max(1.0) as usize + 1;
        let h = ((z1 - z0) / CELL).ceil().max(1.0) as usize + 1;
        let mut free = vec![false; w * h];

        let cols: Vec<[f64; 8]> = plan
            .colliders
            .iter()
            .map(|&[a, b, c, d]| [a - CLEAR, b - CLEAR, c + CLEAR, d + CLEAR, a, b, c, d])
            .collect();

        let in_room = |x: f64, z: f64| {
            plan.rooms.iter().any(|r| {
                x >= r.min[0] - 0.45
                    && x <= r.max[0] + 0.45
                    && z >= r.min[1] - 0.45
                    && z <= r.max[1] + 0.45
            })
        };

        let clear2 = CLEAR * CLEAR;
        for j in 0..h {
            let z = z0 + (j as f64) * CELL;
            for i in 0..w {
                let x = x0 + (i as f64) * CELL;
                if !in_room(x, z) {
                    continue;
                }
                let mut ok = true;
                for c in &cols {
                    if x < c[0] || x > c[2] || z < c[1] || z > c[3] {
                        continue;
                    }
                    let nx = x.clamp(c[4], c[6]);
                    let nz = z.clamp(c[5], c[7]);
                    if (x - nx).powi(2) + (z - nz).powi(2) < clear2 {
                        ok = false;
                        break;
                    }
                }
                free[j * w + i] = ok;
            }
        }

        Self { x0, z0, w, h, free }
    }

    fn cell_of(&self, x: f64, z: f64) -> (isize, isize) {
        (
            ((x - self.x0) / CELL).round() as isize,
            ((z - self.z0) / CELL).round() as isize,
        )
    }

    fn is_ok(&self, i: isize, j: isize) -> bool {
        if i < 0 || j < 0 {
            return false;
        }
        let (iu, ju) = (i as usize, j as usize);
        iu < self.w && ju < self.h && self.free[ju * self.w + iu]
    }

    fn pos_of(&self, i: usize, j: usize) -> [f64; 2] {
        [self.x0 + (i as f64) * CELL, self.z0 + (j as f64) * CELL]
    }

    fn nearest_free(&self, x: f64, z: f64, max_radius: isize) -> Option<(usize, usize)> {
        let (ci, cj) = self.cell_of(x, z);
        if self.is_ok(ci, cj) {
            return Some((ci as usize, cj as usize));
        }
        let mut best: Option<(usize, usize)> = None;
        let mut best_d = isize::MAX;
        for r in 1..=max_radius {
            if best.is_some() {
                break;
            }
            for dj in -r..=r {
                for di in -r..=r {
                    if di.abs().max(dj.abs()) != r || !self.is_ok(ci + di, cj + dj) {
                        continue;
                    }
                    let d = di * di + dj * dj;
                    if d < best_d {
                        best_d = d;
                        best = Some(((ci + di) as usize, (cj + dj) as usize));
                    }
                }
            }
        }
        best
    }

    /// Indique si `(x, z)` est dans une cellule praticable.
    #[must_use]
    pub fn walkable(&self, x: f64, z: f64) -> bool {
        let (i, j) = self.cell_of(x, z);
        self.is_ok(i, j)
    }

    /// Point de marche valide le plus proche dans un rayon `max_cells` cases.
    #[must_use]
    pub fn snap(&self, x: f64, z: f64, max_cells: isize) -> Option<[f64; 2]> {
        self.nearest_free(x, z, max_cells)
            .map(|(i, j)| self.pos_of(i, j))
    }

    fn line_of_sight(&self, ax: f64, az: f64, bx: f64, bz: f64) -> bool {
        let len = (bx - ax).hypot(bz - az);
        let n = (len / (CELL * 0.5)).ceil().max(1.0) as usize;
        for k in 1..n {
            let t = (k as f64) / (n as f64);
            let (i, j) = self.cell_of(ax + (bx - ax) * t, az + (bz - az) * t);
            if !self.is_ok(i, j) {
                return false;
            }
        }
        true
    }

    fn search(&self, s: (usize, usize), t: (usize, usize)) -> Option<Vec<[f64; 2]>> {
        const NB: [(isize, isize, f64); 8] = [
            (1, 0, 1.0),
            (-1, 0, 1.0),
            (0, 1, 1.0),
            (0, -1, 1.0),
            (1, 1, SQRT2),
            (1, -1, SQRT2),
            (-1, 1, SQRT2),
            (-1, -1, SQRT2),
        ];

        let total = self.w * self.h;
        let mut g = vec![f64::INFINITY; total];
        let mut from = vec![usize::MAX; total];
        let mut heap = BinaryHeap::new();

        let h = |i: usize, j: usize| -> f64 {
            let dx = (i as isize - t.0 as isize).unsigned_abs() as f64;
            let dy = (j as isize - t.1 as isize).unsigned_abs() as f64;
            dx.max(dy) + (SQRT2 - 1.0) * dx.min(dy)
        };

        let sk = s.1 * self.w + s.0;
        let tk = t.1 * self.w + t.0;
        g[sk] = 0.0;
        heap.push(Node {
            f: h(s.0, s.1),
            idx: sk,
        });

        let mut guard = 0usize;
        let mut found = false;
        while let Some(Node { f, idx: k }) = heap.pop() {
            if k == tk {
                found = true;
                break;
            }
            if guard >= 120_000 {
                break;
            }
            guard += 1;
            let i = k % self.w;
            let j = k / self.w;
            if f > g[k] + h(i, j) + 1e-6 {
                continue;
            }
            for &(di, dj, cost) in &NB {
                let ni = i as isize + di;
                let nj = j as isize + dj;
                if !self.is_ok(ni, nj) {
                    continue;
                }
                if di != 0
                    && dj != 0
                    && (!self.is_ok(i as isize + di, j as isize)
                        || !self.is_ok(i as isize, j as isize + dj))
                {
                    continue;
                }
                let nk = (nj as usize) * self.w + (ni as usize);
                let ng = g[k] + cost;
                if ng < g[nk] {
                    g[nk] = ng;
                    from[nk] = k;
                    heap.push(Node {
                        f: ng + h(ni as usize, nj as usize),
                        idx: nk,
                    });
                }
            }
        }

        if !found {
            return None;
        }
        let mut rev = Vec::new();
        let mut cur = tk;
        while cur != usize::MAX {
            rev.push(self.pos_of(cur % self.w, cur / self.w));
            if cur == sk {
                break;
            }
            cur = from[cur];
        }
        rev.reverse();
        Some(rev)
    }

    /// Calcule et lisse un chemin `[[x, z], ...]` de `(ax, az)` à `(bx, bz)`.
    #[must_use]
    pub fn find_path(&self, ax: f64, az: f64, bx: f64, bz: f64) -> Option<Vec<[f64; 2]>> {
        let s = self.nearest_free(ax, az, 6)?;
        let t = self.nearest_free(bx, bz, 12)?;
        let mut raw = self.search(s, t)?;
        if raw.is_empty() {
            return None;
        }
        raw[0] = [ax, az];
        let mut out = vec![raw[0]];
        let mut k = 0usize;
        while k + 1 < raw.len() {
            let mut far = raw.len() - 1;
            while far > k + 1 && !self.line_of_sight(raw[k][0], raw[k][1], raw[far][0], raw[far][1])
            {
                far -= 1;
            }
            out.push(raw[far]);
            k = far;
        }
        Some(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::Result;

    #[test]
    fn finds_paths_across_real_museum_plan() -> Result<()> {
        let plan = MuseumPlan::from_json_str(include_str!("../../../assets/models/musee-v2.json"))?;
        let grid = NavGrid::from_plan(&plan);

        // Hall -> Grande Salle Rouge (passage Nord)
        let path_rouge = grid.find_path(0.0, 5.6, 0.0, -30.0);
        assert!(
            path_rouge.is_some(),
            "Le chemin Hall -> Grande Salle Rouge doit exister"
        );

        // Hall -> Boutique -> Toilettes
        let path_boutique = grid.find_path(0.0, 5.6, -15.0, 0.0);
        assert!(
            path_boutique.is_some(),
            "Le chemin Hall -> Boutique doit exister"
        );

        // Hall -> Salle d'exposition
        let path_expo = grid.find_path(0.0, 5.6, 16.0, 0.0);
        assert!(path_expo.is_some(), "Le chemin Hall -> Expo doit exister");
        Ok(())
    }
}
