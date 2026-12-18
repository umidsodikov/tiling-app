{
const $ = id => document.getElementById(id);
const cv = $('cv'), mainCtx = cv.getContext('2d'), stage = $('stage'), panel = $('panel'), hint = $('hint');
let ctx = mainCtx;
const sideMQ = matchMedia('(min-width:900px),(orientation:landscape) and (min-width:560px)');
sideMQ.addEventListener?.('change', () => setTimeout(() => draw(), 50));
const STEPS = ['Форма помещения', 'Замеры', 'Плитка', 'Раскладка', 'Подрезки'];
const SHAPES = [
  ['square', 'Квадрат', 'M4 4h26v18H4z'],
  ['rect', 'Прямоуг.', 'M2 7h30v12H2z'],
  ['brick', 'Разбежка', 'M1 2h15v10H1zM18 2h15v10H18zM-6 14h15v10H-6zM11 14h15v10H11zM28 14h15v10H28z'],
  ['diag', 'По диагонали', 'M17 1l12 12-12 12L5 13z'],
  ['herring', 'Ёлочка', 'M3 9h14v5H3zM17 2h5v14h-5zM10 16h14v5H10zM24 9h5v14h-5z'],
  ['pyth', 'Два размера', 'M2 2h17v17H2zM20 2h9v9h-9zM20 12h9v12h-9z'],
  ['hex', 'Шестиугольник', 'M17 1l11 6v12l-11 6-11-6V7z'],
  ['tri', 'Треугольник', 'M17 2l14 22H3z'],
  ['custom', 'Своя форма', 'M17 24C5 15 2 10 6 5c4-4 9-1 11 3 2-4 7-7 11-3 4 5 1 10-11 19z'],
];
const OBS = { floor: [['door', 'Дверь'], ['rect', 'Колонна / короб'], ['rect', 'Ванна / поддон'], ['circle', 'Труба']], wall: [['rect', 'Окно'], ['rect', 'Дверь'], ['rect', 'Розетка'], ['circle', 'Труба']] };
const dark = () => false; // светлая тема всегда: читается на солнце
const PAL = { '--bg': ['#ffffff', '#0a0d18'], '--ink': ['#0b0d14', '#e8ebf5'], '--mut': ['#5a6275', '#98a0b5'] };
let forceLight = false;
const css = n => PAL[n][dark() && !forceLight ? 1 : 0];
const fmt = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const num = s => { const v = parseFloat(String(s).replace(',', '.')); return isFinite(v) && v > 0 ? v : null; };
const num0 = s => { const v = parseFloat(String(s).replace(',', '.')); return isFinite(v) && v >= 0 ? v : null; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const letter = i => String.fromCharCode(65 + i);
const PRESETS = {
  heart: Array.from({ length: 48 }, (_, i) => { const t = i / 48 * 2 * Math.PI; return { x: 16 * Math.sin(t) ** 3, y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) }; }),
  rhomb: [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 2 }],
  oct: Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i + 0.5) * Math.PI / 4), y: Math.sin((i + 0.5) * Math.PI / 4) })),
};

let S;
const fresh = () => ({ step: -1, mode: 'floor', done: {}, doneSig: '', cview: 'one', crit: 'small', sym: false, right: null, sketch: null, sides: [], diags: {}, obs: [], tile: { shape: 'square', w: 600, h: 300, gap: 2, parquet: false, offset: 0.5, custom: null }, grid: null, name: '', sel: null, id: null,
  mat: { reserve: 10, perBox: 4, boxPrice: '', glueRate: 5, glueBag: 25, gluePrice: '', thick: 9, groutPack: 2, groutPrice: '' } });
let stroke = null, tStroke = null, room = null, floor = null, roomInfo = null, res = null, view = null, drag = null;
let db = null, uid = null, cloud = null, cloudState = 'wait', dl = null;

function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 2600); }
function store() { try { localStorage.setItem('tile.current', JSON.stringify(S)); } catch (e) {} }
function projects() { try { return JSON.parse(localStorage.getItem('tile.projects') || '[]'); } catch (e) { return []; } }
function setProjects(p) { try { localStorage.setItem('tile.projects', JSON.stringify(p)); return true; } catch (e) { return false; } }

