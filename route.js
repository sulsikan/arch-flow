// 노드를 피해 가는 화살표 경로. 화면과 무관한 계산만 둡니다.
window.ROUTE = (() => {
  const DIR = { r: [1, 0], l: [-1, 0], b: [0, 1], t: [0, -1] }, MOVES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const STUB = 16, BEND = 45;

  // 기본 모양인 곡선의 네 점
  function bezier({ p, s, q, t }) {
    const d = Math.max(36, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.4), u = DIR[s], v = DIR[t];
    return [p, [p[0] + u[0] * d, p[1] + u[1] * d], [q[0] + v[0] * d, q[1] + v[1] * d], q];
  }

  const inside = (b, x, y, m) => x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m;

  function curveClear(c, boxes) {
    const n = Math.max(16, Math.ceil(Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]) / 8));
    for (let i = 1; i < n; i++) {
      const k = i / n, j = 1 - k, w = [j * j * j, 3 * j * j * k, 3 * j * k * k, k * k * k];
      const x = w.reduce((a, v, z) => a + v * c[z][0], 0), y = w.reduce((a, v, z) => a + v * c[z][1], 0);
      if (boxes.some(b => inside(b, x, y, 4))) return false;
    }
    return true;
  }

  // 노드 가장자리를 따라 만든 격자에서 짧고 덜 꺾이는 길을 찾습니다.
  function search({ p, s, q, t }, boxes, used, margin) {
    const a = [p[0] + DIR[s][0] * STUB, p[1] + DIR[s][1] * STUB], z = [q[0] + DIR[t][0] * STUB, q[1] + DIR[t][1] * STUB];
    const lanes = boxes.length > 60 ? [STUB] : [STUB, STUB + 12];
    const line = (k, size) => [...new Set([a[k], z[k], (a[k] + z[k]) / 2, ...boxes.flatMap(b => {
      const lo = k ? b.y : b.x, hi = lo + b[size];
      return lanes.flatMap(o => [lo - o, hi + o]);
    })])].sort((i, j) => i - j);
    const xs = line(0, 'w'), ys = line(1, 'h'), nx = xs.length, ny = ys.length, N = nx * ny;
    const shut = [new Uint8Array(N), new Uint8Array(N)], busy = [new Uint8Array(N), new Uint8Array(N)]; // [가로, 세로] 칸
    for (const b of boxes) {
      const x0 = b.x - margin, x1 = b.x + b.w + margin, y0 = b.y - margin, y1 = b.y + b.h + margin;
      for (let j = 0; j < ny && ys[j] < y1; j++) for (let i = 0; i < nx && xs[i] < x1; i++) {
        if (ys[j] > y0 && i + 1 < nx && xs[i + 1] > x0) shut[0][j * nx + i] = 1;
        if (xs[i] > x0 && j + 1 < ny && ys[j + 1] > y0) shut[1][j * nx + i] = 1;
      }
    }
    for (const [flat, at, lo, hi] of used) {
      if (flat) { for (let j = 0; j < ny; j++) if (Math.abs(ys[j] - at) < 7) for (let i = 0; i + 1 < nx; i++) if (xs[i + 1] > lo && xs[i] < hi) busy[0][j * nx + i] = 1; }
      else for (let i = 0; i < nx; i++) if (Math.abs(xs[i] - at) < 7) for (let j = 0; j + 1 < ny; j++) if (ys[j + 1] > lo && ys[j] < hi) busy[1][j * nx + i] = 1;
    }
    const cell = c => ys.indexOf(c[1]) * nx + xs.indexOf(c[0]), way = d => MOVES.findIndex(m => m[0] === d[0] && m[1] === d[1]);
    const from = cell(a), to = cell(z), last = way(DIR[t].map(v => -v || 0));
    const cost = new Float64Array(N * 4).fill(Infinity), back = new Int32Array(N * 4).fill(-1), heap = [];
    const push = (f, k) => {
      let i = heap.push([f, k]) - 1;
      while (i) { const u = (i - 1) >> 1; if (heap[u][0] <= heap[i][0]) break; [heap[u], heap[i]] = [heap[i], heap[u]]; i = u; }
    };
    const pop = () => {
      const top = heap[0], end = heap.pop();
      if (heap.length) {
        heap[0] = end;
        for (let i = 0; ;) {
          let m = i; const l = 2 * i + 1;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top;
    };
    const first = from * 4 + way(DIR[s]);
    cost[first] = 0; push(0, first);
    while (heap.length) {
      const [f, k] = pop(), c = k >> 2, d = k & 3, x = c % nx, y = (c - x) / nx;
      const rest = Math.abs(xs[x] - z[0]) + Math.abs(ys[y] - z[1]);
      if (f - rest > cost[k] + 1e-6) continue;
      if (c === to && d === last) {
        const pts = [];
        for (let i = k; i >= 0; i = back[i]) { const m = i >> 2, h = m % nx; pts.unshift([xs[h], ys[(m - h) / nx]]); }
        return [p, ...pts, q].filter((v, i, l) => !i || v[0] !== l[i - 1][0] || v[1] !== l[i - 1][1]);
      }
      if (c === to && d !== (last + 2) % 4 && cost[k] + BEND < cost[c * 4 + last]) { cost[c * 4 + last] = cost[k] + BEND; back[c * 4 + last] = back[k]; push(cost[k] + BEND, c * 4 + last); }
      for (let m = 0; m < 4; m++) {
        if (m === (d + 2) % 4) continue;
        const X = x + MOVES[m][0], Y = y + MOVES[m][1];
        if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
        const axis = m & 1, seg = Math.min(y, Y) * nx + Math.min(x, X);
        if (shut[axis][seg]) continue;
        const len = Math.abs(xs[X] - xs[x]) + Math.abs(ys[Y] - ys[y]), g = cost[k] + len * (busy[axis][seg] ? 2.5 : 1) + (m === d ? 0 : BEND), n = (Y * nx + X) * 4 + m;
        if (g < cost[n] - 1e-9) { cost[n] = g; back[n] = k; push(g + Math.abs(xs[X] - z[0]) + Math.abs(ys[Y] - z[1]), n); }
      }
    }
    return null;
  }

  const straight = pts => pts.filter((v, i, l) => !i || i === l.length - 1 || (v[0] - l[i - 1][0]) * (l[i + 1][1] - v[1]) !== (v[1] - l[i - 1][1]) * (l[i + 1][0] - v[0]));

  function rounded(pts) {
    let d = `M${pts[0]}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(14, la / 2, lc / 2);
      const on = (e, l) => [b[0] + (e[0] - b[0]) * r / l, b[1] + (e[1] - b[1]) * r / l];
      d += `L${on(a, la)}Q${b} ${on(c, lc)}`;
    }
    return d + `L${pts.at(-1)}`;
  }

  // lines: {id: {p,s,q,t,own}} (own: 양 끝 노드 id), nodes: [{id,x,y,w,h}]. 결과: {id: {d, pts?}}
  function all(lines, nodes) {
    const out = {}, used = [], blocked = [];
    for (const [id, l] of Object.entries(lines)) {
      const c = bezier(l), others = nodes.filter(n => !l.own.includes(n.id));
      if (curveClear(c, others)) out[id] = { d: `M${c[0]}C${c[1]} ${c[2]} ${c[3]}` }; else blocked.push([id, l, c]);
    }
    for (const [id, l, c] of blocked) {
      let pts = null;
      for (const reach of [260, 900]) { // 가까운 노드만으로 먼저 찾고, 없으면 넓힙니다
        const x0 = Math.min(l.p[0], l.q[0]) - reach, x1 = Math.max(l.p[0], l.q[0]) + reach, y0 = Math.min(l.p[1], l.q[1]) - reach, y1 = Math.max(l.p[1], l.q[1]) + reach;
        const near = nodes.filter(n => n.x < x1 && n.x + n.w > x0 && n.y < y1 && n.y + n.h > y0);
        for (const margin of [9, 3]) if ((pts = search(l, near, used, margin))) break;
        if (pts && !nodes.some(n => !near.includes(n) && crosses(pts, n))) break;
      }
      if (!pts) { out[id] = { d: `M${c[0]}C${c[1]} ${c[2]} ${c[3]}` }; continue; }
      pts = straight(pts);
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]], flat = a[1] === b[1];
        used.push([flat, flat ? a[1] : a[0], Math.min(a[+!flat], b[+!flat]), Math.max(a[+!flat], b[+!flat])]);
      }
      out[id] = { d: rounded(pts), pts };
    }
    return out;
  }
  const crosses = (pts, n) => pts.some((b, i) => i && Math.min(b[0], pts[i - 1][0]) < n.x + n.w && Math.max(b[0], pts[i - 1][0]) > n.x && Math.min(b[1], pts[i - 1][1]) < n.y + n.h && Math.max(b[1], pts[i - 1][1]) > n.y);

  return { all, crosses };
})();
