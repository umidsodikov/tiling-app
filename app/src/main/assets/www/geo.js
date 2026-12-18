// Геометрия: комната по замерам, сетки плитки, подрезки. Все размеры в мм.
(function (root) {
  const rad = d => d * Math.PI / 180;
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
  const len = a => Math.hypot(a.x, a.y);
  const dist = (a, b) => len(sub(a, b));
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const rot = (p, t) => { const c = Math.cos(t), s = Math.sin(t); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; };

  function area(poly) { // знаковая площадь
    let s = 0;
    for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a.x * b.y - b.x * a.y; }
    return s / 2;
  }
  function centroid(poly) {
    let A = 0, cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], f = a.x * b.y - b.x * a.y;
      A += f; cx += (a.x + b.x) * f; cy += (a.y + b.y) * f;
    }
    if (Math.abs(A) < 1e-9) { const n = poly.length; return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n }; }
    return { x: cx / (3 * A), y: cy / (3 * A) };
  }
  function bbox(poly) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }

  // Упрощение линии пальца (Рамер — Дуглас — Пекер)
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const a = pts[0], b = pts[pts.length - 1], ab = sub(b, a), L = len(ab) || 1;
    let md = 0, mi = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = L > 1e-9 ? Math.abs(cross(ab, sub(pts[i], a))) / L : dist(pts[i], a);
      if (d > md) { md = d; mi = i; }
    }
    if (md <= eps) return [a, b];
    const l = rdp(pts.slice(0, mi + 1), eps), r = rdp(pts.slice(mi), eps);
    return l.slice(0, -1).concat(r);
  }

  // Набросок пальцем -> многоугольник из прямых
  function sketchToPolygon(pts) {
    if (pts.length < 5) return null;
    const bb = bbox(pts), diag = Math.hypot(bb.w, bb.h);
    if (diag < 30) return null;
    let p = rdp(pts, diag * 0.04);
    if (dist(p[0], p[p.length - 1]) < diag * 0.15) p = p.slice(0, -1);
    // убрать почти прямые углы 180° и слишком близкие точки
    let changed = true;
    while (changed && p.length > 3) {
      changed = false;
      for (let i = 0; i < p.length; i++) {
        const a = p[(i - 1 + p.length) % p.length], b = p[i], c = p[(i + 1) % p.length];
        const u = sub(b, a), v = sub(c, b);
        const ang = Math.abs(Math.atan2(cross(u, v), dot(u, v)));
        if (ang < rad(12) || len(u) < diag * 0.05) { p.splice(i, 1); changed = true; break; }
      }
    }
    if (p.length < 3) return null;
    return straighten(p);
  }

  // Выпрямить углы, близкие к 90°/180°, относительно первой стены
  function straighten(p) {
    const n = p.length, base = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
    const dirs = [], lens = [];
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      let t = Math.atan2(b.y - a.y, b.x - a.x) - base;
      const q = Math.round(t / (Math.PI / 2)) * (Math.PI / 2);
      if (Math.abs(t - q) < rad(12)) t = q;
      dirs.push(t + base); lens.push(dist(a, b));
    }
    const out = [{ x: p[0].x, y: p[0].y }];
    for (let i = 0; i < n - 1; i++) out.push(add(out[i], { x: Math.cos(dirs[i]) * lens[i], y: Math.sin(dirs[i]) * lens[i] }));
    // распределить невязку
    const end = add(out[n - 1], { x: Math.cos(dirs[n - 1]) * lens[n - 1], y: Math.sin(dirs[n - 1]) * lens[n - 1] });
    const err = sub(end, out[0]), tot = lens.reduce((s, l) => s + l, 0);
    let acc = 0;
    for (let i = 1; i < n; i++) { acc += lens[i - 1]; const f = acc / tot; out[i] = { x: out[i].x - err.x * f, y: out[i].y - err.y * f }; }
    return out;
  }

  /*
   Комната по замерам. sketch — форма-набросок (для углов и стороны обхода),
   sides[i] — длина стены i (от вершины i к i+1), мм,
   diags[k] — диагональ из A (вершина 0) к вершине k+2, мм или null.
   Возвращает {poly, warnings, closure}.
  */
  function buildRoom(sketch, sides, diags) {
    const n = sketch.length, warnings = [];
    // 1) начальная форма: углы из наброска, длины из замеров
    const turns = [];
    for (let i = 0; i < n; i++) {
      const a = sketch[i], b = sketch[(i + 1) % n];
      turns.push(Math.atan2(b.y - a.y, b.x - a.x));
    }
    const base = turns[0];
    let g = [{ x: 0, y: 0 }];
    for (let i = 0; i < n - 1; i++) { const t = turns[i] - base; g.push(add(g[i], { x: Math.cos(t) * sides[i], y: Math.sin(t) * sides[i] })); }
    const tl = turns[n - 1] - base;
    const end = add(g[n - 1], { x: Math.cos(tl) * sides[n - 1], y: Math.sin(tl) * sides[n - 1] });
    const closure = len(end);
    const tot = sides.reduce((s, l) => s + l, 0);
    let acc = 0;
    for (let i = 1; i < n; i++) { acc += sides[i - 1]; const f = acc / tot; g[i] = { x: g[i].x - end.x * f, y: g[i].y - end.y * f }; }

    // 2) точное построение веером треугольников из вершины A
    const D = k => { // расстояние A -> вершина k
      if (k === 1) return sides[0];
      if (k === n - 1) return sides[n - 1];
      const d = diags[k - 2];
      return d && d > 0 ? d : dist(g[0], g[k]);
    };
    const P = [{ x: 0, y: 0 }, { x: sides[0], y: 0 }];
    // повернуть начальную форму так, чтобы AB шла по оси X (для выбора стороны)
    const ga = Math.atan2(g[1].y, g[1].x);
    const G = g.map(p => rot(p, -ga));
    for (let i = 1; i < n - 1; i++) {
      const r0 = D(i + 1), r1 = sides[i], c1 = P[i];
      const d = len(c1);
      const sGuess = Math.sign(cross(G[i], G[i + 1])) || 1;
      let a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
      let h2 = r0 * r0 - a * a, bad = false;
      if (h2 < 0) { h2 = 0; bad = true; }
      const h = Math.sqrt(h2), u = { x: c1.x / d, y: c1.y / d }, perp = { x: -u.y, y: u.x };
      const base2 = { x: u.x * a, y: u.y * a };
      const q1 = add(base2, { x: perp.x * h, y: perp.y * h }), q2 = sub(base2, { x: perp.x * h, y: perp.y * h });
      const q = Math.sign(cross(c1, q1)) === sGuess ? q1 : q2;
      if (bad) warnings.push(`Замеры не сходятся у вершины ${String.fromCharCode(66 + i)}: проверьте стороны и диагональ`);
      P.push(q);
    }
    return { poly: P, warnings, closure };
  }

  // Сетки плитки. Возвращает {gen(bb) -> [{p, k}], period:{x,y}, kinds:[названия], convex}
  function tileShapes(tile) {
    const g = +tile.gap || 0, off = tile.offset == null ? 0.5 : +tile.offset;
    const rect = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
    if (tile.shape === 'hex') {
      const W = tile.w, R = W / Math.sqrt(3), px = W + g, py = px * Math.sqrt(3) / 2;
      const hex = c => Array.from({ length: 6 }, (_, k) => ({ x: c.x + R * Math.cos(rad(90 + 60 * k)), y: c.y + R * Math.sin(rad(90 + 60 * k)) }));
      return { convex: true, kinds: ['шестиугольник'], period: { x: px, y: 2 * py }, gen: bb => {
        const out = [];
        for (let j = Math.floor(bb.y0 / py) - 1; j <= Math.ceil(bb.y1 / py) + 1; j++)
          for (let i = Math.floor(bb.x0 / px) - 1; i <= Math.ceil(bb.x1 / px) + 1; i++)
            out.push({ p: hex({ x: i * px + (j & 1 ? px / 2 : 0), y: j * py }), k: 0 });
        return out;
      } };
    }
    if (tile.shape === 'tri') {
      const a = tile.w, A = a + g * Math.sqrt(3), H = A * Math.sqrt(3) / 2, f = a / A;
      return { convex: true, kinds: ['треугольник'], period: { x: A, y: 2 * H }, gen: bb => {
        const out = [];
        for (let j = Math.floor(bb.y0 / H) - 1; j <= Math.ceil(bb.y1 / H) + 1; j++)
          for (let k = Math.floor(bb.x0 / (A / 2)) - 2; k <= Math.ceil(bb.x1 / (A / 2)) + 1; k++) {
            const x0 = k * A / 2, y = j * H, up = ((k + j) % 2 + 2) % 2 === 0;
            const t = up ? [{ x: x0, y: y + H }, { x: x0 + A, y: y + H }, { x: x0 + A / 2, y }] : [{ x: x0, y }, { x: x0 + A / 2, y: y + H }, { x: x0 + A, y }];
            const c = centroid(t);
            out.push({ p: t.map(p => ({ x: c.x + (p.x - c.x) * f, y: c.y + (p.y - c.y) * f })), k: 0 });
          }
        return out;
      } };
    }
    if (tile.shape === 'herring') { // ёлочка 90°: решётка (W',W') и (L',-L')
      const L = Math.max(tile.w, tile.h), W = Math.min(tile.w, tile.h), Lp = L + g, Wp = W + g;
      return { convex: true, kinds: ['планка'], period: { x: Lp + Wp, y: Lp + Wp }, gen: bb => {
        const out = [], span = Math.max(bb.w, bb.h) + 4 * Lp;
        const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
        // координаты решётки вокруг центра
        const det = -2 * Lp * Wp;
        const ia = Math.round(((cx) * (-Lp) - (cy) * Lp) / det), ib = Math.round((Wp * cy - Wp * cx) / det);
        const na = Math.ceil(span / Wp) + 2, nb = Math.ceil(span / Lp) + 2;
        for (let i = ia - na; i <= ia + na; i++) for (let j = ib - nb; j <= ib + nb; j++) {
          const ox = i * Wp + j * Lp, oy = i * Wp - j * Lp;
          if (ox > bb.x1 + Lp || ox < bb.x0 - 2 * Lp || oy > bb.y1 + Lp || oy < bb.y0 - 2 * Lp) continue;
          out.push({ p: rect(ox, oy, L, W), k: 0 });
          out.push({ p: rect(ox + Lp, oy + Wp - Lp, W, L), k: 0 });
        }
        return out;
      } };
    }
    if (tile.shape === 'pyth') { // два размера: большая L и малая s (решётка (L',s') и (-s',L'))
      const L = Math.max(tile.w, tile.h), s = Math.min(tile.w, tile.h), Lp = L + g, sp = s + g;
      return { convex: true, kinds: ['большая', 'малая'], period: { x: Lp + sp, y: Lp + sp }, gen: bb => {
        const out = [], det = Lp * Lp + sp * sp;
        const cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
        const ia = Math.round((cx * Lp + cy * sp) / det), ib = Math.round((-cx * sp + cy * Lp) / det);
        const n = Math.ceil((Math.max(bb.w, bb.h) + 2 * Lp) / Math.sqrt(det)) + 2;
        for (let i = ia - n; i <= ia + n; i++) for (let j = ib - n; j <= ib + n; j++) {
          const ox = i * Lp - j * sp, oy = i * sp + j * Lp;
          if (ox > bb.x1 + Lp || ox < bb.x0 - 2 * Lp || oy > bb.y1 + Lp || oy < bb.y0 - 2 * Lp) continue;
          out.push({ p: rect(ox, oy, L, L), k: 0 });
          out.push({ p: rect(ox + Lp, oy, s, s), k: 1 });
        }
        return out;
      } };
    }
    if (tile.shape === 'custom' && tile.custom && tile.custom.length >= 3) {
      const cb = bbox(tile.custom), w = +tile.w, h = w * cb.h / (cb.w || 1);
      const shape = tile.custom.map(p => ({ x: (p.x - cb.x0) / cb.w * w, y: (p.y - cb.y0) / cb.h * h }));
      const px = w + g, py = h + g, sh = (tile.offset == null ? 0 : +tile.offset);
      return { convex: isConvex(shape), kinds: ['плитка'], period: { x: px, y: py * (sh ? 2 : 1) }, gen: bb => {
        const out = [];
        for (let j = Math.floor(bb.y0 / py) - 1; j <= Math.ceil(bb.y1 / py) + 1; j++) {
          const sx = ((((j * sh) % 1) + 1) % 1) * px;
          for (let i = Math.floor((bb.x0 - sx) / px) - 1; i <= Math.ceil((bb.x1 - sx) / px) + 1; i++)
            out.push({ p: shape.map(q => ({ x: q.x + i * px + sx, y: q.y + j * py })), k: 0 });
        }
        return out;
      } };
    }
    // квадрат, прямоугольник, кирпич (разбежка), по диагонали
    const w = +tile.w, h = tile.shape === 'square' || tile.shape === 'diag' ? +tile.w : +tile.h;
    const px = w + g, py = h + g, sh = tile.shape === 'brick' ? off : 0;
    return { convex: true, kinds: ['плитка'], period: { x: px, y: sh ? py * Math.max(1, Math.round(1 / sh)) : py }, gen: bb => {
      const out = [];
      for (let j = Math.floor(bb.y0 / py) - 1; j <= Math.ceil(bb.y1 / py) + 1; j++) {
        const sx = ((((j * sh) % 1) + 1) % 1) * px;
        for (let i = Math.floor((bb.x0 - sx) / px) - 1; i <= Math.ceil((bb.x1 - sx) / px) + 1; i++)
          out.push({ p: rect(i * px + sx, j * py, w, h), k: 0 });
      }
      return out;
    } };
  }
  function isConvex(p) {
    let sg = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length], z = cross(sub(b, a), sub(c, b));
      if (Math.abs(z) < 1e-9) continue;
      if (sg && Math.sign(z) !== sg) return false;
      sg = Math.sign(z);
    }
    return true;
  }

  // Отсечение многоугольника (комнаты) выпуклой плиткой — Сазерленд — Ходжман
  function clip(subject, clipPoly) {
    const s = Math.sign(area(clipPoly)) || 1;
    let out = subject;
    for (let i = 0; i < clipPoly.length && out.length; i++) {
      const a = clipPoly[i], b = clipPoly[(i + 1) % clipPoly.length], e = sub(b, a);
      const inside = p => s * cross(e, sub(p, a)) >= -1e-9;
      const inp = out; out = [];
      for (let k = 0; k < inp.length; k++) {
        const P = inp[k], Q = inp[(k + 1) % inp.length], pi = inside(P), qi = inside(Q);
        if (pi) out.push(P);
        if (pi !== qi) {
          const d = sub(Q, P), den = cross(e, d);
          if (Math.abs(den) > 1e-12) { const t = cross(e, sub(a, P)) / den; out.push({ x: P.x + d.x * t, y: P.y + d.y * t }); }
        }
      }
    }
    return out;
  }

  // Чистка отрезанного куска: убрать повторы и точки на прямой
  function cleanPoly(p, tol = 0.3) {
    let q = p.filter((v, i) => dist(v, p[(i + 1) % p.length]) > tol);
    let changed = true;
    while (changed && q.length > 3) {
      changed = false;
      for (let i = 0; i < q.length; i++) {
        const a = q[(i - 1 + q.length) % q.length], b = q[i], c = q[(i + 1) % q.length];
        const ac = dist(a, c);
        if (ac < tol || Math.abs(cross(sub(b, a), sub(c, a))) / ac < tol) { q.splice(i, 1); changed = true; break; }
      }
    }
    return q;
  }

  function minWidth(p) { // минимальная ширина куска (для выпуклых)
    let best = Infinity;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], L = dist(a, b);
      if (L < 1e-6) continue;
      let m = 0;
      for (const q of p) m = Math.max(m, Math.abs(cross(sub(b, a), sub(q, a))) / L);
      best = Math.min(best, m);
    }
    return best;
  }

  const PC = () => root.polygonClipping || (typeof require !== 'undefined' ? require('polygon-clipping') : null);
  const toRing = p => { const r = p.map(q => [q.x, q.y]); r.push(r[0]); return r; };
  const fromRing = r => r.slice(0, -1).map(([x, y]) => ({ x, y }));
  const bbHit = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);

  /*
   Раскладка: room — многоугольник комнаты (мм), tile — {shape,w,h,gap,...},
   grid — {ox,oy,rot(градусы)}, obstacles — [многоугольник] (мм), opts.fast — без точных кусков (для автоподбора).
   Сетка: мир = R(rot)·локальная + (ox,oy).
  */
  function layout(room, tile, grid, obstacles = [], opts = {}) {
    const t = rad(grid.rot), o = { x: grid.ox, y: grid.oy };
    const toLocal = p => rot(sub(p, o), -t), toWorld = p => add(rot(p, t), o);
    const roomL = room.map(toLocal), bb = bbox(roomL);
    const obsL = obstacles.map(ob => ob.map(toLocal)).filter(ob => ob.length >= 3), obsBB = obsL.map(bbox);
    const sh = tileShapes(tile), tiles = sh.gen(bb);
    let region = null;
    const getRegion = () => {
      if (region) return region;
      const pc = PC(); region = obsL.length ? pc.difference([toRing(roomL)], ...obsL.map(ob => [toRing(ob)])) : [[toRing(roomL)]];
      return region;
    };
    const full = [], cuts = [], counts = sh.kinds.map(() => ({ full: 0, cut: 0, area: 0 }));
    for (const { p: tl, k } of tiles) {
      const tb = bbox(tl);
      if (!bbHit(tb, bb)) continue;
      const ta = Math.abs(area(tl));
      counts[k].area = ta;
      const nearObs = obsBB.some(b => bbHit(b, tb));
      let pieces;
      if (sh.convex && (!nearObs || opts.fast)) {
        const c = clip(roomL, tl);
        if (c.length < 3) continue;
        const ca = Math.abs(area(c));
        if (ca < ta * 0.002 || ca < 4) continue;
        if (ca >= ta * 0.999) { full.push({ p: tl.map(toWorld), k }); counts[k].full++; continue; }
        if (opts.fast) { cuts.push({ area: ca, minW: minWidth(cleanPoly(c)), k }); counts[k].cut++; continue; }
      }
      if (!PC()) continue;
      let mp;
      try { mp = PC().intersection([toRing(tl)], getRegion()); } catch (e) { continue; }
      pieces = mp.map(poly => ({ outer: fromRing(poly[0]), holes: poly.slice(1).map(fromRing) }))
        .map(pc => ({ ...pc, area: Math.abs(area(pc.outer)) - pc.holes.reduce((s, h) => s + Math.abs(area(h)), 0) }))
        .filter(pc => pc.area >= Math.max(4, ta * 0.002));
      if (!pieces.length) continue;
      if (pieces.length === 1 && !pieces[0].holes.length && pieces[0].area >= ta * 0.999) { full.push({ p: tl.map(toWorld), k }); counts[k].full++; continue; }
      counts[k].cut++;
      pieces.forEach((pc, idx) => {
        const piece = cleanPoly(pc.outer);
        if (piece.length < 3) return;
        cuts.push({ local: piece, holesLocal: pc.holes.map(h => cleanPoly(h)).filter(h => h.length >= 3), tileLocal: tl, k,
          world: piece.map(toWorld), holesWorld: pc.holes.map(h => h.map(toWorld)), tileWorld: tl.map(toWorld),
          area: pc.area, frac: pc.area / ta, minW: minWidth(piece), part: pieces.length > 1 ? idx + 1 : 0 });
      });
    }
    const roomArea = Math.abs(Math.abs(area(room)) - obstacles.reduce((s, ob) => s + Math.abs(area(ob)), 0));
    if (opts.fast) return { cuts, full, counts, roomArea };
    cuts.forEach(c => c.c = centroid(c.world));
    cuts.sort((a, b) => (Math.round(a.c.y / 50) - Math.round(b.c.y / 50)) || (a.c.x - b.c.x));
    cuts.forEach((c, i) => {
      c.n = i + 1;
      const tc = centroid(c.tileLocal);
      c.tile = c.tileLocal.map(p => sub(p, tc));
      c.shape = c.local.map(p => sub(p, tc));
      c.holes = c.holesLocal.map(h => h.map(p => sub(p, tc)));
      c.edges = c.shape.map((p, k) => dist(p, c.shape[(k + 1) % c.shape.length]));
      // отверстия: размер и отступы от левого и верхнего края плитки
      const tb = bbox(c.tile);
      c.holeInfo = c.holes.map(h => { const hb = bbox(h); return { w: hb.w, h: hb.h, left: hb.x0 - tb.x0, top: hb.y0 - tb.y0 }; });
    });
    return { full, cuts, counts, kinds: sh.kinds, tileArea: counts[0].area, roomArea };
  }

  // Автоподбор. crit: 'small' — меньше мелких кусков, 'wide' — самая широкая подрезка, 'few' — меньше подрезок.
  // sym: true — только симметричные положения (по центру плитка или шов).
  function autoFit(room, tile, grid, obstacles = [], rots = null, crit = 'small', sym = false) {
    const sh = tileShapes(tile), P = sh.period, minDim = Math.min(+tile.w, tile.h ? +tile.h : +tile.w);
    const cap = minDim / 2, smallLim = Math.max(50, minDim * 0.25);
    const score = g => {
      const r = layout(room, tile, g, obstacles, { fast: true });
      const mw = r.cuts.length ? Math.min(...r.cuts.map(c => c.minW)) : cap;
      const small = r.cuts.filter(c => c.minW < smallLim).length;
      if (crit === 'few') return -r.cuts.length * 1000 + Math.min(mw, cap);
      if (crit === 'wide') return Math.min(mw, cap) * 1000 - r.cuts.length;
      return -small * 100000 + Math.min(mw, cap) * 10 - r.cuts.length;
    };
    let best = { s: -Infinity, g: grid };
    for (const rd of rots || [grid.rot]) {
      const t = rad(rd);
      if (sym) {
        for (const c of centerCands(room, tile, rd)) { const s = score(c); if (s > best.s) best = { s, g: c }; }
        continue;
      }
      const c = centroid(room), N = 12;
      const cand = (dx, dy) => { const v = rot({ x: dx, y: dy }, t); return { ox: c.x + v.x, oy: c.y + v.y, rot: rd }; };
      let loc = { s: -Infinity, dx: 0, dy: 0 };
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const dx = P.x * i / N, dy = P.y * j / N, s = score(cand(dx, dy)); if (s > loc.s) loc = { s, dx, dy }; }
      for (let step = 0; step < 2; step++) {
        const sx = P.x / N / (step ? 8 : 3), sy = P.y / N / (step ? 8 : 3), b = { ...loc };
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const dx = b.dx + i * sx, dy = b.dy + j * sy, s = score(cand(dx, dy)); if (s > loc.s) loc = { s, dx, dy }; }
      }
      if (loc.s > best.s) best = { s: loc.s, g: cand(loc.dx, loc.dy) };
    }
    return best.g;
  }
  // Положения сетки, при которых в центре помещения (по габаритам) стоит центр плитки или шов — по каждой оси отдельно
  function centerCands(room, tile, rd, only) {
    const t = rad(rd), bb = bbox(room.map(p => rot(p, -t))), cL = { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 };
    const g = +tile.gap || 0, w = +tile.w, h = ['rect', 'brick', 'herring', 'pyth'].includes(tile.shape) ? +tile.h : +tile.w;
    const ax = [['tile', w / 2], ['seam', w + g / 2]], ay = [['tile', h / 2], ['seam', h + g / 2]];
    const out = [];
    for (const [nx, dx] of ax) for (const [ny, dy] of ay) {
      if (only && (only.x && only.x !== nx || only.y && only.y !== ny)) continue;
      const o = rot({ x: cL.x - dx, y: cL.y - dy }, t);
      out.push({ ox: o.x, oy: o.y, rot: rd, cx: nx, cy: ny });
    }
    return out;
  }

  // Расход материалов
  function materials(res, tile, m) {
    const areaFloor = res.roomArea / 1e6, reserve = 1 + (+m.reserve || 0) / 100;
    const pieces = res.counts.map(c => Math.ceil((c.full + c.cut) * reserve));
    const perBox = +m.perBox || 0, boxes = perBox ? pieces.map(p => Math.ceil(p / perBox)) : pieces.map(() => 0);
    const glue = areaFloor * (+m.glueRate || 0), glueBags = m.glueBag ? Math.ceil(glue / m.glueBag) : 0;
    // затирка: (A+B)/(A·B) · толщина · шов · 1,6 кг/м²
    const A = +tile.w, B = tile.h && tile.shape !== 'square' && tile.shape !== 'diag' ? +tile.h : +tile.w;
    const gap = tile.parquet ? 0 : +tile.gap;
    const grout = gap ? (A + B) / (A * B) * (+m.thick || 0) * gap * 1.6 * areaFloor * reserve : 0;
    const groutPacks = m.groutPack && grout ? Math.ceil(grout / m.groutPack) : 0;
    const cost = boxes.reduce((s, b) => s + b, 0) * (+m.boxPrice || 0) + glueBags * (+m.gluePrice || 0) + groutPacks * (+m.groutPrice || 0);
    return { areaFloor, pieces, boxes, glue, glueBags, grout, groutPacks, cost };
  }

  /*
   Комната по замерам (решатель). sketch — форма-набросок, sides[i] — стена i→i+1 (мм),
   diags — [{i,j,d}] диагонали между любыми углами (мм), right[i] — прямой угол в вершине i.
   Возвращает {poly, warnings, closure (наибольшее расхождение, мм)}.
  */
  function solveRoom(sketch, sides, diags = [], right = []) {
    const n = sketch.length, warnings = [];
    // начальное приближение: углы из наброска, длины из замеров, невязка распределена
    const turns = sketch.map((a, i) => { const b = sketch[(i + 1) % n]; return Math.atan2(b.y - a.y, b.x - a.x); });
    const base = turns[0];
    let g = [{ x: 0, y: 0 }];
    for (let i = 0; i < n - 1; i++) { const t = turns[i] - base; g.push(add(g[i], { x: Math.cos(t) * sides[i], y: Math.sin(t) * sides[i] })); }
    const tl = turns[n - 1] - base, end = add(g[n - 1], { x: Math.cos(tl) * sides[n - 1], y: Math.sin(tl) * sides[n - 1] });
    const tot = sides.reduce((s, l) => s + l, 0); let acc = 0;
    for (let i = 1; i < n; i++) { acc += sides[i - 1]; const f = acc / tot; g[i] = { x: g[i].x - end.x * f, y: g[i].y - end.y * f }; }
    // переменные: x1, затем (x,y) для вершин 2..n-1; P0=(0,0), P1=(x1,0)
    const unpack = v => { const P = [{ x: 0, y: 0 }, { x: v[0], y: 0 }]; for (let i = 2; i < n; i++) P.push({ x: v[1 + (i - 2) * 2], y: v[2 + (i - 2) * 2] }); return P; };
    const a0 = Math.atan2(g[1].y, g[1].x), G = g.map(p => rot(p, -a0));
    let v = [G[1].x]; for (let i = 2; i < n; i++) v.push(G[i].x, G[i].y);
    const W = 1500; // вес прямого угла: 1° ≈ 26 мм
    const resid = v => {
      const P = unpack(v), r = [];
      for (let i = 0; i < n; i++) r.push(dist(P[i], P[(i + 1) % n]) - sides[i]);
      for (const d of diags) r.push(dist(P[d.i], P[d.j]) - d.d);
      for (let i = 0; i < n; i++) if (right[i]) {
        const a = sub(P[(i - 1 + n) % n], P[i]), b = sub(P[(i + 1) % n], P[i]);
        r.push(W * dot(a, b) / ((len(a) * len(b)) || 1));
      }
      return r;
    };
    const m = v.length;
    let lambda = 1e-3, r = resid(v), cost = r.reduce((s, x) => s + x * x, 0);
    for (let it = 0; it < 200 && cost > 1e-6; it++) {
      const J = r.map(() => new Array(m).fill(0));
      for (let k = 0; k < m; k++) { const h = 1e-3, v2 = v.slice(); v2[k] += h; const r2 = resid(v2); for (let q = 0; q < r.length; q++) J[q][k] = (r2[q] - r[q]) / h; }
      const A = Array.from({ length: m }, () => new Array(m).fill(0)), b = new Array(m).fill(0);
      for (let q = 0; q < r.length; q++) for (let k = 0; k < m; k++) { b[k] -= J[q][k] * r[q]; for (let l = 0; l < m; l++) A[k][l] += J[q][k] * J[q][l]; }
      let improved = false;
      for (let tries = 0; tries < 10; tries++) {
        const M = A.map((row, k) => row.map((x, l) => x + (k === l ? lambda * (A[k][k] + 1e-6) : 0)));
        const dx = gauss(M, b.slice()); if (!dx) { lambda *= 10; continue; }
        const v2 = v.map((x, k) => x + dx[k]), r2 = resid(v2), c2 = r2.reduce((s, x) => s + x * x, 0);
        if (c2 < cost && isFinite(c2)) { v = v2; r = r2; const done = cost - c2 < 1e-9 * cost; cost = c2; lambda = Math.max(1e-9, lambda / 5); improved = !done; break; }
        lambda *= 10;
      }
      if (!improved) break;
    }
    const P = unpack(v);
    let worst = 0; // суммарное расхождение длин (мм)
    for (let i = 0; i < n; i++) worst += Math.abs(dist(P[i], P[(i + 1) % n]) - sides[i]);
    for (const d of diags) worst += Math.abs(dist(P[d.i], P[d.j]) - d.d);
    const angErr = [];
    for (let i = 0; i < n; i++) if (right[i]) {
      const a = sub(P[(i - 1 + n) % n], P[i]), b = sub(P[(i + 1) % n], P[i]);
      const deg = Math.abs(Math.acos(Math.max(-1, Math.min(1, dot(a, b) / ((len(a) * len(b)) || 1)))) * 180 / Math.PI - 90);
      if (deg > 0.5) angErr.push(String.fromCharCode(65 + i));
    }
    if (worst > 15) warnings.push(`Замеры не сходятся примерно на ${Math.round(worst / 10)} см. Проверьте длины стен${angErr.length ? ` или снимите «прямой угол» у ${angErr.join(', ')}` : ''}.`);
    // ориентация как в наброске
    if (Math.sign(area(P)) !== Math.sign(area(sketch)) && Math.abs(area(P)) > 1) warnings.push('Форма вывернулась: проверьте замеры');
    // сколько ограничений не хватает
    const dof = 2 * n - 3, cons = n + diags.length + right.filter(Boolean).length;
    return { poly: P, warnings, closure: worst, under: Math.max(0, dof - cons) };
  }
  function gauss(A, b) {
    const n = b.length;
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
    }
    const x = new Array(n);
    for (let r = n - 1; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
    return x;
  }
  // Прямые ли углы в наброске (±12°)
  function sketchRight(sk) {
    const n = sk.length;
    return sk.map((p, i) => { const a = sub(sk[(i - 1 + n) % n], p), b = sub(sk[(i + 1) % n], p); const c = dot(a, b) / ((len(a) * len(b)) || 1); return Math.abs(c) < Math.sin(rad(12)); });
  }
  // Диагональ лежит внутри помещения?
  function diagInside(poly, i, j) {
    const n = poly.length, a = poly[i], b = poly[j];
    const segX = (p, q, r, s) => { const d1 = cross(sub(q, p), sub(r, p)), d2 = cross(sub(q, p), sub(s, p)), d3 = cross(sub(s, r), sub(p, r)), d4 = cross(sub(s, r), sub(q, r)); return d1 * d2 < 0 && d3 * d4 < 0; };
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; if (k === i || k === j || k2 === i || k2 === j) continue; if (segX(a, b, poly[k], poly[k2])) return false; }
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let c = false; for (let k = 0, l = n - 1; k < n; l = k++) { const p = poly[k], q = poly[l]; if ((p.y > m.y) !== (q.y > m.y) && m.x < (q.x - p.x) * (m.y - p.y) / (q.y - p.y) + p.x) c = !c; }
    return c;
  }

  // Где лежит начало сетки относительно угла A и стены AB
  function originInfo(room, grid) {
    const A = room[0], B = room[1], u = sub(B, A), L = len(u) || 1, e = { x: u.x / L, y: u.y / L };
    const d = sub({ x: grid.ox, y: grid.oy }, A);
    return { along: dot(d, e), off: cross(e, d) };
  }

  const Geo = { solveRoom, sketchRight, diagInside, centerCands, autoFit, materials, isConvex, rdp, sketchToPolygon, straighten, buildRoom, tileShapes, clip, cleanPoly, layout, area, centroid, bbox, rot, dist, minWidth, originInfo };
  if (typeof module !== 'undefined' && module.exports) module.exports = Geo;
  root.Geo = Geo;
})(typeof globalThis !== 'undefined' ? globalThis : this);