// ---------- геометрия помещения ----------
function rebuildRoom() {
  room = null; roomInfo = null;
  if (S.mode === 'wall') {
    const W = num(S.sides[0]), H = num(S.sides[1]);
    if (!W || !H) return;
    room = [{ x: 0, y: 0 }, { x: W * 10, y: 0 }, { x: W * 10, y: H * 10 }, { x: 0, y: H * 10 }];
    roomInfo = { poly: room, warnings: [], closure: 0 };
    return;
  }
  if (!S.sketch) return;
  const n = S.sketch.length;
  const sides = S.sketch.map((_, i) => num(S.sides[i]));
  if (sides.some(v => !v)) return;
  const diags = Object.entries(S.diags || {}).map(([k, v]) => { const [i, j] = k.split('-').map(Number), d = num(v); return d && i < n && j < n ? { i, j, d: d * 10 } : null; }).filter(Boolean);
  roomInfo = Geo.solveRoom(S.sketch, sides.map(v => v * 10), diags, rightArr());
  room = roomInfo.poly;
  if (Geo.area(room) === 0) room = null;
}
function doorPolys() {
  if (!room || S.mode !== 'floor') return [];
  const n = room.length, sg = Math.sign(Geo.area(room)) || 1;
  return S.obs.map(o => {
    if (o.type !== 'door') return null;
    const i = +o.wall || 0, w = num(o.w), d = num(o.h), x = num0(o.x);
    if (i >= n || !w || !d || x == null) return null;
    const a = room[i], b = room[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    const nr = { x: u.y * sg, y: -u.x * sg }, t0 = Math.max(0, x * 10), t1 = Math.min(L, x * 10 + w * 10);
    if (t1 - t0 < 1) return null;
    const P = (t, k) => ({ x: a.x + u.x * t + nr.x * k, y: a.y + u.y * t + nr.y * k });
    return [P(t0, -1), P(t1, -1), P(t1, d * 10), P(t0, d * 10)];
  }).filter(Boolean);
}
function rebuildFloor() {
  floor = room;
  const ds = doorPolys(); if (!room || !ds.length || !window.polygonClipping) return;
  try {
    const u = polygonClipping.union([room.map(p => [p.x, p.y])], ...ds.map(d => [d.map(p => [p.x, p.y])]));
    const best = u.map(pg => pg[0]).sort((A, B) => Math.abs(Geo.area(B.map(([x, y]) => ({ x, y })))) - Math.abs(Geo.area(A.map(([x, y]) => ({ x, y })))))[0];
    if (best) { let pts = best.slice(0, -1).map(([x, y]) => ({ x, y })); if (Math.sign(Geo.area(pts)) !== Math.sign(Geo.area(room))) pts.reverse(); floor = pts; }
  } catch (e) { console.error(e); }
}
function obsPolys() {
  if (!room) return [];
  const dir = Math.sign(Geo.centroid(room).y) || 1, H = S.mode === 'wall' ? room[2].y : 0;
  return S.obs.map(o => {
    if (o.type === 'door') return null;
    const w = num(o.w), h = o.type === 'circle' ? w : num(o.h), x = num0(o.x), y = num0(o.y);
    if (!w || !h || x == null || y == null) return null;
    const X = x * 10, W = w * 10, Hh = h * 10;
    const Y0 = S.mode === 'wall' ? H - y * 10 - Hh : dir > 0 ? y * 10 : -y * 10 - Hh;
    if (o.type === 'circle') return Array.from({ length: 28 }, (_, i) => ({ x: X + W / 2 + Math.cos(i / 28 * 2 * Math.PI) * W / 2, y: Y0 + W / 2 + Math.sin(i / 28 * 2 * Math.PI) * W / 2 }));
    return [{ x: X, y: Y0 }, { x: X + W, y: Y0 }, { x: X + W, y: Y0 + Hh }, { x: X, y: Y0 + Hh }];
  }).filter(Boolean);
}
function computeLayout() {
  res = null;
  rebuildFloor();
  if (!room || !tileValid()) return;
  if (!S.grid) resetGrid('corner');
  try { res = Geo.layout(floor, effTile(), S.grid, obsPolys()); } catch (e) { console.error(e); }
}
function effTile() { const t = S.tile; return { shape: t.shape, w: +num(t.w), h: +num(t.h), gap: t.parquet ? 0 : (num0(t.gap) || 0), offset: +t.offset, custom: t.custom, parquet: t.parquet }; }
function tileValid() {
  const t = S.tile, two = ['rect', 'brick', 'herring', 'pyth'].includes(t.shape);
  return !!num(t.w) && (!two || !!num(t.h)) && (t.parquet || num0(t.gap) != null) && (t.shape !== 'custom' || (t.custom && t.custom.length >= 3));
}
function resetGrid(mode) {
  const rotDeg = S.tile.shape === 'diag' ? 45 : 0;
  if (!room) { S.grid = { ox: 0, oy: 0, rot: rotDeg }; return; }
  if (mode === 'center') {
    const c = Geo.centroid(room), t = effTile();
    let half = { x: t.w / 2, y: (t.shape === 'rect' || t.shape === 'brick' ? t.h : t.w) / 2 };
    if (['hex', 'tri', 'herring', 'pyth', 'custom'].includes(t.shape)) half = { x: 0, y: 0 };
    const r = Geo.rot(half, rotDeg * Math.PI / 180);
    S.grid = { ox: c.x - r.x, oy: c.y - r.y, rot: rotDeg };
  } else if (S.mode === 'wall') S.grid = { ox: room[3].x, oy: room[3].y - (['rect', 'brick'].includes(S.tile.shape) ? effTile().h : effTile().w), rot: rotDeg };
  else S.grid = { ox: room[0].x, oy: room[0].y, rot: rotDeg };
}
function rotateGrid(newDeg) {
  const g = S.grid, c = Geo.centroid(room), d = (newDeg - g.rot) * Math.PI / 180;
  const v = Geo.rot({ x: g.ox - c.x, y: g.oy - c.y }, d);
  S.grid = { ox: c.x + v.x, oy: c.y + v.y, rot: Math.round(newDeg * 10) / 10 };
}

// ---------- холст ----------
function size() {
  const r = stage.getBoundingClientRect(), d = devicePixelRatio || 1;
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  return r;
}
function fit(poly, W, H, pad = 44) {
  const b = Geo.bbox(poly), s = Math.min((W - 2 * pad) / (b.w || 1), (H - 2 * pad - 20) / (b.h || 1));
  return { s, tx: (W - b.w * s) / 2 - b.x0 * s, ty: (H - b.h * s) / 2 - b.y0 * s + 12 };
}
const sc = p => ({ x: p.x * view.s + view.tx, y: p.y * view.s + view.ty });
const unsc = p => ({ x: (p.x - view.tx) / view.s, y: (p.y - view.ty) / view.s });
function path(poly, keep) { if (!keep) ctx.beginPath(); poly.forEach((p, i) => { const q = sc(p); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.closePath(); }
function hatch(poly) {
  ctx.save(); path(poly); ctx.fillStyle = dark() && !forceLight ? '#2a3045' : '#dfe3ea'; ctx.fill(); ctx.clip();
  const b = Geo.bbox(poly.map(sc)); ctx.strokeStyle = 'rgba(90,98,117,.6)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = b.x0 - b.h; x < b.x1; x += 7) { ctx.moveTo(x, b.y1); ctx.lineTo(x + b.h, b.y0); }
  ctx.stroke(); ctx.restore(); path(poly); ctx.strokeStyle = css('--mut'); ctx.lineWidth = 1.5; ctx.stroke();
}

function draw() {
  if (S.step < 0) return;
  ctx = mainCtx;
  const r = size(), W = r.width, H0 = r.height;
  const H = !sideMQ.matches ? Math.max(160, H0 - $('sheet').offsetHeight + 10) : H0;
  ctx.clearRect(0, 0, W, H0);
  const ink = css('--ink'), cob = '#1240e0', mut = css('--mut');
  ctx.lineJoin = 'round';
  if (S.step === 0) {
    if (S.mode === 'wall') { hint.textContent = 'Стена — прямоугольник'; view = fit(S.sketch, W, H); drawRoomOutline(S.sketch, null, cob, ink); return; }
    hint.textContent = S.sketch ? 'Тяните точки и стены, «+» добавляет точку' : 'Нарисуйте пальцем контур комнаты';
    if (stroke) {
      ctx.strokeStyle = cob; ctx.lineWidth = 4; ctx.beginPath();
      stroke.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    } else if (S.sketch) {
      if (!edDrag) view = fit(S.sketch, W, H, 56);
      drawRoomOutline(S.sketch, null, cob, ink);
      const sk = S.sketch, n = sk.length;
      sk.forEach((p, i) => { // «+» в середине стены
        const a = sc(p), b = sc(sk[(i + 1) % n]), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, off = { x: -dy / L * 30, y: dx / L * 30 };
        const c = sc(Geo.centroid(sk)), out = ((m.x + off.x - c.x) ** 2 + (m.y + off.y - c.y) ** 2) > ((m.x - off.x - c.x) ** 2 + (m.y - off.y - c.y) ** 2) ? 1 : -1;
        const q = { x: m.x + off.x * out, y: m.y + off.y * out };
        ctx.fillStyle = '#fff'; ctx.strokeStyle = cob; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q.x, q.y, 13, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = cob; ctx.font = '700 18px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', q.x, q.y + 1);
      });
      sk.forEach((p, i) => { const q = sc(p); ctx.beginPath(); ctx.arc(q.x, q.y, 12, 0, 7); ctx.fillStyle = edSel === i ? '#f05a1a' : '#fff'; ctx.fill(); ctx.strokeStyle = edSel === i ? '#f05a1a' : cob; ctx.lineWidth = 3; ctx.stroke(); });
    }
    return;
  }
  if (S.step === 1) {
    const poly = room || S.sketch; if (!poly) return;
    hint.textContent = room ? 'Нажмите на размер, чтобы изменить его' : 'Нажмите на «? см», чтобы ввести длину';
    view = fit(poly, W, H);
    const n = poly.length;
    if (S.mode === 'floor') {
      ctx.setLineDash([6, 5]); ctx.lineWidth = 1.5;
      for (const [i, j] of diagPairs()) { const a = sc(poly[i]), b = sc(poly[j]), v = num((S.diags || {})[i + '-' + j]); ctx.strokeStyle = v ? cob : mut; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); if (v) { ctx.setLineDash([]); label(fmt(v) + ' см', (a.x + b.x) / 2, (a.y + b.y) / 2, cob, true); ctx.setLineDash([6, 5]); } }
      ctx.setLineDash([]);
      const ra = rightArr();
      poly.forEach((p, i) => { if (!ra[i]) return; const q = sc(p), a = sc(poly[(i - 1 + n) % n]), b = sc(poly[(i + 1) % n]); const u = { x: a.x - q.x, y: a.y - q.y }, w = { x: b.x - q.x, y: b.y - q.y }, lu = Math.hypot(u.x, u.y) || 1, lw = Math.hypot(w.x, w.y) || 1, s = 14;
        ctx.strokeStyle = '#0c8a4c'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(q.x + u.x / lu * s, q.y + u.y / lu * s); ctx.lineTo(q.x + u.x / lu * s + w.x / lw * s, q.y + u.y / lu * s + w.y / lw * s); ctx.lineTo(q.x + w.x / lw * s, q.y + w.y / lw * s); ctx.stroke(); });
    }
    drawRoomOutline(poly, S.mode === 'wall' ? [S.sides[0], S.sides[1], S.sides[0], S.sides[1]] : S.sides, cob, ink, true);
    obsPolys().forEach(hatch);
    doorPolys().forEach(d => { path(d); ctx.fillStyle = 'rgba(12,138,76,.18)'; ctx.fill(); ctx.strokeStyle = '#0c8a4c'; ctx.lineWidth = 2; ctx.stroke(); const c = sc(Geo.centroid(d)), rc = sc(Geo.centroid(poly)), L = Math.hypot(c.x - rc.x, c.y - rc.y) || 1; label('дверь', c.x + (c.x - rc.x) / L * 20, c.y + (c.y - rc.y) / L * 20, '#0c8a4c', true); });
    return;
  }
  if (S.step === 2) {
    hint.textContent = 'Так будет выглядеть плитка';
    if (!tileValid()) return;
    const t = effTile(), span = Math.max(t.w, t.h || 0) * 3.2;
    const box = [{ x: 0, y: 0 }, { x: span, y: 0 }, { x: span, y: span * H0 / W }, { x: 0, y: span * H0 / W }];
    view = fit(box, W, H0, 10);
    const tiles = Geo.tileShapes(t).gen(Geo.bbox(box));
    ctx.fillStyle = '#9aa3b8'; ctx.fillRect(0, 0, W, H0);
    tiles.forEach(tl => { path(tl.p); ctx.fillStyle = tl.k ? '#c9d4ff' : '#fff'; ctx.fill(); ctx.strokeStyle = cob; ctx.lineWidth = 1; ctx.stroke(); });
    return;
  }
  if (!room || !res) { hint.textContent = 'Сначала заполните замеры и плитку'; return; }
  hint.textContent = S.step === 3 ? 'Тяните сетку пальцем, крутите двумя' : 'Нажмите на номер подрезки';
  const base = fit(floor || room, W, H);
  view = { s: base.s * zv.k, tx: base.tx * zv.k + zv.x, ty: base.ty * zv.k + zv.y };
  drawScene(S.step === 4);
}
function drawScene(numbers) {
  const ink = css('--ink'), cob = '#1240e0', acc = '#f05a1a';
  const fl = floor || room;
  path(fl); ctx.fillStyle = css('--bg'); ctx.fill();
  ctx.save(); path(fl); ctx.clip();
  ctx.fillStyle = 'rgba(120,130,150,.45)'; ctx.fillRect(-1e5, -1e5, 2e5, 2e5);
  res.full.forEach(tl => { path(tl.p); ctx.fillStyle = tl.k ? 'rgba(18,64,224,.30)' : 'rgba(18,64,224,.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(18,64,224,.5)'; ctx.lineWidth = 1; ctx.stroke(); });
  res.cuts.forEach(c => {
    ctx.beginPath(); path(c.world, true); c.holesWorld.forEach(h => path(h, true));
    ctx.fillStyle = numbers && S.sel === c.n ? 'rgba(240,90,26,.65)' : numbers && S.done[c.n] ? 'rgba(12,138,76,.35)' : 'rgba(240,90,26,.25)'; ctx.fill('evenodd'); ctx.strokeStyle = acc; ctx.lineWidth = 1; ctx.stroke();
  });
  ctx.restore();
  obsPolys().forEach(hatch);
  ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(240,90,26,.45)'; ctx.lineWidth = 1;
  res.cuts.forEach(c => { path(c.tileWorld); ctx.stroke(); }); ctx.setLineDash([]);
  path(room); ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke();
  doorPolys().forEach(d => { ctx.fillStyle = 'rgba(240,248,255,.0)'; path(d); ctx.setLineDash([5, 4]); ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); });
  room.forEach((p, i) => { const q = sc(p); label(letter(i), q.x, q.y, ink, true); });
  const o = sc({ x: S.grid.ox, y: S.grid.oy });
  ctx.strokeStyle = cob; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, 7, 0, 7); ctx.moveTo(o.x - 12, o.y); ctx.lineTo(o.x + 12, o.y); ctx.moveTo(o.x, o.y - 12); ctx.lineTo(o.x, o.y + 12); ctx.stroke();
  if (numbers) {
    const fs = Math.max(10, Math.min(16, view.s * Math.sqrt(res.tileArea) * 0.35));
    res.cuts.forEach(c => {
      const q = sc(c.c);
      ctx.font = `600 ${fs}px Inter,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(c.n).width + 6;
      ctx.fillStyle = S.sel === c.n ? acc : S.done[c.n] ? '#0c8a4c' : 'rgba(255,255,255,.92)'; ctx.fillRect(q.x - w / 2, q.y - fs / 2 - 2, w, fs + 4);
      ctx.fillStyle = S.sel === c.n || S.done[c.n] ? '#fff' : '#111'; ctx.fillText(c.n, q.x, q.y);
    });
  }
}
function label(t, x, y, color, bold) {
  ctx.font = `${bold ? 600 : 500} 13px Inter,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(t).width + 8;
  ctx.fillStyle = css('--bg'); ctx.fillRect(x - w / 2, y - 10, w, 20);
  ctx.fillStyle = color; ctx.fillText(t, x, y);
}
let chipHits = [];
function drawRoomOutline(poly, sides, cob, ink, big) {
  chipHits = [];
  path(poly); ctx.fillStyle = 'rgba(18,64,224,.08)'; ctx.fill(); ctx.strokeStyle = cob; ctx.lineWidth = 4; ctx.stroke();
  const c = sc(Geo.centroid(poly));
  poly.forEach((p, i) => {
    const a = sc(p), b = sc(poly[(i + 1) % poly.length]), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const d = Math.hypot(a.x - c.x, a.y - c.y) || 1;
    label(letter(i), a.x + (a.x - c.x) / d * 18, a.y + (a.y - c.y) / d * 18, ink, true);
    if (!sides) { label(letter(i) + letter((i + 1) % poly.length), m.x, m.y, cob, false); return; }
    const v = num(sides[i]);
    if (S.mode === 'wall' && i > 1) return;
    const cw = chip(v ? fmt(v) + ' см' : '? см', m.x, m.y, v ? cob : '#f05a1a'); chipHits.push({ x: m.x, y: m.y, w: cw, kind: 'side', i });
  });
}
function chip(t, x, y, color) {
  ctx.font = '700 16px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(t).width + 22, h = 34;
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, 17) : ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(t, x, y + 1);
  return w;
}

// ---------- касания ----------
const ptrs = new Map(); let gest = null, tap = null, lastTap = 0, raf = 0;
let zv = { k: 1, x: 0, y: 0 };
const localPt = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const frame = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (S.step === 3) { computeLayout(); updateStats(); } draw(); }); };
stage.addEventListener('pointerdown', e => {
  const p = localPt(e); ptrs.set(e.pointerId, p);
  try { stage.setPointerCapture(e.pointerId); } catch (er) {}
  if (ptrs.size === 2 && S.step >= 3 && res) {
    drag = null; tap = null;
    const [a, b] = [...ptrs.values()], m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    gest = { a, b, g: { ...S.grid }, zv: { ...zv }, c: unsc(m) }; return;
  }
  if (ptrs.size > 1) return;
  tap = { p, moved: false };
  if (S.step === 0 && S.mode === 'floor' && S.sketch) { edStart(p); }
  else if (S.step === 0 && S.mode === 'floor') { stroke = [p]; draw(); }
  else if (S.step === 3 && res) drag = { p, g: { ...S.grid } };
  else if (S.step === 4 && res) drag = { p, pan: { ...zv } };
});
stage.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  const p = localPt(e); ptrs.set(e.pointerId, p);
  if (tap && Math.hypot(p.x - tap.p.x, p.y - tap.p.y) > (S.step === 1 ? 16 : 8)) tap.moved = true;
  if (gest && ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d0 = Math.hypot(gest.b.x - gest.a.x, gest.b.y - gest.a.y) || 1, d1 = Math.hypot(b.x - a.x, b.y - a.y);
    const m0 = { x: (gest.a.x + gest.b.x) / 2, y: (gest.a.y + gest.b.y) / 2 }, m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const k = Math.max(0.6, Math.min(10, gest.zv.k * d1 / d0)), f = k / gest.zv.k;
    zv = { k, x: m1.x - (m0.x - gest.zv.x) * f, y: m1.y - (m0.y - gest.zv.y) * f };
    if (S.step === 3) {
      let da = (Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(gest.b.y - gest.a.y, gest.b.x - gest.a.x)) * 180 / Math.PI;
      let nr = gest.g.rot + da; nr = ((nr + 90) % 180 + 180) % 180 - 90;
      const snap = Math.round(nr / 45) * 45; if (Math.abs(nr - snap) < 2) nr = snap;
      const c = gest.c, v = Geo.rot({ x: gest.g.ox - c.x, y: gest.g.oy - c.y }, (nr - gest.g.rot) * Math.PI / 180);
      S.grid = { ox: c.x + v.x, oy: c.y + v.y, rot: Math.round(nr * 10) / 10 };
    }
    return frame();
  }
  if (edDrag) { edMove(p); return; }
  if (stroke) { stroke.push(p); draw(); }
  else if (drag && drag.g) { S.grid = { ...drag.g, ox: drag.g.ox + (p.x - drag.p.x) / view.s, oy: drag.g.oy + (p.y - drag.p.y) / view.s }; frame(); }
  else if (drag && drag.pan && zv.k > 1.01) { zv = { ...drag.pan, x: drag.pan.x + p.x - drag.p.x, y: drag.pan.y + p.y - drag.p.y }; frame(); }
});
const up = e => {
  const p = localPt(e); ptrs.delete(e.pointerId);
  if (gest) { if (ptrs.size < 2) { gest = null; computeLayout(); store(); updateStats(); draw(); } return; }
  if (edDrag) { const moved = edDrag.moved; edDrag = null; if (moved) afterEdit(); else { draw(); render(); } tap = null; return; }
  if (stroke) {
    const poly = Geo.sketchToPolygon(stroke); stroke = null;
    if (!poly) toast('Не получилось. Нарисуйте замкнутый контур побольше');
    else { setSketch(poly); toast('Форма готова. Жмите «Далее»'); }
    render();
  }
  if (drag && drag.g) { drag = null; computeLayout(); store(); updateStats(); draw(); }
  drag = null;
  if (tap && !tap.moved) {
    const now = Date.now();
    if (now - lastTap < 300 && S.step >= 3) { zv = { k: 1, x: 0, y: 0 }; draw(); lastTap = 0; tap = null; return; }
    lastTap = now;
    if (S.step === 1) { const h = hitMeasure(p); if (h && h.kind === 'corner') toggleRight(h.i); else if (h) openPad(h.kind, h.i); }
    if (S.step === 4 && res) {
      const m = unsc(p), hit = res.cuts.find(c => inside(m, c.world));
      if (hit) { S.sel = hit.n; if (S.cview === 'all') { S.cview = 'one'; render(); } else { draw(); markSel(true); } }
    }
  }
  tap = null;
};
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); gest = null; stroke = null; drag = null; tap = null; draw(); });
function inside(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
function setSketch(poly) {
  if (Geo.area(poly) < 0) poly = [poly[0], ...poly.slice(1).reverse()];
  S.sketch = poly; S.sides = []; S.diags = {}; S.right = null; S.grid = null; S.sel = null; hist = [];
  rebuildRoom(); store();
}
const RECT = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];

