// Made by Farbod Yekta.
// Gothic Vault & Masonry Thrust-Line Studio - interactive workbench.
import { DEFAULT_ARCH, analyze, geometry, kernLines } from './engine.js';
const $ = (id) => document.getElementById(id);
const pro = ClayFolksPro.init({ app: 'gothic-vault-thrust-studio', mount: '#pro-slot', freeLabel: 'Free Preview', onChange: () => applyGating() });
const isPro = () => !!pro.isUnlocked();
const state = { p: { ...DEFAULT_ARCH }, res: null, phase: 0 };
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); }
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function prep(c, cssHeight) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth || 600, h = cssHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
}
function recompute() {
    state.res = analyze(state.p);
    readouts();
}
function readouts() {
    const r = state.res;
    const st = $('r-state');
    if (!r.stable) {
        st.textContent = 'Collapse mechanism';
        st.className = 'bad';
    }
    else if (r.geometricFS < 1.5) {
        st.textContent = 'Stable · low margin';
        st.className = 'warn';
    }
    else {
        st.textContent = r.withinMiddleThird ? 'Stable · within middle third' : 'Stable · cracked joints';
        st.className = 'ok';
    }
    const fs = $('r-fs');
    fs.textContent = r.geometricFS.toFixed(2);
    fs.className = r.geometricFS >= 2 ? 'ok' : r.geometricFS >= 1 ? 'warn' : 'bad';
    $('r-h').textContent = (r.crownThrust / 1e3).toFixed(1) + ' kN';
    $('r-range').textContent = r.minThrust !== null && r.maxThrust !== null ? (r.minThrust / 1e3).toFixed(1) + '–' + (r.maxThrust / 1e3).toFixed(1) + ' kN' : 'none';
    $('r-spring').textContent = (r.springingThrust / 1e3).toFixed(1) + ' kN';
    $('r-ecc').textContent = r.maxEccentricityRatio.toFixed(2);
    $('r-butt').textContent = (r.buttressForce / 1e3).toFixed(1) + ' kN';
    $('r-weight').textContent = (r.totalWeight / 1e3).toFixed(1) + ' kN';
}
function blueprintBackground(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0b1a33');
    g.addColorStop(1, '#071226');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 16) {
        ctx.strokeStyle = x % 80 === 0 ? 'rgba(140,180,230,0.13)' : 'rgba(140,180,230,0.05)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    }
    for (let y = 0; y < h; y += 16) {
        ctx.strokeStyle = y % 80 === 0 ? 'rgba(140,180,230,0.13)' : 'rgba(140,180,230,0.05)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    }
}
function poly(ctx, pts, v, close = false) {
    ctx.beginPath();
    pts.forEach((q, i) => { const x = v.sx(q.x), y = v.sy(q.y); if (i === 0)
        ctx.moveTo(x, y);
    else
        ctx.lineTo(x, y); });
    if (close)
        ctx.closePath();
}
function drawArch() {
    const c = $('arch');
    const hgt = Math.max(420, Math.min(640, c.clientWidth * 0.66));
    c.style.height = hgt + 'px';
    const { ctx, w, h } = prep(c, hgt);
    blueprintBackground(ctx, w, h);
    const p = state.p, r = state.res;
    const xs = r.extrados.map((q) => q.x);
    const buttressW = p.span * 0.42;
    const minX = Math.min(...xs) - (p.buttress > 0 ? buttressW : p.span * 0.16);
    const maxX = Math.max(...xs) + (p.buttress > 0 ? buttressW : p.span * 0.16);
    const maxY = Math.max(...r.extrados.map((q) => q.y)) + p.thickness;
    const pad = 40;
    const scale = Math.min((w - 2 * pad) / (maxX - minX), (h - 90) / (maxY + p.span * 0.12));
    const ox = w / 2, oy = h - 58;
    const v = { sx: (x) => ox + x * scale, sy: (y) => oy - y * scale, scale };
    // ground and piers
    const springL = r.joints[0], springR = r.joints[r.joints.length - 1];
    const pierDepth = p.span * 0.1;
    ctx.fillStyle = 'rgba(190,205,225,0.10)';
    for (const s of [springL, springR]) {
        const x0 = Math.min(s.inner.x, s.outer.x), x1 = Math.max(s.inner.x, s.outer.x);
        ctx.fillRect(v.sx(x0), oy, (x1 - x0) * scale, pierDepth * scale);
        ctx.strokeStyle = 'rgba(200,215,235,0.55)';
        ctx.strokeRect(v.sx(x0), oy, (x1 - x0) * scale, pierDepth * scale);
        ctx.strokeStyle = 'rgba(200,215,235,0.25)';
        for (let yy = 0.25; yy < pierDepth; yy += p.thickness * 0.45) {
            ctx.beginPath();
            ctx.moveTo(v.sx(x0), oy + yy * scale);
            ctx.lineTo(v.sx(x1), oy + yy * scale);
            ctx.stroke();
        }
    }
    ctx.strokeStyle = '#c9d8ea';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, oy);
    ctx.lineTo(w, oy);
    ctx.stroke();
    // masonry ring with stone hatching
    const ring = [...r.extrados, ...[...r.intrados].reverse()];
    ctx.save();
    poly(ctx, ring, v, true);
    ctx.clip();
    ctx.fillStyle = 'rgba(214, 190, 140, 0.16)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(230, 210, 160, 0.16)';
    ctx.lineWidth = 1;
    for (let d = -h; d < w + h; d += 7) {
        ctx.beginPath();
        ctx.moveTo(d, 0);
        ctx.lineTo(d + h, h);
        ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#e8d7ad';
    ctx.lineWidth = 1.8;
    poly(ctx, r.extrados, v);
    ctx.stroke();
    poly(ctx, r.intrados, v);
    ctx.stroke();
    // voussoir joints
    ctx.strokeStyle = 'rgba(232, 215, 173, 0.75)';
    ctx.lineWidth = 1;
    r.joints.forEach((j, i) => {
        if (i === 0 || i === r.joints.length - 1)
            return;
        ctx.beginPath();
        ctx.moveTo(v.sx(j.inner.x), v.sy(j.inner.y));
        ctx.lineTo(v.sx(j.outer.x), v.sy(j.outer.y));
        ctx.stroke();
    });
    // centre line
    ctx.strokeStyle = 'rgba(160, 200, 240, 0.35)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1;
    poly(ctx, r.centreline, v);
    ctx.stroke();
    ctx.setLineDash([]);
    // kern
    const k = kernLines(p);
    ctx.strokeStyle = 'rgba(240, 214, 154, 0.85)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1.1;
    poly(ctx, k.inner, v);
    ctx.stroke();
    poly(ctx, k.outer, v);
    ctx.stroke();
    ctx.setLineDash([]);
    // flying buttresses
    if (p.buttress > 0) {
        for (const side of [-1, 1]) {
            const target = r.joints.reduce((best, j) => (Math.sign(j.c.x) === side && Math.abs(j.c.y / r.crownY - p.buttressLevel) < Math.abs(best.c.y / r.crownY - p.buttressLevel) ? j : best), side < 0 ? springL : springR);
            const ax = side < 0 ? Math.min(target.inner.x, target.outer.x) : Math.max(target.inner.x, target.outer.x);
            const ay = target.c.y;
            const px = ax + side * buttressW * 0.8;
            const pw = p.span * 0.09;
            // pier
            ctx.fillStyle = 'rgba(190,205,225,0.12)';
            ctx.strokeStyle = 'rgba(220,230,245,0.7)';
            ctx.fillRect(v.sx(side < 0 ? px - pw : px), oy, pw * scale, (ay * 0.92) * scale);
            ctx.strokeRect(v.sx(side < 0 ? px - pw : px), oy, pw * scale, (ay * 0.92) * scale);
            // flyer: inclined strut from pier top to arch
            const topX = side < 0 ? px : px;
            ctx.fillStyle = 'rgba(214,190,140,0.22)';
            ctx.beginPath();
            ctx.moveTo(v.sx(topX), v.sy(ay * 0.92));
            ctx.lineTo(v.sx(ax), v.sy(ay + p.thickness * 0.6));
            ctx.lineTo(v.sx(ax), v.sy(ay - p.thickness * 0.6));
            ctx.lineTo(v.sx(topX), v.sy(ay * 0.92 - p.thickness * 1.1));
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#e8d7ad';
            ctx.stroke();
            // pinnacle
            const pinX = side < 0 ? px - pw / 2 : px + pw / 2;
            ctx.fillStyle = 'rgba(230,210,160,0.35)';
            ctx.fillRect(v.sx(pinX - pw * 0.35), v.sy(ay * 0.92 + p.span * 0.12), pw * 0.7 * scale, p.span * 0.12 * scale);
            ctx.beginPath();
            ctx.moveTo(v.sx(pinX - pw * 0.35), v.sy(ay * 0.92 + p.span * 0.12));
            ctx.lineTo(v.sx(pinX), v.sy(ay * 0.92 + p.span * 0.2));
            ctx.lineTo(v.sx(pinX + pw * 0.35), v.sy(ay * 0.92 + p.span * 0.12));
            ctx.closePath();
            ctx.fill();
            // reaction arrow
            ctx.strokeStyle = '#8fb4d8';
            ctx.fillStyle = '#8fb4d8';
            ctx.lineWidth = 2;
            const y0 = v.sy(ay), xa = v.sx(ax + side * p.span * 0.16), xb = v.sx(ax);
            ctx.beginPath();
            ctx.moveTo(xa, y0);
            ctx.lineTo(xb, y0);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(xb, y0);
            ctx.lineTo(xb + side * 9, y0 - 5);
            ctx.lineTo(xb + side * 9, y0 + 5);
            ctx.closePath();
            ctx.fill();
        }
    }
    // thrust line with animated glow
    const glow = 0.6 + 0.4 * Math.sin(state.phase);
    ctx.save();
    ctx.shadowColor = 'rgba(255, 90, 78, ' + glow + ')';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = r.stable ? '#ff5a4e' : '#ff8a3d';
    ctx.lineWidth = 2.4;
    poly(ctx, r.thrustLine, v);
    ctx.stroke();
    ctx.restore();
    // pressure points on joints
    r.thrustLine.forEach((q) => { ctx.fillStyle = '#ffd2cc'; ctx.beginPath(); ctx.arc(v.sx(q.x), v.sy(q.y), 1.8, 0, Math.PI * 2); ctx.fill(); });
    // hinges
    if (!r.stable) {
        for (const hg of r.hinges) {
            const j = r.joints[hg.joint];
            const q = hg.side === 'extrados' ? j.outer : j.inner;
            ctx.strokeStyle = '#ef6b6b';
            ctx.fillStyle = 'rgba(239,107,107,0.35)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(v.sx(q.x), v.sy(q.y), 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
    }
    // springing reaction arrows
    ctx.strokeStyle = '#8fb4d8';
    ctx.fillStyle = '#8fb4d8';
    ctx.lineWidth = 1.6;
    for (const [s, side] of [[springL, -1], [springR, 1]]) {
        const x = v.sx(s.c.x), y = oy + pierDepth * scale * 0.5;
        ctx.beginPath();
        ctx.moveTo(x + side * 34, y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + side * 8, y - 4);
        ctx.lineTo(x + side * 8, y + 4);
        ctx.fill();
    }
    // dimension line for span
    const dimY = oy + pierDepth * scale + 18;
    ctx.strokeStyle = 'rgba(200,215,235,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(v.sx(-p.span / 2), dimY);
    ctx.lineTo(v.sx(p.span / 2), dimY);
    ctx.stroke();
    for (const x of [-p.span / 2, p.span / 2]) {
        ctx.beginPath();
        ctx.moveTo(v.sx(x) - 4, dimY + 4);
        ctx.lineTo(v.sx(x) + 4, dimY - 4);
        ctx.stroke();
    }
    ctx.fillStyle = '#c9d8ea';
    ctx.font = '12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('span ' + p.span.toFixed(2) + ' m', w / 2, dimY + 16);
    // title block
    ctx.fillStyle = 'rgba(5, 12, 26, 0.82)';
    ctx.fillRect(14, 14, 300, 78);
    ctx.strokeStyle = 'rgba(212,175,95,0.55)';
    ctx.strokeRect(14, 14, 300, 78);
    ctx.strokeRect(18, 18, 292, 70);
    ctx.fillStyle = '#f0d69a';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    const names = { gothic: 'Pointed Gothic arch', roman: 'Roman semicircular arch', catenary: 'Catenary arch' };
    ctx.fillText(names[p.type], 28, 36);
    ctx.fillStyle = '#b9c8da';
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.fillText('t = ' + p.thickness.toFixed(2) + ' m · ' + p.voussoirs + ' voussoirs · rise/span ' + (p.type === 'roman' ? '0.50' : p.riseRatio.toFixed(2)), 28, 54);
    ctx.fillText('FS = ' + r.geometricFS.toFixed(2) + ' · ' + (r.stable ? 'thrust line contained' : r.hinges.length + ' hinges detected'), 28, 72);
}
function drawEcc() {
    const c = $('ecc');
    const { ctx, w, h } = prep(c, 250);
    const r = state.res;
    const box = { x: 44, y: 12, w: w - 58, h: h - 42 };
    const lim = Math.max(1.2, Math.min(3, r.maxEccentricityRatio * 1.1));
    ctx.font = '11px Inter, system-ui, sans-serif';
    for (const val of [-1, -1 / 3, 0, 1 / 3, 1]) {
        if (Math.abs(val) > lim)
            continue;
        const y = box.y + box.h / 2 - (val / lim) * (box.h / 2);
        ctx.strokeStyle = Math.abs(val) === 1 ? 'rgba(239,107,107,0.7)' : Math.abs(Math.abs(val) - 1 / 3) < 0.01 ? 'rgba(240,214,154,0.7)' : 'rgba(140,180,230,0.15)';
        ctx.setLineDash(val === 0 ? [] : [4, 3]);
        ctx.beginPath();
        ctx.moveTo(box.x, y);
        ctx.lineTo(box.x + box.w, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#8b9cb0';
        ctx.textAlign = 'right';
        ctx.fillText(val.toFixed(2), box.x - 6, y + 4);
    }
    ctx.strokeStyle = 'rgba(160,200,240,0.45)';
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    const n = r.eccentricity.length;
    const bw = (box.w / n) * 0.66;
    r.eccentricity.forEach((e, i) => {
        const x = box.x + ((i + 0.5) / n) * box.w;
        const ec = Math.max(-lim, Math.min(lim, e));
        const y = box.y + box.h / 2 - (ec / lim) * (box.h / 2);
        const y0 = box.y + box.h / 2;
        ctx.fillStyle = Math.abs(e) > 1 ? '#ef6b6b' : Math.abs(e) > 1 / 3 ? '#f0b24a' : '#5fb8e6';
        ctx.fillRect(x - bw / 2, Math.min(y, y0), bw, Math.abs(y - y0));
    });
    ctx.fillStyle = '#8b9cb0';
    ctx.textAlign = 'center';
    ctx.fillText('joint (left springing → right springing)', box.x + box.w / 2, h - 4);
}
function drawPoly() {
    const c = $('poly');
    const { ctx, w, h } = prep(c, 250);
    blueprintBackground(ctx, w, h);
    const r = state.res;
    const blocks = r.blocks;
    const total = r.totalWeight;
    const H = r.crownThrust;
    const loadLen = h - 60;
    const s = loadLen / total; // px per N
    const x0 = 70;
    const top = 26;
    // vertical load line
    ctx.strokeStyle = '#e8d7ad';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(x0, top + loadLen);
    ctx.stroke();
    let y = top;
    blocks.forEach((b, i) => {
        const dy = b.weight * s;
        ctx.strokeStyle = i % 2 ? 'rgba(232,215,173,0.9)' : 'rgba(232,215,173,0.55)';
        ctx.beginPath();
        ctx.moveTo(x0 - 5, y);
        ctx.lineTo(x0 + 5, y);
        ctx.stroke();
        y += dy;
    });
    // pole
    const poleX = x0 + Math.min(H * s, w - x0 - 40);
    const poleY = top + loadLen / 2;
    ctx.fillStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.arc(poleX, poleY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9d8ea';
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('O', poleX + 6, poleY - 4);
    y = top;
    ctx.lineWidth = 1;
    const rays = [top];
    blocks.forEach((b) => { y += b.weight * s; rays.push(y); });
    rays.forEach((yy, i) => {
        ctx.strokeStyle = i === 0 || i === rays.length - 1 ? 'rgba(143,180,216,0.9)' : 'rgba(143,180,216,0.35)';
        ctx.beginPath();
        ctx.moveTo(poleX, poleY);
        ctx.lineTo(x0, yy);
        ctx.stroke();
    });
    // horizontal thrust indicator
    ctx.strokeStyle = '#ff5a4e';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x0, poleY);
    ctx.lineTo(poleX, poleY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffb3ac';
    ctx.textAlign = 'center';
    ctx.fillText('H = ' + (H / 1e3).toFixed(1) + ' kN', (x0 + poleX) / 2, poleY - 6);
    ctx.fillStyle = '#c9d8ea';
    ctx.textAlign = 'left';
    ctx.fillText('W = ' + (total / 1e3).toFixed(1) + ' kN', x0 + 10, top + loadLen + 18);
    ctx.fillText('Σ loads', x0 - 52, top + loadLen / 2);
}
function drawSweep() {
    const c = $('sweep');
    const { ctx, w, h } = prep(c, 170);
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, w, h);
    if (!isPro()) {
        ctx.fillStyle = '#8b9cb0';
        ctx.font = '12px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Buttress sensitivity sweep · Pro', w / 2, h / 2);
        return;
    }
    const pts = [];
    for (let b = 0; b <= 0.9001; b += 0.1)
        pts.push({ b, fs: analyze({ ...state.p, buttress: b }).geometricFS });
    const box = { x: 40, y: 10, w: w - 52, h: h - 36 };
    const ymax = Math.max(2, ...pts.map((q) => q.fs)) * 1.1;
    ctx.strokeStyle = 'rgba(160,200,240,0.4)';
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = '#f0d69a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    pts.forEach((q, i) => { const x = box.x + (q.b / 0.9) * box.w, y = box.y + box.h - (q.fs / ymax) * box.h; if (i === 0)
        ctx.moveTo(x, y);
    else
        ctx.lineTo(x, y); });
    ctx.stroke();
    const cx = box.x + (state.p.buttress / 0.9) * box.w;
    ctx.strokeStyle = '#ff5a4e';
    ctx.beginPath();
    ctx.moveTo(cx, box.y);
    ctx.lineTo(cx, box.y + box.h);
    ctx.stroke();
    ctx.fillStyle = '#8b9cb0';
    ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('buttress reaction share 0 → 90%  ·  FS', box.x + box.w / 2, h - 4);
}
function drawAll() { drawArch(); drawEcc(); drawPoly(); drawSweep(); }
let last = 0;
function frame(now) {
    if (now - last > 60) {
        state.phase = now / 700;
        drawArch();
        last = now;
    }
    requestAnimationFrame(frame);
}
function applyGating() {
    const locked = !isPro();
    document.querySelectorAll('[data-pro]').forEach((el) => {
        el.classList.toggle('pro-locked', locked);
        el.querySelectorAll('button').forEach((c) => { if (!c.classList.contains('pro-unlock-inline'))
            c.disabled = locked; });
    });
    if (locked && state.p.type === 'catenary')
        setType('gothic');
    document.querySelectorAll('#types button').forEach((b) => {
        if (b.dataset.type === 'catenary')
            b.textContent = locked ? 'Catenary · PRO' : 'Catenary';
    });
    if (state.res)
        drawSweep();
}
function setType(t) {
    state.p.type = t;
    document.querySelectorAll('#types button').forEach((b) => b.classList.toggle('active', b.dataset.type === t));
    $('rise').toggleAttribute('disabled', t === 'roman');
    recompute();
}
function bind(id, out, fn, fmt) {
    const el = $(id);
    el.addEventListener('input', () => { const v = parseFloat(el.value); fn(v); $(out).textContent = fmt(v); recompute(); });
}
function svgBlueprint() {
    const p = state.p, r = state.res;
    const S = 90, W = 1200, Hh = 900;
    const X = (x) => W / 2 + x * S, Y = (y) => Hh - 120 - y * S;
    const path = (pts) => pts.map((q, i) => (i ? 'L' : 'M') + X(q.x).toFixed(1) + ' ' + Y(q.y).toFixed(1)).join(' ');
    const k = kernLines(p);
    const joints = r.joints.slice(1, -1).map((j) => '<line x1="' + X(j.inner.x).toFixed(1) + '" y1="' + Y(j.inner.y).toFixed(1) + '" x2="' + X(j.outer.x).toFixed(1) + '" y2="' + Y(j.outer.y).toFixed(1) + '" stroke="#e8d7ad" stroke-width="1"/>').join('');
    return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Made by Farbod Yekta. -->\n' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + Hh + '" viewBox="0 0 ' + W + ' ' + Hh + '">' +
        '<rect width="100%" height="100%" fill="#0b1a33"/>' +
        '<path d="' + path(r.extrados) + '" fill="none" stroke="#e8d7ad" stroke-width="2"/>' +
        '<path d="' + path(r.intrados) + '" fill="none" stroke="#e8d7ad" stroke-width="2"/>' + joints +
        '<path d="' + path(k.inner) + '" fill="none" stroke="#f0d69a" stroke-dasharray="4 5"/>' +
        '<path d="' + path(k.outer) + '" fill="none" stroke="#f0d69a" stroke-dasharray="4 5"/>' +
        '<path d="' + path(r.thrustLine) + '" fill="none" stroke="#ff5a4e" stroke-width="2.5"/>' +
        '<line x1="40" y1="' + Y(0) + '" x2="' + (W - 40) + '" y2="' + Y(0) + '" stroke="#c9d8ea" stroke-width="2"/>' +
        '<text x="40" y="50" fill="#f0d69a" font-family="Georgia, serif" font-size="28">Gothic Vault &amp; Masonry Thrust-Line Studio</text>' +
        '<text x="40" y="80" fill="#c9d8ea" font-family="sans-serif" font-size="16">' + p.type + ' · span ' + p.span.toFixed(2) + ' m · t ' + p.thickness.toFixed(2) + ' m · ' + p.voussoirs + ' voussoirs · FS ' + r.geometricFS.toFixed(2) + ' · H ' + (r.crownThrust / 1e3).toFixed(1) + ' kN</text>' +
        '<text x="40" y="' + (Hh - 30) + '" fill="#8b9cb0" font-family="sans-serif" font-size="14">Copyright (c) 2026 ClayFolks</text></svg>';
}
function init() {
    bind('span', 'span-out', (v) => { state.p.span = v; }, (v) => v.toFixed(1));
    bind('rise', 'rise-out', (v) => { state.p.riseRatio = v; }, (v) => v.toFixed(2));
    bind('thick', 'thick-out', (v) => { state.p.thickness = v; }, (v) => v.toFixed(2));
    bind('vous', 'vous-out', (v) => { state.p.voussoirs = Math.round(v); }, (v) => String(Math.round(v)));
    bind('depth', 'depth-out', (v) => { state.p.depth = v; }, (v) => v.toFixed(1));
    bind('dens', 'dens-out', (v) => { state.p.density = v; }, (v) => v.toFixed(0));
    bind('butt', 'butt-out', (v) => { state.p.buttress = v / 100; }, (v) => v.toFixed(0) + '%');
    bind('blevel', 'blevel-out', (v) => { state.p.buttressLevel = v; }, (v) => v.toFixed(2));
    bind('surch', 'surch-out', (v) => { state.p.surcharge = v; }, (v) => v.toFixed(2));
    document.querySelectorAll('#types button').forEach((b) => b.addEventListener('click', () => {
        const t = b.dataset.type;
        if (t === 'catenary' && !pro.requirePro('Catenary arch geometry'))
            return;
        setType(t);
    }));
    $('min-thick').addEventListener('click', () => {
        if (!pro.requirePro('Minimum-thickness study'))
            return;
        let lo = 0.05, hi = state.p.thickness * 2;
        if (!analyze({ ...state.p, thickness: hi }).stable) {
            $('study-out').textContent = 'No stable thickness found in range.';
            return;
        }
        for (let i = 0; i < 24; i++) {
            const mid = (lo + hi) / 2;
            if (analyze({ ...state.p, thickness: mid }).stable)
                hi = mid;
            else
                lo = mid;
        }
        $('study-out').textContent = 'Minimum stable ring thickness ≈ ' + hi.toFixed(3) + ' m (current ' + state.p.thickness.toFixed(2) + ' m). Hinge report: ' + (state.res.stable ? 'no mechanism at current thickness.' : state.res.hinges.map((q) => 'joint ' + q.joint + ' at ' + q.side).join('; '));
    });
    $('export-svg').addEventListener('click', () => { if (!pro.requirePro('SVG blueprint export'))
        return; download(new Blob([svgBlueprint()], { type: 'image/svg+xml' }), 'masonry-thrust-line-blueprint.svg'); toast('SVG blueprint exported'); });
    $('export-json').addEventListener('click', () => {
        if (!pro.requirePro('JSON export'))
            return;
        const r = state.res;
        download(new Blob([JSON.stringify({ application: 'Gothic Vault & Masonry Thrust-Line Studio', publisher: 'ClayFolks', parameters: state.p, crownThrust_N: r.crownThrust, minThrust_N: r.minThrust, maxThrust_N: r.maxThrust, springingThrust_N: r.springingThrust, geometricFS: r.geometricFS, stable: r.stable, hinges: r.hinges, eccentricity: r.eccentricity, thrustLine: r.thrustLine, joints: r.joints }, null, 2)], { type: 'application/json' }), 'masonry-thrust-line.json');
        toast('JSON exported');
    });
    document.querySelectorAll('.pro-unlock-inline').forEach((b) => b.addEventListener('click', () => pro.open()));
    applyGating();
    recompute();
    drawAll();
    requestAnimationFrame(frame);
    window.addEventListener('resize', drawAll);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
        navigator.serviceWorker.register('sw.js').catch(() => undefined);
}
init();
void geometry;
