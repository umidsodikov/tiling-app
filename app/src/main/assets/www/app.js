{
const $ = id => document.getElementById(id);
const cv = $('cv'), mainCtx = cv.getContext('2d'), stage = $('stage'), panel = $('panel'), hint = $('hint');
let ctx = mainCtx;
const STEPS = ['1 Помещение', '2 Замеры', '3 Плитка', '4 Раскладка', '5 Подрезки'];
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
const OBS = { floor: [['rect', 'Колонна / короб'], ['rect', 'Ванна / поддон'], ['circle', 'Труба']], wall: [['rect', 'Окно'], ['rect', 'Дверь'], ['rect', 'Розетка'], ['circle', 'Труба']] };
const dark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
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
const fresh = () => ({ step: 0, mode: 'floor', sketch: null, sides: [], diags: [], obs: [], tile: { shape: 'square', w: 600, h: 300, gap: 2, parquet: false, offset: 0.5, custom: null }, grid: null, name: '', sel: null, id: null,
  mat: { reserve: 10, perBox: 4, boxPrice: '', glueRate: 5, glueBag: 25, gluePrice: '', thick: 9, groutPack: 2, groutPrice: '' } });
let stroke = null, tStroke = null, room = null, roomInfo = null, res = null, view = null, drag = null, showProjects = false;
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
  const diags = Array.from({ length: Math.max(0, n - 3) }, (_, k) => { const v = num(S.diags[k]); return v ? v * 10 : null; });
  roomInfo = Geo.buildRoom(S.sketch, sides.map(v => v * 10), diags);
  room = roomInfo.poly;
  if (Geo.area(room) === 0) room = null;
}
function obsPolys() {
  if (!room) return [];
  const dir = Math.sign(Geo.centroid(room).y) || 1, H = S.mode === 'wall' ? room[2].y : 0;
  return S.obs.map(o => {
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
  if (!room || !tileValid()) return;
  if (!S.grid) resetGrid('corner');
  try { res = Geo.layout(room, effTile(), S.grid, obsPolys()); } catch (e) { console.error(e); }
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
  ctx = mainCtx;
  const r = size(), W = r.width, H = r.height;
  ctx.clearRect(0, 0, W, H);
  const ink = css('--ink'), cob = '#1240e0', mut = css('--mut');
  ctx.lineJoin = 'round';
  if (S.step === 0) {
    if (S.mode === 'wall') { hint.textContent = 'Стена — прямоугольник. Размеры на следующем шаге'; view = fit(S.sketch, W, H); drawRoomOutline(S.sketch, null, cob, ink); return; }
    hint.textContent = S.sketch ? 'Форма выпрямлена. Можно нарисовать заново.' : 'Нарисуйте форму комнаты пальцем одной линией';
    if (stroke) {
      ctx.strokeStyle = cob; ctx.lineWidth = 3; ctx.beginPath();
      stroke.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
    } else if (S.sketch) { view = fit(S.sketch, W, H); drawRoomOutline(S.sketch, null, cob, ink); }
    return;
  }
  if (S.step === 1) {
    hint.textContent = room ? 'Форма по вашим замерам' : S.mode === 'wall' ? 'Введите ширину и высоту стены' : 'Введите длины всех стен';
    const poly = room || S.sketch; if (!poly) return;
    view = fit(poly, W, H);
    const n = poly.length;
    if (S.mode === 'floor') {
      ctx.setLineDash([6, 5]); ctx.strokeStyle = mut; ctx.lineWidth = 1;
      for (let k = 2; k < n - 1; k++) { const a = sc(poly[0]), b = sc(poly[k]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    drawRoomOutline(poly, room ? (S.mode === 'wall' ? [S.sides[0], S.sides[1], S.sides[0], S.sides[1]] : S.sides) : null, cob, ink);
    obsPolys().forEach(hatch);
    return;
  }
  if (S.step === 2) {
    hint.textContent = 'Образец плитки';
    if (!tileValid()) return;
    const t = effTile(), span = Math.max(t.w, t.h || 0) * 3.2;
    const box = [{ x: 0, y: 0 }, { x: span, y: 0 }, { x: span, y: span * H / W }, { x: 0, y: span * H / W }];
    view = fit(box, W, H, 10);
    const tiles = Geo.tileShapes(t).gen(Geo.bbox(box));
    ctx.fillStyle = mut; ctx.fillRect(0, 0, W, H);
    tiles.forEach(tl => { path(tl.p); ctx.fillStyle = tl.k ? '#c9d4ff' : css('--bg'); ctx.fill(); ctx.strokeStyle = cob; ctx.lineWidth = 1; ctx.stroke(); });
    return;
  }
  if (!room || !res) { hint.textContent = 'Сначала заполните замеры и плитку'; return; }
  hint.textContent = S.step === 3 ? 'Двигайте сетку пальцем. Поворот — ползунком ниже' : 'Нажмите на номер, чтобы увидеть размеры';
  view = fit(room, W, H);
  drawScene(S.step === 4);
}
function drawScene(numbers) {
  const ink = css('--ink'), cob = '#1240e0', acc = '#f05a1a';
  path(room); ctx.fillStyle = css('--bg'); ctx.fill();
  ctx.save(); path(room); ctx.clip();
  ctx.fillStyle = 'rgba(120,130,150,.45)'; ctx.fillRect(-1e5, -1e5, 2e5, 2e5);
  res.full.forEach(tl => { path(tl.p); ctx.fillStyle = tl.k ? 'rgba(18,64,224,.30)' : 'rgba(18,64,224,.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(18,64,224,.5)'; ctx.lineWidth = 1; ctx.stroke(); });
  res.cuts.forEach(c => {
    ctx.beginPath(); path(c.world, true); c.holesWorld.forEach(h => path(h, true));
    ctx.fillStyle = numbers && S.sel === c.n ? 'rgba(240,90,26,.6)' : 'rgba(240,90,26,.25)'; ctx.fill('evenodd'); ctx.strokeStyle = acc; ctx.lineWidth = 1; ctx.stroke();
  });
  ctx.restore();
  obsPolys().forEach(hatch);
  ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(240,90,26,.45)'; ctx.lineWidth = 1;
  res.cuts.forEach(c => { path(c.tileWorld); ctx.stroke(); }); ctx.setLineDash([]);
  path(room); ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke();
  room.forEach((p, i) => { const q = sc(p); label(letter(i), q.x, q.y, ink, true); });
  const o = sc({ x: S.grid.ox, y: S.grid.oy });
  ctx.strokeStyle = cob; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, 7, 0, 7); ctx.moveTo(o.x - 12, o.y); ctx.lineTo(o.x + 12, o.y); ctx.moveTo(o.x, o.y - 12); ctx.lineTo(o.x, o.y + 12); ctx.stroke();
  if (numbers) {
    const fs = Math.max(10, Math.min(16, view.s * Math.sqrt(res.tileArea) * 0.35));
    res.cuts.forEach(c => {
      const q = sc(c.c);
      ctx.font = `600 ${fs}px Inter,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(c.n).width + 6;
      ctx.fillStyle = S.sel === c.n ? acc : 'rgba(255,255,255,.92)'; ctx.fillRect(q.x - w / 2, q.y - fs / 2 - 2, w, fs + 4);
      ctx.fillStyle = S.sel === c.n ? '#fff' : '#111'; ctx.fillText(c.n, q.x, q.y);
    });
  }
}
function label(t, x, y, color, bold) {
  ctx.font = `${bold ? 600 : 500} 13px Inter,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(t).width + 8;
  ctx.fillStyle = css('--bg'); ctx.fillRect(x - w / 2, y - 10, w, 20);
  ctx.fillStyle = color; ctx.fillText(t, x, y);
}
function drawRoomOutline(poly, sides, cob, ink) {
  path(poly); ctx.fillStyle = 'rgba(18,64,224,.08)'; ctx.fill(); ctx.strokeStyle = cob; ctx.lineWidth = 3; ctx.stroke();
  const c = sc(Geo.centroid(poly));
  poly.forEach((p, i) => {
    const a = sc(p), b = sc(poly[(i + 1) % poly.length]), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const d = Math.hypot(a.x - c.x, a.y - c.y) || 1;
    label(letter(i), a.x + (a.x - c.x) / d * 16, a.y + (a.y - c.y) / d * 16, ink, true);
    const t = letter(i) + letter((i + 1) % poly.length) + (sides && num(sides[i]) ? ' ' + fmt(num(sides[i])) + ' см' : '');
    label(t, m.x, m.y, cob, false);
  });
}

// ---------- касания ----------
stage.addEventListener('pointerdown', e => {
  const r = stage.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
  if (S.step === 0 && S.mode === 'floor') { stroke = [p]; stage.setPointerCapture(e.pointerId); draw(); }
  else if (S.step === 3 && res) { drag = { p, g: { ...S.grid } }; stage.setPointerCapture(e.pointerId); }
  else if (S.step === 4 && res) {
    const m = unsc(p), hit = res.cuts.find(c => inside(m, c.world));
    S.sel = hit ? hit.n : null; draw(); markSel(true);
  }
});
let raf = 0;
stage.addEventListener('pointermove', e => {
  const r = stage.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
  if (stroke) { stroke.push(p); draw(); }
  else if (drag) {
    S.grid = { ...drag.g, ox: drag.g.ox + (p.x - drag.p.x) / view.s, oy: drag.g.oy + (p.y - drag.p.y) / view.s };
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; computeLayout(); draw(); updateStats(); });
  }
});
const up = () => {
  if (stroke) {
    const poly = Geo.sketchToPolygon(stroke); stroke = null;
    if (!poly) toast('Не получилось. Нарисуйте замкнутый контур побольше');
    else setSketch(poly);
    render();
  }
  if (drag) { drag = null; computeLayout(); store(); render(); }
};
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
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
  S.sketch = poly; S.sides = []; S.diags = []; S.grid = null; S.sel = null;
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
  $('tabs').innerHTML = STEPS.map((t, i) => `<button type="button" data-step="${i}" class="${i === S.step && !showProjects ? 'on' : ''}" ${canGo(i) ? '' : 'disabled'}>${t}</button>`).join('');
  panel.innerHTML = showProjects ? projectsPanel() : [drawPanel, measurePanel, tilePanel, layoutPanel, resultPanel][S.step]();
  draw();
  if (S.step === 2 && !showProjects) bindTileCanvas();
  if (S.step === 4) markSel(false);
}
function canGo(i) { if (i === 0) return true; if (i === 1) return !!S.sketch; if (i === 2) return !!room; return !!room && tileValid(); }
function go(i) { if (!canGo(i)) return; S.step = i; showProjects = false; if (i >= 3) computeLayout(); store(); render(); }

function drawPanel() {
  const wall = S.mode === 'wall';
  return `<h2>Что облицовываем</h2>
  <div class="row"><button type="button" data-mode="floor" class="${wall ? '' : 'pri'}">Пол</button><button type="button" data-mode="wall" class="${wall ? 'pri' : ''}">Стена</button></div>
  ${wall ? `<p>Стена считается прямоугольником. Окна, двери и розетки добавите на следующем шаге.</p>` : `
  <p>Нарисуйте пальцем контур комнаты одной линией. Программа выпрямит линии и углы.</p>
  <div class="row"><button type="button" data-act="preset-rect">Прямоугольник</button><button type="button" data-act="preset-l">Г-образная</button><button type="button" data-act="clear">Очистить</button></div>
  ${S.sketch ? `<p class="small">Углов: ${S.sketch.length}. Стены: ${S.sketch.map((_, i) => letter(i) + letter((i + 1) % S.sketch.length)).join(', ')}.</p>` : ''}`}
  <div class="row"><button type="button" class="pri" data-go="1" ${S.sketch ? '' : 'disabled'}>Далее: замеры</button></div>`;
}
function measurePanel() {
  const n = S.sketch.length, wall = S.mode === 'wall';
  const sides = wall
    ? `<label>Ширина стены, см<input id="side0" inputmode="decimal" data-side="0" value="${esc(S.sides[0] ?? '')}" placeholder="0"></label><label>Высота, см<input id="side1" inputmode="decimal" data-side="1" value="${esc(S.sides[1] ?? '')}" placeholder="0"></label>`
    : S.sketch.map((_, i) => `<label>${letter(i)}${letter((i + 1) % n)}, см<input id="side${i}" inputmode="decimal" data-side="${i}" value="${esc(S.sides[i] ?? '')}" placeholder="0"></label>`).join('');
  const diags = wall ? '' : Array.from({ length: n - 3 }, (_, k) => `<label>${letter(0)}${letter(k + 2)}, см<input id="diag${k}" inputmode="decimal" data-diag="${k}" value="${esc(S.diags[k] ?? '')}" placeholder="не обяз."></label>`).join('');
  return `<h2>Замеры в сантиметрах</h2>
  ${wall ? '' : '<p class="small">Измерьте рулеткой каждую стену. Диагонали из угла A делают форму точной, как в реальности: без них углы берутся из рисунка.</p>'}
  <div class="grid2">${sides}</div>
  ${diags ? `<h2 style="margin-top:14px">Диагонали</h2><div class="grid2">${diags}</div>` : ''}
  <div id="mwarn">${measureWarn()}</div>
  <h2 style="margin-top:16px">${wall ? 'Окна, двери, розетки' : 'Препятствия'}</h2>
  <p class="small">${wall ? 'Отступ слева — от левого края стены (угол A), снизу — от пола.' : 'Отступ «вдоль» — от угла A по стене AB, «от стены» — от стены AB вглубь комнаты. Для трубы — до её края.'}</p>
  <div id="obsList">${S.obs.map(obsRow).join('')}</div>
  <div class="row">${OBS[S.mode].map(([t, nm], i) => `<button type="button" data-addobs="${i}">+ ${nm}</button>`).join('')}</div>
  <div class="row"><button type="button" class="pri" data-go="2" ${room ? '' : 'disabled'}>Далее: плитка</button></div>`;
}
function obsRow(o, i) {
  const wall = S.mode === 'wall', c = o.type === 'circle';
  const f = (k, l) => `<label>${l}<input id="ob${i}${k}" inputmode="decimal" data-ob="${i}" data-k="${k}" value="${esc(o[k] ?? '')}"></label>`;
  return `<div class="obs"><div class="obh"><b>${esc(o.name)}</b><button type="button" data-delobs="${i}">Убрать</button></div><div class="grid2">
  ${c ? f('w', 'Диаметр, см') : f('w', 'Ширина, см') + f('h', wall ? 'Высота, см' : 'Глубина, см')}
  ${f('x', wall ? 'Отступ слева, см' : 'Вдоль AB, см')}${f('y', wall ? 'Отступ снизу, см' : 'От стены AB, см')}</div></div>`;
}
function measureWarn() {
  if (!roomInfo) return '';
  const w = roomInfo.warnings.map(t => `<p class="warn">${esc(t)}</p>`);
  const hasD = S.diags.some(d => num(d));
  if (S.mode === 'floor' && !hasD && roomInfo.closure > 10 && S.sketch.length > 3) w.push(`<p class="warn">Стены не сходятся на ${fmt(roomInfo.closure / 10)} см по рисунку. Введите диагонали для точной формы.</p>`);
  if (room) w.push(`<p class="small">Площадь: ${fmt(Math.abs(Geo.area(room)) / 1e6)} м²</p>`);
  return w.join('');
}
function tilePanel() {
  const t = S.tile, sh = t.shape, two = ['rect', 'brick', 'herring', 'pyth'].includes(sh);
  const wl = { hex: 'Ширина (между сторонами), мм', tri: 'Сторона, мм', herring: 'Длина планки, мм', pyth: 'Большая плитка, мм', custom: 'Ширина плитки, мм', rect: 'Длина, мм', brick: 'Длина, мм' }[sh] || 'Сторона, мм';
  const hl = { herring: 'Ширина планки, мм', pyth: 'Малая плитка, мм' }[sh] || 'Ширина, мм';
  const offs = sh === 'brick' ? [[0.5, '1/2'], [1 / 3, '1/3'], [0.25, '1/4'], [0.2, '1/5']] : sh === 'custom' ? [[0, 'нет'], [0.5, '1/2']] : null;
  return `<h2>Плитка</h2>
  <div class="shapes">${SHAPES.map(([k, n, d]) => `<button type="button" data-shape="${k}" class="${sh === k ? 'on' : ''}"><svg viewBox="0 0 34 26"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2"/></svg>${n}</button>`).join('')}</div>
  ${sh === 'custom' ? `<p class="small" style="margin-top:10px">Нарисуйте контур одной плитки пальцем или выберите готовую.</p>
    <canvas id="tcv" style="position:static;height:170px;background:var(--zone);border-radius:8px;touch-action:none"></canvas>
    <div class="row"><button type="button" data-preset="heart">Сердечко</button><button type="button" data-preset="rhomb">Ромб</button><button type="button" data-preset="oct">Восьмиугольник</button></div>` : ''}
  <div class="grid2" style="margin-top:10px">
    <label>${wl}<input id="tw" inputmode="decimal" data-tile="w" value="${esc(t.w)}"></label>
    ${two ? `<label>${hl}<input id="th" inputmode="decimal" data-tile="h" value="${esc(t.h)}"></label>` : ''}
    <label>Крестик (шов), мм<input id="tg" inputmode="decimal" data-tile="gap" value="${esc(t.parquet ? 0 : t.gap)}" ${t.parquet ? 'disabled' : ''}></label>
  </div>
  ${offs ? `<p class="small" style="margin:10px 0 4px">Смещение рядов</p><div class="row">${offs.map(([v, l]) => `<button type="button" data-offset="${v}" class="${Math.abs((+t.offset) - v) < 1e-6 ? 'pri' : ''}">${l}</button>`).join('')}</div>` : ''}
  <label style="margin-top:10px;color:var(--ink);font-size:15px"><input type="checkbox" id="tp" data-tile="parquet" ${t.parquet ? 'checked' : ''}>Паркет / ламинат (без шва)</label>
  <div class="row"><button type="button" class="pri" data-go="3" ${tileValid() ? '' : 'disabled'}>Далее: наложить сетку</button></div>`;
}
function layoutPanel() {
  return `<h2>Положение сетки</h2>
  <div id="stats">${statsHtml()}</div>
  <div class="row"><button type="button" class="pri" data-act="auto">Автоподбор</button><button type="button" data-act="auto45">Автоподбор + поворот</button></div>
  <p class="small">Автоподбор сдвигает сетку так, чтобы подрезки были как можно шире и одинаковее.</p>
  <label>Поворот: <b id="rotv">${fmt(S.grid.rot)}°</b><input type="range" id="rot" min="-90" max="90" step="0.5" value="${S.grid.rot}"></label>
  <div class="row"><button type="button" data-rot="-15">↺ 15°</button><button type="button" data-rot="-0.5">↺ 0,5°</button><button type="button" data-rot="0.5">↻ 0,5°</button><button type="button" data-rot="15">↻ 15°</button></div>
  <div class="row"><button type="button" data-nudge="-1,0">←</button><button type="button" data-nudge="1,0">→</button><button type="button" data-nudge="0,-1">↑</button><button type="button" data-nudge="0,1">↓</button></div>
  <p class="small">Стрелки сдвигают на 5 мм. Синий крестик — начало сетки (угол первой плитки).</p>
  <div class="row"><button type="button" data-act="center">Плитка по центру</button><button type="button" data-act="corner">${S.mode === 'wall' ? 'От пола слева' : 'От угла A'}</button></div>
  <div class="row"><button type="button" class="pri" data-act="ok">ОК — посчитать подрезки</button></div>`;
}
function statsHtml() {
  if (!res) return '';
  const minW = res.cuts.length ? Math.min(...res.cuts.map(c => c.minW)) : 0;
  const o = Geo.originInfo(room, S.grid);
  return `<div class="stat"><div><b>${res.full.length}</b><span>целых</span></div><div><b>${res.counts.reduce((s, c) => s + c.cut, 0)}</b><span>подрезок</span></div><div><b class="${minW && minW < 30 ? 'warn' : ''}">${res.cuts.length ? Math.round(minW) : '—'}</b><span>самая узкая, мм</span></div></div>
  <p class="small">Начало сетки: от угла A ${Math.round(o.along)} мм вдоль стены AB и ${Math.round(o.off)} мм от неё.</p>`;
}
function updateStats() { const e = $('stats'); if (e) e.innerHTML = statsHtml(); const v = $('rotv'); if (v) v.textContent = fmt(S.grid.rot) + '°'; }
function resultPanel() {
  if (!res) return '<p>Нет данных</p>';
  const cutTiles = res.counts.reduce((s, c) => s + c.cut, 0), total = res.full.length + cutTiles;
  const m = S.mat;
  const mi = (k, l) => `<label>${l}<input id="m_${k}" inputmode="decimal" data-mat="${k}" value="${esc(m[k] ?? '')}"></label>`;
  return `<h2>Подрезки</h2>
  <div class="stat"><div><b>${total}</b><span>плиток нужно</span></div><div><b>${cutTiles}</b><span>из них резать</span></div><div><b>${fmt(res.roomArea / 1e6)}</b><span>м² укладки</span></div></div>
  <p class="small">Размеры в мм, плитка показана ровно, как вы её размечаете. Оранжевые стороны — линии реза.</p>
  <div class="row"><button type="button" class="pri" data-act="pdf">Скачать PDF</button><button type="button" data-act="copy">Скопировать список</button><button type="button" data-act="save">Сохранить проект</button></div>
  <div class="cuts">${res.cuts.map(cutCard).join('')}</div>
  <h2 style="margin-top:18px">Материалы</h2>
  <div class="grid2">${mi('reserve', 'Запас, %')}${mi('perBox', 'Плиток в коробке')}${mi('boxPrice', 'Цена коробки')}${mi('glueRate', 'Клей, кг/м²')}${mi('glueBag', 'Мешок клея, кг')}${mi('gluePrice', 'Цена мешка')}${mi('thick', 'Толщина плитки, мм')}${mi('groutPack', 'Упаковка затирки, кг')}${mi('groutPrice', 'Цена затирки')}</div>
  <div id="matout">${matHtml()}</div>`;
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
function cutCard(c) {
  const tile = c.tile, b = Geo.bbox(tile), pad = Math.max(b.w, b.h) * 0.28, fs = Math.max(b.w, b.h) * 0.12;
  const vb = `${b.x0 - pad} ${b.y0 - pad} ${b.w + 2 * pad} ${b.h + 2 * pad}`;
  const pc = Geo.centroid(c.shape);
  const pts = s => s.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  let edges = '', labels = '';
  c.shape.forEach((p, i) => {
    const q = c.shape[(i + 1) % c.shape.length], cut = !onTileEdge(tile, p, q), L = c.edges[i];
    edges += `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${cut ? '#f05a1a' : '#1240e0'}" stroke-width="${cut ? 3 : 1.5}" vector-effect="non-scaling-stroke"/>`;
    if (L < 3) return;
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, dx = m.x - pc.x, dy = m.y - pc.y, d = Math.hypot(dx, dy) || 1;
    labels += `<text x="${(m.x + dx / d * fs * 0.9).toFixed(1)}" y="${(m.y + dy / d * fs * 0.9).toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" fill="currentColor" font-weight="600">${Math.round(L)}</text>`;
  });
  const holes = c.holes.map(h => `<polygon points="${pts(h)}" fill="var(--bg)" stroke="#f05a1a" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('');
  const hinfo = c.holeInfo.map(h => `<p class="small">Отверстие ${Math.round(h.w)}×${Math.round(h.h)}: слева ${Math.round(h.left)}, сверху ${Math.round(h.top)}</p>`).join('');
  return `<div class="cut" id="cut${c.n}" data-cut="${c.n}"><h3>№${c.n}<span>${c.part ? 'часть ' + c.part + ', ' : ''}${Math.round(c.frac * 100)}%${res.kinds.length > 1 ? ', ' + res.kinds[c.k] : ''}</span></h3>
  <svg viewBox="${vb}"><polygon points="${pts(tile)}" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/><polygon points="${pts(c.shape)}" fill="rgba(240,90,26,.18)"/>${edges}${holes}${labels}</svg>${hinfo}</div>`;
}
function onTileEdge(tile, a, q) { return tile.some((t, i) => { const u = tile[(i + 1) % tile.length]; return lineDist(a, t, u) < 0.6 && lineDist(q, t, u) < 0.6; }); }
function lineDist(p, a, b) { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / L; }
function markSel(scroll) {
  document.querySelectorAll('.cut').forEach(e => e.classList.toggle('sel', +e.dataset.cut === S.sel));
  if (scroll && S.sel) $('cut' + S.sel)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function projectsPanel() {
  const local = projects();
  const cl = cloud ? cloud.map(d => `<div class="proj"><span>${esc(d.name || 'Без названия')} <span class="small">${esc(d.date || '')}</span></span><span><button type="button" data-copen="${esc(d.id)}">Открыть</button> <button type="button" data-cdel="${esc(d.id)}">Удалить</button></span></div>`).join('') || '<p class="small">В облаке пока пусто.</p>' : '';
  const status = cloud ? 'Проекты сохраняются в облаке и открываются на любом устройстве, где вы вошли в Claude.' : cloudState === 'wait' ? 'Подключаю облако…' : 'Облако недоступно здесь: проекты хранятся только в этом браузере.';
  return `<h2>Проекты</h2>
  <p class="small">${status}</p>
  <label>Название текущего<input id="pname" value="${esc(S.name)}" placeholder="Например, ванная"></label>
  <div class="row"><button type="button" class="pri" data-act="save">Сохранить текущий</button><button type="button" data-act="new">Новый проект</button></div>
  ${cloud ? `<h2 style="margin-top:14px">В облаке</h2>${cl}` : ''}
  <h2 style="margin-top:14px">На этом устройстве</h2>
  ${local.length ? local.map((x, i) => `<div class="proj"><span>${esc(x.name || 'Без названия')} <span class="small">${esc(x.date || '')}</span></span><span><button type="button" data-open="${i}">Открыть</button> <button type="button" data-del="${i}">Удалить</button></span></div>`).join('') : '<p class="small">Пока нет сохранённых проектов.</p>'}
  <div class="row"><button type="button" data-act="back">Назад</button></div>`;
}
function openState(st) { S = { ...fresh(), ...st }; S.tile = { ...fresh().tile, ...S.tile }; S.mat = { ...fresh().mat, ...S.mat }; S.obs = S.obs || []; showProjects = false; rebuildRoom(); computeLayout(); if (!canGo(S.step)) S.step = 0; store(); render(); toast('Проект открыт'); }

// ---------- облако ----------
(async () => {
  if (!window.claude?.use) { cloudState = 'off'; return; }
  try {
    claude.use('downloads').then(d => { dl = d; }).catch(() => {});
    const [d, u] = await Promise.all([claude.use('db'), claude.use('user')]);
    uid = u ? await u.id() : null;
    if (!d || !uid) { cloudState = 'off'; if (showProjects) render(); return; }
    db = d;
    db.collection('data/users/' + uid).onSnapshot(snap => {
      cloud = snap.docs.map(x => ({ id: x.id, ...x.data() })).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      cloudState = 'on'; if (showProjects) render();
    }, () => { cloudState = 'off'; cloud = null; if (showProjects) render(); });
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
  if (showProjects) render();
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
  forceLight = true; ctx = c2; const keep = view; view = fit(room, PW, 1000, 70); view.ty += 110;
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
  const b = e.target.closest('button,[data-cut]'); if (!b || b.id === 'btnProjects') return;
  const d = b.dataset;
  if (d.step) return go(+d.step);
  if (d.go) return go(+d.go);
  if (d.mode) {
    if (S.mode === d.mode) return;
    S.mode = d.mode; S.sides = []; S.diags = []; S.obs = []; S.grid = null;
    S.sketch = d.mode === 'wall' ? RECT.slice() : null; rebuildRoom(); store(); return render();
  }
  if (d.shape) { S.tile.shape = d.shape; if (d.shape === 'brick' && !(+S.tile.offset > 0)) S.tile.offset = 0.5; if (d.shape === 'custom') { S.tile.offset = 0; if (!S.tile.custom) S.tile.custom = PRESETS.heart; } S.grid = null; store(); return render(); }
  if (d.preset) return setCustom(PRESETS[d.preset]);
  if (d.offset) { S.tile.offset = +d.offset; store(); return render(); }
  if (d.addobs != null) { const [type, name] = OBS[S.mode][+d.addobs]; S.obs.push({ type, name, w: type === 'circle' ? 11 : name === 'Розетка' ? 7 : '', h: name === 'Розетка' ? 7 : '', x: '', y: '' }); store(); return render(); }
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
  if (a === 'clear') { S.sketch = null; S.sides = []; S.diags = []; room = null; store(); return render(); }
  if (a === 'preset-rect') { setSketch(RECT.slice()); return render(); }
  if (a === 'preset-l') { setSketch([{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 200 }, { x: 200, y: 200 }, { x: 200, y: 400 }, { x: 0, y: 400 }]); return render(); }
  if (a === 'center' || a === 'corner') { resetGrid(a); computeLayout(); store(); return render(); }
  if (a === 'auto' || a === 'auto45') {
    b.textContent = 'Подбираю…'; b.disabled = true;
    setTimeout(() => {
      const rots = a === 'auto' ? [S.grid.rot] : [0, 15, 30, 45, 60, 75, 90, -15, -30, -45, -60, -75];
      S.grid = Geo.autoFit(room, effTile(), S.grid, obsPolys(), rots);
      computeLayout(); store(); render(); toast('Готово: самая узкая подрезка ' + (res.cuts.length ? Math.round(Math.min(...res.cuts.map(c => c.minW))) : '—') + ' мм');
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
  if (a === 'new') { S = fresh(); room = null; res = null; showProjects = false; store(); return render(); }
  if (a === 'back') { showProjects = false; return render(); }
});
$('btnProjects').addEventListener('click', () => { showProjects = !showProjects; render(); });
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.side) { S.sides[+d.side] = t.value; rebuildRoom(); S.grid = null; }
  else if (d.diag) { S.diags[+d.diag] = t.value; rebuildRoom(); S.grid = null; }
  else if (d.ob != null) { S.obs[+d.ob][d.k] = t.value; }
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
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', draw);

function start(data) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('tile.current') || 'null'); } catch (e) {}
  S = { ...fresh(), ...(data && data.step != null ? data : saved || {}) };
  S.tile = { ...fresh().tile, ...S.tile }; S.mat = { ...fresh().mat, ...S.mat }; S.obs = S.obs || [];
  rebuildRoom(); if (S.step >= 3) computeLayout();
  if (!canGo(S.step)) S.step = 0;
  render();
}
window.claude?.hot?.snapshot?.(() => S);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