// своя форма плитки: маленький холст
function bindTileCanvas() {
  const c = $('tcv'); if (!c) return;
  const tc = c.getContext('2d'), d = devicePixelRatio || 1, r = c.getBoundingClientRect();
  c.width = r.width * d; c.height = r.height * d; tc.setTransform(d, 0, 0, d, 0, 0);
  const paint = () => {
    tc.clearRect(0, 0, r.width, r.height);
    tc.strokeStyle = '#1240e0'; tc.lineWidth = 2.5; tc.fillStyle = 'rgba(18,64,224,.12)';
    if (tStroke) { tc.beginPath(); tStroke.forEach((p, i) => i ? tc.lineTo(p.x, p.y) : tc.moveTo(p.x, p.y)); tc.stroke(); return; }
    const sh = S.tile.custom; if (!sh) { tc.fillStyle = '#5a6275'; tc.font = '14px Inter,sans-serif'; tc.textAlign = 'center'; tc.fillText('Нарисуйте форму плитки здесь', r.width / 2, r.height / 2); return; }
    const b = Geo.bbox(sh), s = Math.min((r.width - 30) / b.w, (r.height - 30) / b.h);
    tc.beginPath(); sh.forEach((p, i) => { const x = (p.x - b.x0) * s + (r.width - b.w * s) / 2, y = (p.y - b.y0) * s + (r.height - b.h * s) / 2; i ? tc.lineTo(x, y) : tc.moveTo(x, y); }); tc.closePath(); tc.fill(); tc.stroke();
  };
  const pt = e => { const q = c.getBoundingClientRect(); return { x: e.clientX - q.left, y: e.clientY - q.top }; };
  c.onpointerdown = e => { tStroke = [pt(e)]; c.setPointerCapture(e.pointerId); paint(); };
  c.onpointermove = e => { if (tStroke) { tStroke.push(pt(e)); paint(); } };
  c.onpointerup = c.onpointercancel = () => {
    if (!tStroke) return;
    const pts = tStroke; tStroke = null;
    const b = Geo.bbox(pts);
    if (pts.length < 6 || Math.hypot(b.w, b.h) < 30) { toast('Нарисуйте контур плитки побольше'); return paint(); }
    let p = Geo.rdp(pts, Math.hypot(b.w, b.h) * 0.015);
    if (p.length > 3 && Geo.dist(p[0], p[p.length - 1]) < Math.hypot(b.w, b.h) * 0.2) p = p.slice(0, -1);
    setCustom(p);
  };
  paint();
}
function setCustom(p) {
  if (Geo.area(p) < 0) p = p.slice().reverse();
  S.tile.custom = p.map(q => ({ x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 }));
  S.grid = null; store(); render();
}

// ---------- панели ----------
function render() {
  const home = S.step < 0;
  $('home').style.display = home ? 'block' : 'none';
  $('prog').style.display = home ? 'none' : 'flex';
  $('back').style.visibility = home ? 'hidden' : 'visible';
  $('ttl').firstChild.textContent = home ? 'Раскладка плитки' : STEPS[S.step];
  $('sub').textContent = home ? '' : `Шаг ${S.step + 1} из 5${S.name ? ' · ' + S.name : ''}`;
  $('prog').innerHTML = STEPS.map((_, i) => `<i class="${i <= S.step ? 'on' : ''}"></i>`).join('');
  $('cta').innerHTML = ctaHtml(); $('cta').style.display = home ? 'none' : 'flex';
  if (home) { $('home').innerHTML = homeHtml(); return; }
  panel.innerHTML = [drawPanel, measurePanel, tilePanel, layoutPanel, resultPanel][S.step]();
  draw();
  if (S.step === 2) bindTileCanvas();
  if (S.step === 4) { bindCarousel(); markSel(true, true); }
}
function ctaHtml() {
  const s = S.step;
  if (s < 0) return '';
  if (s === 4) return `<button type="button" data-act="save">Сохранить</button><button type="button" class="pri" data-act="pdf">PDF для печати</button>`;
  const [t, n] = [['Далее: замеры', 1], ['Далее: плитка', 2], ['Далее: раскладка', 3], ['Готово: подрезки', 4]][s];
  return `<button type="button" class="pri" data-go="${n}" ${canGo(n) ? '' : 'disabled'}>${t}</button>`;
}
function setSheet(cls) { const sh = $('sheet'); sh.classList.remove('big', 'small', 'mid'); if (cls) sh.classList.add(cls); setTimeout(draw, 280); }
function canGo(i) { if (i < 0) return true; if (i === 0) return true; if (i === 1) return !!S.sketch; if (i === 2) return !!room; return !!room && tileValid(); }
function go(i) {
  if (!canGo(i)) return;
  S.step = i; zv = { k: 1, x: 0, y: 0 };
  if (i >= 3) {
    if (!S.grid && room && tileValid()) {
      resetGrid('corner');
      try { S.grid = Geo.autoFit(floor || room, effTile(), S.grid, obsPolys(), [S.grid.rot]); toast('Сетка подобрана автоматически'); } catch (e) {}
    }
    computeLayout();
  }
  if (i === 4) { const sig = JSON.stringify([S.grid, S.tile, S.sides, S.diags, S.obs, S.mode]); if (sig !== S.doneSig) { S.done = {}; S.doneSig = sig; S.sel = res && res.cuts[0] ? res.cuts[0].n : null; } }
  store(); setSheet(i === 4 ? 'mid' : ''); render();
}

