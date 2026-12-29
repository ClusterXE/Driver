// Статические препятствия в пространственной сетке.
export interface Obstacle {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** если задан — это круг радиуса r в центре прямоугольника */
  r?: number;
  off?: boolean;
}

const CELL = 16;

export class World {
  private grid = new Map<number, Obstacle[]>();

  private key(i: number, j: number) {
    return i * 4096 + j;
  }

  private cells(o: Obstacle, fn: (k: number) => void) {
    for (let i = Math.floor(o.x0 / CELL); i <= Math.floor(o.x1 / CELL); i++)
      for (let j = Math.floor(o.z0 / CELL); j <= Math.floor(o.z1 / CELL); j++) fn(this.key(i, j));
  }

  box(x0: number, x1: number, z0: number, z1: number): Obstacle {
    const o: Obstacle = { x0, x1, z0, z1 };
    this.cells(o, (k) => {
      const l = this.grid.get(k);
      if (l) l.push(o);
      else this.grid.set(k, [o]);
    });
    return o;
  }

  circle(x: number, z: number, r: number): Obstacle {
    const o = this.box(x - r, x + r, z - r, z + r);
    o.r = r;
    return o;
  }

  remove(o: Obstacle) {
    this.cells(o, (k) => {
      const l = this.grid.get(k);
      if (l) this.grid.set(k, l.filter((q) => q !== o));
    });
  }

  /** Выталкивание круга из препятствий: нормаль и глубина самого сильного пересечения */
  hit(x: number, z: number, R: number): { nx: number; nz: number; push: number } | null {
    let best: { nx: number; nz: number; push: number } | null = null;
    const list = new Set<Obstacle>();
    this.cells({ x0: x - R, x1: x + R, z0: z - R, z1: z + R }, (k) => this.grid.get(k)?.forEach((o) => list.add(o)));
    for (const o of list) {
      if (o.off) continue;
      let nx = 0;
      let nz = 0;
      let push = 0;
      if (o.r !== undefined) {
        const cx = (o.x0 + o.x1) / 2;
        const cz = (o.z0 + o.z1) / 2;
        const d = Math.hypot(x - cx, z - cz);
        if (d >= R + o.r || d < 0.001) continue;
        nx = (x - cx) / d;
        nz = (z - cz) / d;
        push = R + o.r - d;
      } else {
        const qx = Math.max(o.x0, Math.min(o.x1, x));
        const qz = Math.max(o.z0, Math.min(o.z1, z));
        const d = Math.hypot(x - qx, z - qz);
        if (d >= R) continue;
        if (d > 0.001) {
          nx = (x - qx) / d;
          nz = (z - qz) / d;
          push = R - d;
        } else {
          const opts = [[x - o.x0, -1, 0], [o.x1 - x, 1, 0], [z - o.z0, 0, -1], [o.z1 - z, 0, 1]].sort((a, b) => a[0] - b[0]);
          [, nx, nz] = opts[0];
          push = opts[0][0] + R;
        }
      }
      if (!best || push > best.push) best = { nx, nz, push };
    }
    return best;
  }

  overlaps(x0: number, x1: number, z0: number, z1: number) {
    let res = false;
    this.cells({ x0, x1, z0, z1 }, (k) =>
      this.grid.get(k)?.forEach((o) => {
        if (o.x0 < x1 && o.x1 > x0 && o.z0 < z1 && o.z1 > z0) res = true;
      }),
    );
    return res;
  }
}