function drawPanel() {
  if (S.mode === 'wall') return `<h2>Стена</h2><p>Стена считается прямоугольником. Окна, двери и розетки добавите на шаге «Замеры».</p>`;
  if (!S.sketch) return `<p style="margin-top:4px">Ведите пальцем по контуру комнаты одной линией. Линии и углы выпрямятся сами.</p>
  <h3 class="sub">Или выберите готовую форму</h3>
  <div class="row"><button type="button" data-act="preset-rect">▭ Прямоугольник</button><button type="button" data-act="preset-l">⌐ Г-образная</button></div>`;
  return `<p style="margin-top:4px" class="small">Тяните круглые точки или саму стену. «+» на стене добавляет точку. Нажмите точку, чтобы удалить её или срезать угол.</p>
  <div class="row"><button type="button" data-act="undo" ${hist.length ? '' : 'disabled'}>↶ Отменить</button><button type="button" data-act="delpt" ${edSel != null && S.sketch.length > 3 ? '' : 'disabled'}>✕ Удалить точку</button><button type="button" data-act="cutcorner" ${edSel != null ? '' : 'disabled'}>◣ Срезать угол</button></div>
  <h3 class="sub">Начать заново</h3>
  <div class="row"><button type="button" data-act="clear">✎ Нарисовать</button><button type="button" data-act="preset-rect">▭ Прямоугольник</button><button type="button" data-act="preset-l">⌐ Г-образная</button></div>`;
}
// ---------- редактор формы ----------
let hist = [], edSel = null, edDrag = null;
function pushHist() { hist.push(JSON.stringify({ sketch: S.sketch, sides: S.sides, diags: S.diags, right: S.right })); if (hist.length > 50) hist.shift(); }
function afterEdit() { S.grid = null; S.diags = S.diags || {}; rebuildRoom(); store(); render(); }
function edStart(p) {
  const sk = S.sketch, n = sk.length;
  const vi = sk.findIndex(q => { const s = sc(q); return Math.hypot(s.x - p.x, s.y - p.y) < 24; });
  if (vi >= 0) { edDrag = { t: 'v', i: vi, p0: p, orig: sk.map(q => ({ ...q })), moved: false }; edSel = vi; draw(); return; }
  // «+» в середине стены
  const c = sc(Geo.centroid(sk));
  for (let i = 0; i < n; i++) {
    const a = sc(sk[i]), b = sc(sk[(i + 1) % n]), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, off = { x: -dy / L * 30, y: dx / L * 30 };
    const out = ((m.x + off.x - c.x) ** 2 + (m.y + off.y - c.y) ** 2) > ((m.x - off.x - c.x) ** 2 + (m.y - off.y - c.y) ** 2) ? 1 : -1;
    if (Math.hypot(p.x - m.x - off.x * out, p.y - m.y - off.y * out) < 20) {
      pushHist(); insVertex(i, unsc(m)); edSel = i + 1;
      edDrag = { t: 'v', i: i + 1, p0: p, orig: S.sketch.map(q => ({ ...q })), moved: true, fresh: true }; draw(); return;
    }
  }
  // сама стена
  for (let i = 0; i < n; i++) {
    const A = sc(sk[i]), B = sc(sk[(i + 1) % n]), dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.y - A.y) * dy) / L2));
    if (Math.hypot(p.x - A.x - t * dx, p.y - A.y - t * dy) < 18) { edDrag = { t: 'e', i, p0: p, orig: sk.map(q => ({ ...q })), moved: false }; edSel = null; return; }
  }
  if (edSel != null) { edSel = null; draw(); render(); }
}
function edMove(p) {
  const d = edDrag, dx = (p.x - d.p0.x) / view.s, dy = (p.y - d.p0.y) / view.s;
  if (!d.moved && Math.hypot(p.x - d.p0.x, p.y - d.p0.y) < 6) return;
  if (!d.moved && !d.fresh) pushHist();
  d.moved = true;
  const sk = d.orig.map(q => ({ ...q })), n = sk.length;
  if (d.t === 'v') {
    let q = { x: d.orig[d.i].x + dx, y: d.orig[d.i].y + dy };
    const snap = 10 / view.s;
    for (const k of [(d.i - 1 + n) % n, (d.i + 1) % n]) { if (Math.abs(q.x - sk[k].x) < snap) q.x = sk[k].x; if (Math.abs(q.y - sk[k].y) < snap) q.y = sk[k].y; }
    sk[d.i] = q;
  } else {
    const a = d.orig[d.i], b = d.orig[(d.i + 1) % n], ex = b.x - a.x, ey = b.y - a.y, L = Math.hypot(ex, ey) || 1, nx = -ey / L, ny = ex / L, k = dx * nx + dy * ny;
    sk[d.i] = { x: a.x + nx * k, y: a.y + ny * k }; sk[(d.i + 1) % n] = { x: b.x + nx * k, y: b.y + ny * k };
  }
  S.sketch = sk; draw();
}
function insVertex(i, p) { // новая точка на стене i
  const n = S.sketch.length;
  S.sketch.splice(i + 1, 0, p);
  S.sides = S.sketch.map((_, k) => k < i ? S.sides[k] : k > i + 1 ? S.sides[k - 1] : '');
  S.diags = {}; S.right = null;
  void n;
}
function delVertex(i) {
  const n = S.sketch.length, old = S.sides.slice(), m = n - 1;
  S.sketch.splice(i, 1);
  S.sides = Array.from({ length: m }, (_, k) => i === 0 ? (k === m - 1 ? '' : old[k + 1]) : k < i - 1 ? old[k] : k === i - 1 ? '' : old[k + 1]);
  S.diags = {}; S.right = null;
}
function cutCorner(i) {
  const sk = S.sketch, n = sk.length, p = sk[i], a = sk[(i - 1 + n) % n], b = sk[(i + 1) % n];
  const q1 = { x: p.x + (a.x - p.x) * 0.25, y: p.y + (a.y - p.y) * 0.25 }, q2 = { x: p.x + (b.x - p.x) * 0.25, y: p.y + (b.y - p.y) * 0.25 };
  sk.splice(i, 1, q1, q2);
  S.sides = sk.map(() => ''); S.diags = {}; S.right = null;
}
function measurePanel() {
  const n = S.sketch.length, wall = S.mode === 'wall';
  const inp = (kind, i, lab, ph) => { const v = (kind === 'side' ? S.sides : S.diags)[i] ?? ''; return `<label>${lab}<input readonly class="padin ${kind === 'side' && !num(v) ? 'need' : ''}" data-pad="${kind}" data-i="${i}" value="${esc(v === '' ? '' : String(v).replace('.', ','))}" placeholder="${ph}"></label>`; };
  const sides = wall ? inp('side', 0, 'Ширина, см', 'нажмите') + inp('side', 1, 'Высота, см', 'нажмите')
    : S.sketch.map((_, i) => inp('side', i, `Стена ${letter(i)}${letter((i + 1) % n)}, см`, 'нажмите')).join('');
  const diags = wall ? '' : diagPairs().map(([i, j]) => inp('diag', i + '-' + j, `${letter(i)}${letter(j)}, см`, 'не обяз.')).join('');
  const ra = wall ? [] : rightArr();
  const corners = wall ? '' : `<h3 class="sub">Прямые углы (90°)</h3><div class="row">${S.sketch.map((_, i) => `<button type="button" data-corner="${i}" class="${ra[i] ? 'pri' : ''}" style="flex:0 0 auto;min-width:64px">${letter(i)}${ra[i] ? ' ✓' : ''}</button>`).join('')}</div><p class="small">Отмеченные углы считаются прямыми, тогда диагонали не нужны. Снимите отметку, если угол не прямой.</p>`;
  return `<div class="row" style="margin-top:2px"><button type="button" class="pri" data-pad="side" data-i="${Math.max(0, (wall ? [0, 1] : S.sketch.map((_, i) => i)).findIndex(i => !num(S.sides[i])))}">Ввести размеры по очереди</button></div>
  <div class="grid2">${sides}</div>
  ${corners}
  ${diags ? `<h3 class="sub">Диагонали — по желанию, только те, что можно измерить</h3><div class="grid2">${diags}</div>` : ''}
  <div id="mwarn">${measureWarn()}</div>
  <h3 class="sub">${wall ? 'Окна, двери, розетки' : 'Двери, колонны, ванна, трубы'}</h3>
  <div id="obsList">${S.obs.map(obsRow).join('')}</div>
  <div class="row">${OBS[S.mode].map(([t, nm], i) => `<button type="button" data-addobs="${i}">+ ${nm}</button>`).join('')}</div>
  <p class="small">${wall ? 'Отступ слева — от левого края стены, снизу — от пола.' : '«Вдоль AB» — от угла A по стене AB, «от стены AB» — вглубь комнаты.'}</p>`;
}
function obsRow(o, i) {
  if (o.type === 'door') {
    const n = (room || S.sketch || []).length, f = (k, l) => `<label>${l}<input id="ob${i}${k}" inputmode="decimal" data-ob="${i}" data-k="${k}" value="${esc(o[k] ?? '')}"></label>`;
    const ws = Array.from({ length: n }, (_, j) => `<button type="button" data-doorwall="${i}" data-j="${j}" class="${(+o.wall || 0) === j ? 'on' : ''}">${letter(j)}${letter((j + 1) % n)}</button>`).join('');
    return `<div class="obs"><div class="obh"><b>${esc(o.name)}</b><button type="button" data-delobs="${i}">Убрать</button></div>
    <p class="small">В какой стене</p><div class="seg">${ws}</div><div class="grid2">
    ${f('w', 'Ширина проёма, см')}${f('h', 'Толщина стены, см')}${f('x', 'От угла ' + letter(+o.wall || 0) + ', см')}</div></div>`;
  }
  const wall = S.mode === 'wall', c = o.type === 'circle';
  const f = (k, l) => `<label>${l}<input id="ob${i}${k}" inputmode="decimal" data-ob="${i}" data-k="${k}" value="${esc(o[k] ?? '')}"></label>`;
  return `<div class="obs"><div class="obh"><b>${esc(o.name)}</b><button type="button" data-delobs="${i}">Убрать</button></div><div class="grid2">
  ${c ? f('w', 'Диаметр, см') : f('w', 'Ширина, см') + f('h', wall ? 'Высота, см' : 'Глубина, см')}
  ${f('x', wall ? 'Отступ слева, см' : 'Вдоль AB, см')}${f('y', wall ? 'Отступ снизу, см' : 'От стены AB, см')}</div></div>`;
}
function measureWarn() {
  if (!roomInfo) return '';
  const w = roomInfo.warnings.map(t => `<p class="warn">${esc(t)}</p>`);
  if (S.mode === 'floor' && roomInfo.under > 0) w.push(`<p class="warn">Форма определена не полностью: отметьте прямые углы или введите диагональ. Пока углы взяты с рисунка.</p>`);
  if (room) { rebuildFloor(); w.push(`<p class="small">Площадь: ${fmt(Math.abs(Geo.area(floor || room)) / 1e6)} м²${floor !== room ? ' (с дверными проёмами)' : ''}</p>`); }
  return w.join('');
}
function rightArr() { return S.right && S.right.length === S.sketch.length ? S.right : Geo.sketchRight(S.sketch); }
function toggleRight(i) { const r = rightArr().slice(); r[i] = !r[i]; S.right = r; rebuildRoom(); S.grid = null; store(); render(); }
function diagPairs() {
  const sk = S.sketch, n = sk ? sk.length : 0, out = [];
  if (S.mode !== 'floor' || n < 4) return out;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (Geo.diagInside(sk, i, j)) out.push([i, j]); }
  return out;
}
function tilePanel() {
  const t = S.tile, sh = t.shape, two = ['rect', 'brick', 'herring', 'pyth'].includes(sh);
  const wl = { hex: 'Ширина, мм', tri: 'Сторона, мм', herring: 'Длина планки, мм', pyth: 'Большая, мм', custom: 'Ширина, мм', rect: 'Длина, мм', brick: 'Длина, мм' }[sh] || 'Сторона, мм';
  const hl = { herring: 'Ширина планки, мм', pyth: 'Малая, мм' }[sh] || 'Ширина, мм';
  const offs = sh === 'brick' ? [[0.5, '1/2'], [1 / 3, '1/3'], [0.25, '1/4'], [0.2, '1/5']] : sh === 'custom' ? [[0, 'Ровно'], [0.5, 'Со сдвигом']] : null;
  return `<div class="grid2" style="margin-top:4px">
    <label>${wl}<input id="tw" inputmode="decimal" data-tile="w" value="${esc(t.w)}"></label>
    ${two ? `<label>${hl}<input id="th" inputmode="decimal" data-tile="h" value="${esc(t.h)}"></label>` : ''}
    <label>Крестик, мм<input id="tg" inputmode="decimal" data-tile="gap" value="${esc(t.parquet ? 0 : t.gap)}" ${t.parquet ? 'disabled' : ''}></label>
  </div>
  <label style="margin:12px 0 4px;color:var(--ink);font-size:16px;display:flex;align-items:center;min-height:44px"><input type="checkbox" id="tp" data-tile="parquet" ${t.parquet ? 'checked' : ''}>Паркет / ламинат (без шва)</label>
  <h3 class="sub">Форма и рисунок</h3>
  <div class="shapes">${SHAPES.map(([k, n, d]) => `<button type="button" data-shape="${k}" class="${sh === k ? 'on' : ''}"><svg viewBox="0 0 34 26"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2"/></svg>${n}</button>`).join('')}</div>
  ${offs ? `<h3 class="sub">Смещение рядов</h3><div class="seg">${offs.map(([v, l]) => `<button type="button" data-offset="${v}" class="${Math.abs((+t.offset) - v) < 1e-6 ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
  ${sh === 'custom' ? `<h3 class="sub">Нарисуйте одну плитку пальцем</h3>
    <canvas id="tcv" style="position:static;height:170px;background:var(--zone);border-radius:12px;touch-action:none"></canvas>
    <div class="row"><button type="button" data-preset="heart">Сердечко</button><button type="button" data-preset="rhomb">Ромб</button><button type="button" data-preset="oct">Восьмиугольник</button></div>` : ''}`;
}
function layoutPanel() {
  const crit = [['small', 'Меньше мелких'], ['wide', 'Шире подрезки'], ['few', 'Меньше резов']];
  return `<div class="two"><div><div id="stats">${statsHtml()}</div>
  <h3 class="sub" style="margin-top:6px">Автоподбор: что важнее</h3>
  <div class="seg">${crit.map(([k, l]) => `<button type="button" data-crit="${k}" class="${S.crit === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  ${symOk() ? `<label style="display:flex;align-items:center;min-height:44px;color:var(--ink);font-size:16px"><input type="checkbox" data-act2="sym" ${S.sym ? 'checked' : ''}>Симметрично относительно центра</label>` : ''}
  <div class="row"><button type="button" class="pri" data-act="auto">✦ Автоподбор</button><button type="button" data-act="auto45">✦ С поворотом</button></div></div><div>
  <h3 class="sub">По центру комнаты</h3>
  <div class="row"><button type="button" data-act="cen-tile">▣ Плитка в центре</button><button type="button" data-act="cen-seam">┼ Шов в центре</button></div>
  <p class="small">Потом можно сдвинуть пальцем или стрелками.</p>
  <h3 class="sub">Поворот: <b id="rotv" style="color:var(--ink)">${fmt(S.grid.rot)}°</b></h3>
  <div class="row"><button type="button" data-rot="-45">↺ 45°</button><button type="button" data-rot="-1">↺ 1°</button><button type="button" data-rot="1">↻ 1°</button><button type="button" data-rot="45">↻ 45°</button></div>
  <input type="range" id="rot" min="-90" max="90" step="0.5" value="${S.grid.rot}" aria-label="Поворот">
  <details><summary>Точная настройка</summary>
  <p class="small">Сдвиг на 5 мм. Синий крестик — угол первой плитки.</p>
  <div class="row"><button type="button" data-nudge="-1,0">←</button><button type="button" data-nudge="0,-1">↑</button><button type="button" data-nudge="0,1">↓</button><button type="button" data-nudge="1,0">→</button></div>
  <div class="row"><button type="button" data-act="corner">${S.mode === 'wall' ? 'От пола слева' : 'От угла A'}</button></div>
  <p class="small" id="orig">${origText()}</p></details></div></div>`;
}
function symOk() { return ['square', 'rect', 'diag', 'brick'].includes(S.tile.shape); }
function centerGrid(kind) {
  if (!symOk()) { resetGrid('center'); return; }
  const c = Geo.centerCands(room, effTile(), S.grid ? S.grid.rot : (S.tile.shape === 'diag' ? 45 : 0), { x: kind, y: kind })[0];
  S.grid = { ox: c.ox, oy: c.oy, rot: c.rot };
}
function origText() { const o = Geo.originInfo(room, S.grid); return `Начало сетки: от угла A ${Math.round(o.along)} мм вдоль стены AB и ${Math.round(o.off)} мм от неё.`; }
function statsHtml() {
  if (!res) return '';
  const minW = res.cuts.length ? Math.min(...res.cuts.map(c => c.minW)) : 0;
  return `<div class="stat"><div><b>${res.full.length}</b><span>целых</span></div><div><b>${res.counts.reduce((s, c) => s + c.cut, 0)}</b><span>резать</span></div><div><b class="${minW && minW < 30 ? 'warn' : ''}">${res.cuts.length ? Math.round(minW) : '—'}</b><span>узкая, мм</span></div></div>`;
}
function updateStats() { const e = $('stats'); if (e) e.innerHTML = statsHtml(); const v = $('rotv'); if (v) v.textContent = fmt(S.grid.rot) + '°'; const r = $('rot'); if (r) r.value = S.grid.rot; const o = $('orig'); if (o) o.textContent = origText(); }
function resultPanel() {
  if (!res) return '<p>Нет данных</p>';
  const cutTiles = res.counts.reduce((s, c) => s + c.cut, 0), total = res.full.length + cutTiles;
  const m = S.mat, all = S.cview === 'all';
  const mi = (k, l) => `<label>${l}<input id="m_${k}" inputmode="decimal" data-mat="${k}" value="${esc(m[k] ?? '')}"></label>`;
  const cuts = !res.cuts.length ? '<p>Подрезок нет — все плитки целые.</p>' : all
    ? `<div class="cuts">${res.cuts.map(cutCard).join('')}</div>`
    : `<div class="car" id="car">${res.cuts.map(bigCard).join('')}</div><div class="row"><button type="button" data-nav="-1">‹ Предыдущая</button><button type="button" data-nav="1">Следующая ›</button></div>`;
  return `<div class="two"><div><div class="seg" style="margin-top:0"><button type="button" data-view="one" class="${all ? '' : 'on'}">По одной</button><button type="button" data-view="all" class="${all ? 'on' : ''}">Все сразу</button></div>
  ${cuts}</div><div>
  <div class="stat" style="margin-top:12px"><div><b>${total}</b><span>плиток</span></div><div><b>${cutTiles}</b><span>резать</span></div><div><b id="doneN">${res.cuts.filter(c => S.done[c.n]).length}/${res.cuts.length}</b><span>вырезано</span></div></div>
  <details><summary>Материалы и стоимость</summary>
  <div id="matout">${matHtml()}</div>
  <div class="grid2">${mi('reserve', 'Запас, %')}${mi('perBox', 'Плиток в коробке')}${mi('boxPrice', 'Цена коробки')}${mi('glueRate', 'Клей, кг/м²')}${mi('glueBag', 'Мешок клея, кг')}${mi('gluePrice', 'Цена мешка')}${mi('thick', 'Толщина плитки, мм')}${mi('groutPack', 'Затирка в уп., кг')}${mi('groutPrice', 'Цена затирки')}</div></details>
  <details><summary>Проект</summary>
  <label>Название<input id="pname" value="${esc(S.name)}" placeholder="Например, ванная"></label>
  <div class="row"><button type="button" data-act="copy">Скопировать список подрезок</button></div>
  <p class="small">Площадь укладки ${fmt(res.roomArea / 1e6)} м². Оранжевые стороны — линии реза, размеры в мм.</p></details></div></div>`;
}
function matData() { return Geo.materials(res, effTile(), Object.fromEntries(Object.entries(S.mat).map(([k, v]) => [k, num0(v) || 0]))); }
function matHtml() {
  const r = matData(), kinds = res.kinds;
  const rows = [
    ...kinds.map((k, i) => [`Плитка${kinds.length > 1 ? ' (' + k + ')' : ''}`, `${r.pieces[i]} шт${r.boxes[i] ? ` = ${r.boxes[i]} кор.` : ''}`]),
    ['Клей', `${fmt(r.glue)} кг${r.glueBags ? ` = ${r.glueBags} меш.` : ''}`],
    ['Затирка', r.grout ? `${fmt(r.grout)} кг${r.groutPacks ? ` = ${r.groutPacks} уп.` : ''}` : 'без шва'],
  ];
  return `<table class="mt">${rows.map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}${r.cost ? `<tr><td>Стоимость</td><td><b>${fmt(r.cost)}</b></td></tr>` : ''}</table>
  <p class="small">Затирка: (A+B)/(A·B) × толщина × шов × 1,6 кг/м². Укажите цены, чтобы увидеть стоимость.</p>`;
}
function cutSvg(c, big) {
  const tile = c.tile, b = Geo.bbox(tile), pad = Math.max(b.w, b.h) * (big ? 0.22 : 0.28), fs = Math.max(b.w, b.h) * (big ? 0.1 : 0.12);
  const vb = `${b.x0 - pad} ${b.y0 - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}`;
  const pc = Geo.centroid(c.shape);
  const pts = s => s.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  let edges = '', labels = '';
  c.shape.forEach((p, i) => {
    const q = c.shape[(i + 1) % c.shape.length], cut = !onTileEdge(tile, p, q), L = c.edges[i];
    edges += `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${cut ? '#f05a1a' : '#1240e0'}" stroke-width="${cut ? (big ? 5 : 3) : (big ? 2.5 : 1.5)}" vector-effect="non-scaling-stroke"/>`;
    if (L < 3) return;
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, dx = m.x - pc.x, dy = m.y - pc.y, d = Math.hypot(dx, dy) || 1;
    labels += `<text x="${(m.x + dx / d * fs * 0.9).toFixed(1)}" y="${(m.y + dy / d * fs * 0.9).toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="currentColor" font-weight="700">${Math.round(L)}</text>`;
  });
  const holes = c.holes.map(h => `<polygon points="${pts(h)}" fill="#fff" stroke="#f05a1a" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('');
  return `<svg viewBox="${vb}"><polygon points="${pts(tile)}" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/><polygon points="${pts(c.shape)}" fill="rgba(240,90,26,.18)"/>${edges}${holes}${labels}</svg>`
    + c.holeInfo.map(h => `<p class="small">Отверстие ${Math.round(h.w)}×${Math.round(h.h)}: слева ${Math.round(h.left)}, сверху ${Math.round(h.top)}</p>`).join('');
}
const cutMeta = c => `${c.part ? 'часть ' + c.part + ', ' : ''}${Math.round(c.frac * 100)}% плитки${res.kinds.length > 1 ? ', ' + res.kinds[c.k] : ''}`;
function cutCard(c) {
  return `<div class="cut ${S.done[c.n] ? 'done' : ''}" id="cut${c.n}" data-cut="${c.n}"><h3>${S.done[c.n] ? '✓ ' : ''}№${c.n}<span>${Math.round(c.frac * 100)}%</span></h3>${cutSvg(c)}</div>`;
}
function bigCard(c) {
  const d = S.done[c.n];
  return `<div class="card1 ${d ? 'done' : ''}" id="big${c.n}" data-n="${c.n}"><div class="hd"><b>№${c.n}</b><span>${cutMeta(c)}</span></div>${cutSvg(c, true)}
  <button type="button" style="width:100%" class="${d ? 'okb' : ''}" data-done="${c.n}">${d ? '✓ Вырезано' : 'Отметить: вырезано'}</button></div>`;
}
function bindCarousel() {
  const car = $('car'); if (!car) return;
  let t = 0;
  car.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => {
    const cards = car.children, step = cards[0].offsetWidth + 12, i = Math.max(0, Math.min(cards.length - 1, Math.round(car.scrollLeft / step)));
    const n = +cards[i].dataset.n; if (n !== S.sel) { S.sel = n; store(); draw(); }
  }, 90); }, { passive: true });
}
function onTileEdge(tile, a, q) { return tile.some((t, i) => { const u = tile[(i + 1) % tile.length]; return lineDist(a, t, u) < 0.6 && lineDist(q, t, u) < 0.6; }); }
function lineDist(p, a, b) { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / L; }
function markSel(scroll, instant) {
  document.querySelectorAll('.cut').forEach(e => e.classList.toggle('sel', +e.dataset.cut === S.sel));
  if (!scroll || !S.sel) return;
  const car = $('car'), card = $('big' + S.sel);
  if (car && card) car.scrollTo({ left: card.offsetLeft - car.offsetLeft - 16 + 16 * 0, behavior: instant ? 'auto' : 'smooth' });
  else $('cut' + S.sel)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function homeHtml() {
  const local = projects();
  const item = (name, date, open, del) => `<div class="proj"><span><b>${esc(name || 'Без названия')}</b><span class="small">${esc(date || '')}</span></span><span class="row" style="margin:0;flex-wrap:nowrap"><button type="button" class="pri" ${open}>Открыть</button><button type="button" ${del} aria-label="Удалить">✕</button></span></div>`;
  const cl = cloud ? cloud.map(d => item(d.name, d.date, `data-copen="${esc(d.id)}"`, `data-cdel="${esc(d.id)}"`)).join('') : '';
  const lc = local.map((x, i) => item(x.name, x.date, `data-open="${i}"`, `data-del="${i}"`)).join('');
  const cur = S.sketch ? `<button type="button" class="acc" data-act="resume" style="width:100%;margin-bottom:22px;min-height:58px">Продолжить текущий${S.name ? ': ' + esc(S.name) : ''}</button>` : '';
  const floorIco = '<svg viewBox="0 0 64 64" fill="none" stroke="#1240e0" stroke-width="3"><path d="M8 20 32 8l24 12-24 12z" fill="#c9d4ff"/><path d="M20 14l24 12M14 17l24 12M26 11l24 12M44 14 20 26M50 17 26 29M38 11 14 23"/><path d="M8 20v24l24 12 24-12V20M32 32v24"/></svg>';
  const wallIco = '<svg viewBox="0 0 64 64" fill="none" stroke="#1240e0" stroke-width="3"><rect x="8" y="8" width="48" height="48" fill="#c9d4ff"/><path d="M8 20h48M8 32h48M8 44h48M20 8v12M44 8v12M32 20v12M14 32v12M38 32v12M26 44v12M50 44v12"/><rect x="36" y="22" width="14" height="14" fill="#fff"/></svg>';
  return `<div class="wrap"><div><h2>Новый проект</h2>
  <div class="big2"><button type="button" data-newmode="floor">${floorIco}Пол</button><button type="button" data-newmode="wall">${wallIco}Стена</button></div>
  ${cur}</div><div>
  ${cloud ? `<h2>В облаке</h2>${cl || '<p class="small">Пока пусто. Сохранённые проекты появятся здесь и на других устройствах.</p>'}` : ''}
  <h2>На этом устройстве</h2>${lc || '<p class="small">Сохранённых проектов пока нет.</p>'}
  <p class="small" style="margin-top:16px">${cloud ? 'Облако подключено: проекты доступны на любом устройстве.' : cloudState === 'wait' ? 'Подключаю облако…' : 'Облако недоступно: проекты хранятся на этом устройстве.'}</p></div></div>`;
}
function openState(st) { S = { ...fresh(), ...st }; if (Array.isArray(S.diags)) { const o = {}; S.diags.forEach((v, k) => { if (num(v)) o['0-' + (k + 2)] = v; }); S.diags = o; } S.diags = S.diags || {}; S.tile = { ...fresh().tile, ...S.tile }; S.mat = { ...fresh().mat, ...S.mat }; S.obs = S.obs || []; S.done = S.done || {}; if (S.step < 0) S.step = 0; rebuildRoom(); computeLayout(); if (!canGo(S.step)) S.step = 0; store(); render(); toast('Проект открыт'); }

// ---------- облако ----------
(async () => {
  if (!window.claude?.use) { cloudState = 'off'; return; }
  try {
    claude.use('downloads').then(d => { dl = d; }).catch(() => {});
    const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]);
    uid = u ? await u.id() : null;
    if (!d || !uid) { cloudState = 'off'; if (S.step < 0) render(); return; }
    db = d;
    db.collection('data/users/' + uid).onSnapshot(snap => {
      cloud = snap.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      cloudState = 'on'; if (S.step < 0) render();
    }, () => { cloudState = 'off'; cloud = null; if (S.step < 0) render(); });
  } catch (e) { cloudState = 'off'; }
})();
async function saveProject() {
  const nm = $('pname')?.value.trim() || S.name || 'Проект ' + new Date().toLocaleDateString('ru-RU');
  S.name = nm; if (!S.id) S.id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const date = new Date().toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  const state = JSON.parse(JSON.stringify({ ...S, sel: null }));
  const p = projects(), i = p.findIndex(x => (x.state && x.state.id) === S.id || x.name === nm), item = { name: nm, date, state };
  if (i >= 0) p[i] = item; else p.unshift(item);
  const localOk = setProjects(p); store();
  if (db && uid) {
    try { await db.collection('data/users/' + uid).doc(S.id).set({ name: nm, date, ts: Date.now(), state: JSON.stringify(state) }); toast('Сохранено в облаке: ' + nm); }
    catch (e) { toast(e && e.code === 'quota_exceeded' ? 'Облако заполнено, сохранено на устройстве' : 'Облако не ответило, сохранено на устройстве'); }
  } else toast(localOk ? 'Сохранено на устройстве: ' + nm : 'Не удалось сохранить');
  if (S.step < 0) render();
}

// ---------- PDF ----------
function drawCutOn(c2, c, x, y, w, h) {
  const tile = c.tile, b = Geo.bbox(tile), s = Math.min((w - 70) / b.w, (h - 90) / b.h);
  const ox = x + w / 2 - (b.x0 + b.w / 2) * s, oy = y + 40 + (h - 50) / 2 - (b.y0 + b.h / 2) * s;
  const P = p => [ox + p.x * s, oy + p.y * s];
  const poly = pts => { c2.beginPath(); pts.forEach((p, i) => { const [a, bb] = P(p); i ? c2.lineTo(a, bb) : c2.moveTo(a, bb); }); c2.closePath(); };
  c2.strokeStyle = '#d3daf0'; c2.lineWidth = 2; c2.strokeRect(x + 4, y + 4, w - 8, h - 8);
  c2.fillStyle = '#0b0d14'; c2.font = '600 26px Inter,sans-serif'; c2.textAlign = 'left'; c2.textBaseline = 'top';
  c2.fillText('№' + c.n, x + 16, y + 14);
  c2.font = '18px Inter,sans-serif'; c2.fillStyle = '#5a6275'; c2.textAlign = 'right'; c2.fillText(Math.round(c.frac * 100) + '%' + (res.kinds.length > 1 ? ', ' + res.kinds[c.k] : ''), x + w - 16, y + 18);
  c2.setLineDash([6, 6]); c2.strokeStyle = '#98a0b5'; c2.lineWidth = 1.5; poly(tile); c2.stroke(); c2.setLineDash([]);
  poly(c.shape); c2.fillStyle = 'rgba(240,90,26,.18)'; c2.fill();
  c.holes.forEach(hh => { poly(hh); c2.fillStyle = '#fff'; c2.fill(); c2.strokeStyle = '#f05a1a'; c2.lineWidth = 3; c2.stroke(); });
  const pc = Geo.centroid(c.shape);
  c.shape.forEach((p, i) => {
    const q = c.shape[(i + 1) % c.shape.length], cut = !onTileEdge(tile, p, q);
    c2.strokeStyle = cut ? '#f05a1a' : '#1240e0'; c2.lineWidth = cut ? 5 : 2.5;
    c2.beginPath(); c2.moveTo(...P(p)); c2.lineTo(...P(q)); c2.stroke();
    if (c.edges[i] < 3) return;
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, dx = m.x - pc.x, dy = m.y - pc.y, d = Math.hypot(dx, dy) || 1;
    const [lx, ly] = P(m);
    c2.font = '600 22px Inter,sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillStyle = '#0b0d14';
    c2.fillText(Math.round(c.edges[i]), lx + dx / d * 26, ly + dy / d * 22);
  });
  c.holeInfo.forEach((hh, k) => { c2.font = '16px Inter,sans-serif'; c2.fillStyle = '#5a6275'; c2.textAlign = 'left'; c2.textBaseline = 'bottom'; c2.fillText(`Отв. ${Math.round(hh.w)}×${Math.round(hh.h)}: слева ${Math.round(hh.left)}, сверху ${Math.round(hh.top)}`, x + 14, y + h - 12 - k * 20); });
}
function buildPdf() {
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const PW = 1240, PH = 1754, page = document.createElement('canvas'); page.width = PW; page.height = PH;
  const c2 = page.getContext('2d');
  const blank = () => { c2.setTransform(1, 0, 0, 1, 0, 0); c2.fillStyle = '#fff'; c2.fillRect(0, 0, PW, PH); };
  const add = first => { if (!first) doc.addPage(); doc.addImage(page.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297); };
  blank();
  c2.fillStyle = '#1240e0'; c2.fillRect(0, 0, PW, 110);
  c2.fillStyle = '#fff'; c2.font = '600 44px "Space Grotesk",Inter,sans-serif'; c2.textBaseline = 'middle'; c2.textAlign = 'left';
  c2.fillText('Раскладка плитки' + (S.name ? ' — ' + S.name : ''), 50, 55);
  forceLight = true; ctx = c2; const keep = view; view = fit(floor || room, PW, 1000, 70); view.ty += 110;
  const selKeep = S.sel; S.sel = null;
  try { drawScene(true); } finally { S.sel = selKeep; view = keep; ctx = mainCtx; forceLight = false; }
  const r = matData(), cutTiles = res.counts.reduce((s, c) => s + c.cut, 0), t = effTile();
  const shapeName = (SHAPES.find(x => x[0] === t.shape) || [, ''])[1];
  const lines = [
    `Площадь укладки: ${fmt(res.roomArea / 1e6)} м²`,
    `Плитка: ${shapeName}, ${t.w}${t.h && ['rect', 'brick', 'herring', 'pyth'].includes(t.shape) ? '×' + t.h : ''} мм, шов ${t.parquet ? 0 : t.gap} мм, поворот ${fmt(S.grid.rot)}°`,
    `Всего плиток: ${res.full.length + cutTiles} (целых ${res.full.length}, резать ${cutTiles})`,
    ...res.kinds.map((k, i) => `Купить${res.kinds.length > 1 ? ' (' + k + ')' : ''}: ${r.pieces[i]} шт с запасом ${S.mat.reserve}%${r.boxes[i] ? ', ' + r.boxes[i] + ' кор.' : ''}`),
    `Клей: ${fmt(r.glue)} кг${r.glueBags ? ', ' + r.glueBags + ' меш.' : ''}.  Затирка: ${r.grout ? fmt(r.grout) + ' кг' + (r.groutPacks ? ', ' + r.groutPacks + ' уп.' : '') : 'нет'}`,
    r.cost ? `Стоимость материалов: ${fmt(r.cost)}` : '',
  ].filter(Boolean);
  c2.fillStyle = '#0b0d14'; c2.font = '26px Inter,sans-serif'; c2.textAlign = 'left'; c2.textBaseline = 'top';
  lines.forEach((l, i) => c2.fillText(l, 60, 1160 + i * 44));
  add(true);
  const cols = 3, rows = 4, cw = (PW - 80) / cols, ch = (PH - 140) / rows;
  for (let i = 0; i < res.cuts.length; i += cols * rows) {
    blank();
    c2.fillStyle = '#0b0d14'; c2.font = '600 30px Inter,sans-serif'; c2.textAlign = 'left'; c2.textBaseline = 'middle';
    c2.fillText('Подрезки, мм (оранжевые стороны — линии реза)', 40, 60);
    res.cuts.slice(i, i + cols * rows).forEach((c, k) => drawCutOn(c2, c, 40 + (k % cols) * cw, 100 + Math.floor(k / cols) * ch, cw, ch));
    add(false);
  }
  return doc;
}
async function makePdf() {
  if (!window.jspdf) return toast('PDF-модуль не загрузился');
  const doc = buildPdf();
  const fname = (S.name || 'raskladka').replace(/[^\wа-яё -]/gi, '') + '.pdf';
  if (window.AndroidBridge?.saveFile) { window.AndroidBridge.saveFile(fname, doc.output('datauristring').split(',')[1]); return; }
  if (!dl) return toast('Скачивание недоступно в этом окне. Откройте в браузере.');
  try { await dl.save({ filename: fname, data: doc.output('blob') }); toast('PDF сохранён'); }
  catch (e) { toast(e?.code === 'declined' ? 'Скачивание отменено' : e?.code === 'host_unavailable' ? 'Откройте приложение в браузере, чтобы скачать PDF' : 'Не удалось скачать PDF'); }
}
window.__buildPdf = buildPdf;

// ---------- действия ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-cut],input.padin'); if (!b || b.id === 'btnHome' || b.id === 'back' || b.id === 'grab' || b.closest('#pad')) return;
  const d = b.dataset;
  if (d.pad) return openPad(d.pad, d.pad === 'side' ? +d.i : d.i);
  if (d.corner != null) return toggleRight(+d.corner);
  if (d.crit) { S.crit = d.crit; store(); return render(); }
  if (d.newmode) { S = fresh(); S.mode = d.newmode; room = null; res = null; if (d.newmode === 'wall') { S.sketch = RECT.slice(); S.step = 1; } else S.step = 0; store(); setSheet(''); render(); if (S.mode === 'wall') openPad('side', 0); return; }
  if (d.view) { S.cview = d.view; store(); return render(); }
  if (d.nav) { const i = res.cuts.findIndex(c => c.n === S.sel), j = Math.max(0, Math.min(res.cuts.length - 1, i + +d.nav)); S.sel = res.cuts[j].n; draw(); return markSel(true); }
  if (d.done) {
    const n = +d.done; S.done[n] = !S.done[n]; store();
    const card = $('big' + n); if (card) { card.classList.toggle('done', !!S.done[n]); b.classList.toggle('okb', !!S.done[n]); b.textContent = S.done[n] ? '✓ Вырезано' : 'Отметить: вырезано'; }
    const dn = $('doneN'); if (dn) dn.textContent = res.cuts.filter(c => S.done[c.n]).length + '/' + res.cuts.length;
    draw();
    if (S.done[n]) { const nx = res.cuts.find(c => c.n > n && !S.done[c.n]) || res.cuts.find(c => !S.done[c.n]); if (nx) setTimeout(() => { S.sel = nx.n; draw(); markSel(true); }, 250); else toast('Все подрезки вырезаны'); }
    return;
  }
  if (d.go) return go(+d.go);
  if (d.mode) {
    if (S.mode === d.mode) return;
    S.mode = d.mode; S.sides = []; S.diags = {}; S.right = null; S.obs = []; S.grid = null;
    S.sketch = d.mode === 'wall' ? RECT.slice() : null; rebuildRoom(); store(); return render();
  }
  if (d.shape) { S.tile.shape = d.shape; if (d.shape === 'brick' && !(+S.tile.offset > 0)) S.tile.offset = 0.5; if (d.shape === 'custom') { S.tile.offset = 0; if (!S.tile.custom) S.tile.custom = PRESETS.heart; } S.grid = null; store(); return render(); }
  if (d.preset) return setCustom(PRESETS[d.preset]);
  if (d.offset) { S.tile.offset = +d.offset; store(); return render(); }
  if (d.addobs != null) { const [type, name] = OBS[S.mode][+d.addobs]; S.obs.push(type === 'door' ? { type, name, wall: 0, w: 80, h: 10, x: '' } : { type, name, w: type === 'circle' ? 11 : name === 'Розетка' ? 7 : '', h: name === 'Розетка' ? 7 : '', x: '', y: '' }); store(); return render(); }
  if (d.doorwall != null) { S.obs[+d.doorwall].wall = +d.j; store(); return render(); }
  if (d.delobs != null) { S.obs.splice(+d.delobs, 1); store(); return render(); }
  if (d.rot) { rotateGrid(Math.max(-90, Math.min(90, S.grid.rot + +d.rot))); computeLayout(); store(); return render(); }
  if (d.nudge) { const [x, y] = d.nudge.split(',').map(Number); S.grid.ox += x * 5; S.grid.oy += y * 5; computeLayout(); store(); draw(); return updateStats(); }
  if (d.cut) { S.sel = +d.cut; draw(); return markSel(false); }
  if (d.open) { const p = projects()[+d.open]; if (p) openState(p.state); return; }
  if (d.copen) { const p = cloud?.find(x => x.id === d.copen); if (p) { try { openState(JSON.parse(p.state)); } catch (er) { toast('Не удалось открыть'); } } return; }
  if (d.del || d.cdel) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Точно удалить?'; return; }
    if (d.del) { const p = projects(); p.splice(+d.del, 1); setProjects(p); render(); }
    else db?.collection('data/users/' + uid).doc(d.cdel).delete().catch(() => toast('Не удалось удалить'));
    return;
  }
  const a = d.act;
  if (a === 'resume') { S.step = Math.max(0, S.lastStep ?? 0); if (!canGo(S.step)) S.step = 0; return go(S.step); }
  if (a === 'clear') { pushHist(); S.sketch = null; S.sides = []; S.diags = {}; S.right = null; room = null; edSel = null; store(); return render(); }
  if (a === 'undo') { const h = hist.pop(); if (h) { Object.assign(S, JSON.parse(h)); edSel = null; rebuildRoom(); store(); render(); } return; }
  if (a === 'delpt') { if (edSel != null && S.sketch.length > 3) { pushHist(); delVertex(edSel); edSel = null; afterEdit(); } return; }
  if (a === 'cutcorner') { if (edSel != null) { pushHist(); cutCorner(edSel); edSel = null; afterEdit(); } return; }
  if (a === 'sym') { S.sym = !S.sym; store(); return render(); }
  if (a === 'cen-tile' || a === 'cen-seam') { centerGrid(a === 'cen-tile' ? 'tile' : 'seam'); computeLayout(); store(); return render(); }
  if (a === 'preset-rect') { setSketch(RECT.slice()); return render(); }
  if (a === 'preset-l') { setSketch([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 200 }, { x: 200, y: 200 }, { x: 200, y: 400 }, { x: 0, y: 400 }]); return render(); }
  if (a === 'center' || a === 'corner') { resetGrid(a); computeLayout(); store(); return render(); }
  if (a === 'auto' || a === 'auto45') {
    b.textContent = 'Подбираю…'; b.disabled = true;
    setTimeout(() => {
      const rots = a === 'auto' ? [S.grid.rot] : S.sym ? [0, 45, 90] : [0, 15, 30, 45, 60, 75, 90, -15, -30, -45, -60, -75];
      S.grid = Geo.autoFit(floor || room, effTile(), S.grid, obsPolys(), rots, S.crit, S.sym && symOk());
      computeLayout(); store(); render();
      const small = res.cuts.filter(c => c.minW < Math.max(50, Math.min(effTile().w, effTile().h || effTile().w) * 0.25)).length;
      toast(`Готово: мелких кусков ${small}, самая узкая ${res.cuts.length ? Math.round(Math.min(...res.cuts.map(c => c.minW))) : '—'} мм`);
    }, 30);
    return;
  }
  if (a === 'ok') { S.sel = null; return go(4); }
  if (a === 'pdf') { makePdf(); return; }
  if (a === 'copy') {
    const lines = res.cuts.map(c => `№${c.n}: ${c.edges.filter(L => L >= 3).map(L => Math.round(L)).join(' × ')} мм` + c.holeInfo.map(h => `; отверстие ${Math.round(h.w)}×${Math.round(h.h)} (слева ${Math.round(h.left)}, сверху ${Math.round(h.top)})`).join(''));
    const txt = `Плиток: ${res.full.length + res.counts.reduce((s, c) => s + c.cut, 0)} (целых ${res.full.length})\n` + lines.join('\n');
    navigator.clipboard?.writeText(txt).then(() => toast('Список скопирован'), () => toast('Не удалось скопировать'));
    return;
  }
  if (a === 'save') { saveProject(); return; }
});
$('btnHome').addEventListener('click', () => { closePad(); if (S.step >= 0) S.lastStep = S.step; S.step = -1; store(); render(); });
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.side) { S.sides[+d.side] = t.value; rebuildRoom(); S.grid = null; }

  else if (d.ob != null) { S.obs[+d.ob][d.k] = t.value; }
  else if (t.dataset.act2 === 'sym') { S.sym = t.checked; store(); return; }
  else if (d.mat) { S.mat[d.mat] = t.value; store(); const o = $('matout'); if (o) o.innerHTML = matHtml(); return; }
  else if (d.tile) {
    if (d.tile === 'parquet') { S.tile.parquet = t.checked; store(); return render(); }
    S.tile[d.tile] = t.value; S.grid = null;
  } else if (t.id === 'rot') { rotateGrid(+t.value); computeLayout(); store(); draw(); return updateStats(); }
  else if (t.id === 'pname') { S.name = t.value; }
  else return;
  store(); draw();
  const w = $('mwarn'); if (w) w.innerHTML = measureWarn();
  document.querySelectorAll('[data-go]').forEach(btn => btn.disabled = !canGo(+btn.dataset.go));
  document.querySelectorAll('#tabs button').forEach((btn, i) => btn.disabled = !canGo(i));
});
new ResizeObserver(() => draw()).observe(stage);
$('sheet').addEventListener('transitionend', () => draw());
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', draw);

// ---------- цифровая клавиатура ----------
let padT = null, padStr = '';
function openPad(kind, i) {
  padT = { kind, i }; const n = S.sketch.length;
  $('padWhat').textContent = kind === 'side' ? (S.mode === 'wall' ? (i === 0 ? 'Ширина стены' : 'Высота стены') : 'Стена ' + letter(i) + letter((i + 1) % n)) : 'Диагональ ' + String(i).split('-').map(x => letter(+x)).join('') + ' (по желанию)';
  const v = (kind === 'side' ? S.sides : S.diags || {})[i];
  padStr = v == null || v === '' ? '' : String(v).replace('.', ',');
  $('padVal').textContent = padStr || '0';
  $('padOk').textContent = nextPad() ? 'Дальше →' : 'Готово';
  $('pad').classList.add('show');
}
function nextPad() {
  if (!padT) return null;
  if (S.mode === 'wall') return padT.kind === 'side' && padT.i === 0 ? { kind: 'side', i: 1 } : null;
  const n = S.sketch.length;
  if (padT.kind === 'side' && padT.i < n - 1) return { kind: 'side', i: padT.i + 1 };

  return null;
}
function padKey(k) {
  if (k === 'del') padStr = padStr.slice(0, -1);
  else if (k === ',') { if (!padStr.includes(',')) padStr = (padStr || '0') + ','; }
  else if (padStr.replace(',', '').length < 6) padStr = padStr === '0' ? k : padStr + k;
  $('padVal').textContent = padStr || '0';
}
function padCommit() {
  const v = padStr.replace(',', '.').replace(/\.$/, '');
  (padT.kind === 'side' ? S.sides : S.diags)[padT.i] = v;
  rebuildRoom(); S.grid = null; store();
  const nx = nextPad();
  if (nx) openPad(nx.kind, nx.i); else { closePad(); if (room) toast('Размеры введены'); }
  render();
}
function closePad() { $('pad').classList.remove('show'); padT = null; }
$('pad').addEventListener('click', e => {
  e.stopPropagation();
  const b = e.target.closest('button');
  if (e.target === $('pad')) return closePad();
  if (!b) return;
  if (b.dataset.k) return padKey(b.dataset.k);
  if (b.id === 'padCancel') return closePad();
  if (b.id === 'padOk') return padCommit();
});
document.addEventListener('keydown', e => {
  if (!padT) return;
  if (/^[0-9]$/.test(e.key)) padKey(e.key);
  else if (e.key === ',' || e.key === '.') padKey(',');
  else if (e.key === 'Backspace') padKey('del');
  else if (e.key === 'Enter') padCommit();
  else if (e.key === 'Escape') closePad();
  else return;
  e.preventDefault();
});
function hitMeasure(p) {
  const poly = room || S.sketch; if (!poly || !view) return null;
  const n = poly.length, segD = (q, a, b) => { const A = sc(a), B = sc(b), dx = B.x - A.x, dy = B.y - A.y, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((q.x - A.x) * dx + (q.y - A.y) * dy) / L)); return Math.hypot(q.x - A.x - t * dx, q.y - A.y - t * dy); };
  let best = null;
  for (const c of chipHits) { const dx = Math.max(0, Math.abs(p.x - c.x) - c.w / 2), dy = Math.max(0, Math.abs(p.y - c.y) - 17), d = Math.hypot(dx, dy); if (d < 12 && (!best || d < best.d)) best = { d, kind: c.kind, i: c.i }; }
  if (best) return best;
  poly.forEach((a, i) => { if (S.mode === 'wall' && i > 1) return; const d = segD(p, a, poly[(i + 1) % n]); if (d < 30 && (!best || d < best.d)) best = { d, kind: 'side', i }; });
  if (best) return best;
  if (S.mode === 'floor') {
    poly.forEach((a, i) => { const q = sc(a); const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < 26 && (!best || d < best.d)) best = { d, kind: 'corner', i }; });
    if (best) return best;
    for (const [i, j] of diagPairs()) { const d = segD(p, poly[i], poly[j]); if (d < 20 && (!best || d < best.d)) best = { d, kind: 'diag', i: i + '-' + j }; }
  }
  return best;
}
$('grab').addEventListener('click', () => { const sh = $('sheet'); setSheet(sh.classList.contains('big') ? 'small' : sh.classList.contains('small') ? (S.step === 4 ? 'mid' : '') : 'big'); });
$('back').addEventListener('click', () => { if (padT) return closePad(); if (S.step <= 0 || (S.step === 1 && S.mode === 'wall')) { S.step = -1; store(); return render(); } go(S.step - 1); });

function start(data) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('tile.current') || 'null'); } catch (e) {}
  S = { ...fresh(), ...(data && data.step != null ? data : saved || {}) };
  S.tile = { ...fresh().tile, ...S.tile }; S.mat = { ...fresh().mat, ...S.mat }; S.obs = S.obs || []; S.done = S.done || {}; if (Array.isArray(S.diags)) { const o = {}; S.diags.forEach((v, k) => { if (num(v)) o['0-' + (k + 2)] = v; }); S.diags = o; } S.diags = S.diags || {};
  const hot = !!(data && data.step != null);
  rebuildRoom(); if (S.step >= 3) computeLayout();
  if (!canGo(S.step)) S.step = 0;
  if (!hot && S.step >= 0) { S.lastStep = S.step; S.step = -1; }
  render();
}
window.appBack = () => { if (padT) { closePad(); return true; } if (S.step >= 0) { $('back').click(); return true; } return false; };
window.claude?.hot?.snapshot?.(() => S);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
