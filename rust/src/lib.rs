// Made by Farbod Yekta.
//! Equilibrium thrust-line solver for pointed Gothic, semicircular and catenary masonry arches.
//! The funicular line is built from the crown toward each springing; the crown thrust and
//! crown position are searched for a line contained within the masonry.

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ArchType { Gothic, Roman, Catenary }

#[derive(Clone, Copy, Debug)]
pub struct ArchParams {
    pub kind: ArchType,
    pub span: f64,
    pub rise_ratio: f64,
    pub thickness: f64,
    pub voussoirs: usize,
    pub depth: f64,
    pub density: f64,
}

#[derive(Clone, Copy, Debug)]
struct Pt { x: f64, y: f64 }

const G: f64 = 9.80665;

fn centre(p: &ArchParams, u: f64) -> Pt {
    let l = p.span + p.thickness;
    match p.kind {
        ArchType::Roman => {
            let r = l / 2.0;
            let a = std::f64::consts::PI * (1.0 - u);
            Pt { x: r * a.cos(), y: r * a.sin() }
        }
        ArchType::Catenary => {
            let rise = p.rise_ratio * p.span;
            let (mut lo, mut hi) = (0.01f64, 1e4f64);
            for _ in 0..200 {
                let mid = (lo * hi).sqrt();
                if mid * ((l / (2.0 * mid)).cosh() - 1.0) - rise > 0.0 { lo = mid; } else { hi = mid; }
            }
            let a = (lo * hi).sqrt();
            let x = -l / 2.0 + u * l;
            Pt { x, y: a * ((l / (2.0 * a)).cosh() - (x / a).cosh()) }
        }
        ArchType::Gothic => {
            let rise = p.rise_ratio * p.span;
            let c = (rise * rise - l * l / 4.0) / l;
            let r = c + l / 2.0;
            if u <= 0.5 {
                let a0 = std::f64::consts::PI;
                let a1 = rise.atan2(-c);
                let a = a0 + (a1 - a0) * (u / 0.5);
                Pt { x: c + r * a.cos(), y: r * a.sin() }
            } else {
                let m = centre(p, 1.0 - u);
                Pt { x: -m.x, y: m.y }
            }
        }
    }
}

struct Joint { c: Pt, nx: f64, ny: f64 }

fn joints(p: &ArchParams) -> Vec<Joint> {
    let n = 600;
    let mut pts = Vec::new();
    let mut s = vec![0.0];
    for i in 0..=n {
        pts.push(centre(p, i as f64 / n as f64));
        if i > 0 {
            let d = ((pts[i].x - pts[i - 1].x).powi(2) + (pts[i].y - pts[i - 1].y).powi(2)).sqrt();
            s.push(s[i - 1] + d);
        }
    }
    let total = *s.last().unwrap();
    let nv = p.voussoirs.max(3);
    (0..=nv).map(|k| {
        let target = total * k as f64 / nv as f64;
        let mut i = 1;
        while i < n && s[i] < target { i += 1; }
        let f = (target - s[i - 1]) / (s[i] - s[i - 1]).max(1e-12);
        let c = Pt { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f };
        let tx = pts[i].x - pts[i - 1].x;
        let ty = pts[i].y - pts[i - 1].y;
        let tl = (tx * tx + ty * ty).sqrt().max(1e-12);
        let (mut nx, mut ny) = (-ty / tl, tx / tl);
        if nx * c.x + ny * c.y < 0.0 { nx = -nx; ny = -ny; }
        Joint { c, nx, ny }
    }).collect()
}

struct Block { w: f64, cx: f64 }

fn blocks(p: &ArchParams, js: &[Joint]) -> Vec<Block> {
    let nv = js.len() - 1;
    let half = p.thickness / 2.0;
    (0..nv).map(|i| {
        let mut poly: Vec<Pt> = Vec::new();
        let m = 12;
        let at = |sf: f64, outer: bool| {
            // interpolate joint geometry
            let idx = sf * nv as f64;
            let k = (idx.floor() as usize).min(nv - 1);
            let f = idx - k as f64;
            let a = &js[k];
            let b = &js[k + 1];
            let c = Pt { x: a.c.x + (b.c.x - a.c.x) * f, y: a.c.y + (b.c.y - a.c.y) * f };
            let nx = a.nx + (b.nx - a.nx) * f;
            let ny = a.ny + (b.ny - a.ny) * f;
            let nl = (nx * nx + ny * ny).sqrt().max(1e-12);
            let sgn = if outer { 1.0 } else { -1.0 };
            Pt { x: c.x + sgn * nx / nl * half, y: c.y + sgn * ny / nl * half }
        };
        for k in 0..=m { poly.push(at((i as f64 + k as f64 / m as f64) / nv as f64, true)); }
        for k in (0..=m).rev() { poly.push(at((i as f64 + k as f64 / m as f64) / nv as f64, false)); }
        let mut area = 0.0;
        let mut cx = 0.0;
        for k in 0..poly.len() {
            let a = poly[k];
            let b = poly[(k + 1) % poly.len()];
            let cr = a.x * b.y - b.x * a.y;
            area += cr;
            cx += (a.x + b.x) * cr;
        }
        area /= 2.0;
        cx /= 6.0 * area;
        Block { w: area.abs() * p.depth * p.density * G, cx }
    }).collect()
}

/// March from the crown to one side. Returns (joint index, eccentricity ratio) pairs and the end point.
fn march(p: &ArchParams, js: &[Joint], bs: &[Block], dir: i32, h0: f64, y0: f64) -> Vec<(usize, f64)> {
    let nv = js.len() - 1;
    let mut out = Vec::new();
    let mut cur = Pt { x: 0.0, y: y0 };
    let mut v = 0.0;
    let mut stations: Vec<(Option<usize>, usize)> = Vec::new(); // (joint, block before)
    if nv % 2 == 1 {
        let cb = (nv - 1) / 2;
        let mut j = if dir < 0 { cb as i64 } else { cb as i64 + 1 };
        let mut prev = cb;
        let mut first = true;
        while j >= 0 && (j as usize) <= nv {
            stations.push((Some(j as usize), if first { cb } else { prev }));
            prev = if dir < 0 { (j - 1).max(0) as usize } else { (j as usize).min(nv - 1) };
            first = false;
            j += dir as i64;
        }
    } else {
        let cj = nv / 2;
        let mut j = cj as i64 + dir as i64;
        let mut prev: Option<usize> = None;
        while j >= 0 && (j as usize) <= nv {
            let nb = if dir < 0 { j as usize } else { j as usize - 1 };
            stations.push((Some(j as usize), prev.unwrap_or(nb)));
            prev = Some(if dir < 0 { (j - 1).max(0) as usize } else { (j as usize).min(nv - 1) });
            j += dir as i64;
        }
    }
    for (idx, (joint, bidx)) in stations.iter().enumerate() {
        let ji = joint.unwrap();
        let b = &bs[*bidx];
        let weight = if nv % 2 == 1 && idx == 0 { b.w / 2.0 } else { b.w };
        let xc = if nv % 2 == 1 && idx == 0 { b.cx } else { b.cx };
        let sx = js[ji].c.x;
        let d = dir as f64;
        let c_between = (xc - cur.x) * d >= -1e-9 && (sx - xc) * d >= -1e-9;
        let y;
        if c_between {
            let yc = cur.y - (v / h0) * (xc - cur.x).abs();
            v += weight;
            y = yc - (v / h0) * (sx - xc).abs();
        } else {
            y = cur.y - (v / h0) * (sx - cur.x).abs();
            v += weight;
        }
        cur = Pt { x: sx, y };
        let jn = &js[ji];
        let half = p.thickness / 2.0;
        let e = ((cur.x - jn.c.x) * jn.nx + (cur.y - jn.c.y) * jn.ny) / half;
        out.push((ji, e));
    }
    out
}

pub struct Result {
    pub stable: bool,
    pub crown_thrust_n: f64,
    pub min_thrust_n: Option<f64>,
    pub max_thrust_n: Option<f64>,
    pub max_eccentricity: f64,
    pub total_weight_n: f64,
}

fn scan(p: &ArchParams) -> (Option<(f64, f64)>, Option<f64>, Option<f64>, f64) {
    let js = joints(p);
    let bs = blocks(p, &js);
    let w: f64 = bs.iter().map(|b| b.w).sum();
    let nv = js.len() - 1;
    let crown_y = centre(p, 0.5).y;
    let mut best: Option<(f64, f64)> = None;
    let mut best_viol = f64::INFINITY;
    let mut min_ok: Option<f64> = None;
    let mut max_ok: Option<f64> = None;
    for i in 0..=90 {
        let h = w * 0.005 * 400f64.powf(i as f64 / 90.0);
        let mut any = false;
        for k in 0..=30 {
            let f = -1.0 + 2.0 * k as f64 / 30.0;
            let y0 = crown_y + f * p.thickness / 2.0;
            let mut ecc = march(p, &js, &bs, -1, h, y0);
            ecc.extend(march(p, &js, &bs, 1, h, y0));
            if nv % 2 == 0 {
                let j = &js[nv / 2];
                ecc.push((nv / 2, ((j.c.x - j.c.x) * j.nx + (y0 - j.c.y) * j.ny) / (p.thickness / 2.0)));
            }
            let viol = ecc.iter().map(|e| e.1.abs() - 1.0).fold(f64::NEG_INFINITY, f64::max);
            if viol < best_viol { best_viol = viol; best = Some((h, y0)); }
            if viol <= 1e-6 { any = true; }
        }
        if any { if min_ok.is_none() { min_ok = Some(h); } max_ok = Some(h); }
    }
    let _ = best;
    (best, min_ok, max_ok, best_viol)
}

pub fn analyze(p: &ArchParams) -> Result {
    let js = joints(p);
    let bs = blocks(p, &js);
    let (best, min, max, viol) = scan(p);
    let h = best.map(|b| b.0).unwrap_or(0.0);
    Result {
        stable: min.is_some(),
        crown_thrust_n: h,
        min_thrust_n: min,
        max_thrust_n: max,
        max_eccentricity: viol + 1.0,
        total_weight_n: bs.iter().map(|b| b.w).sum(),
    }
}

pub fn to_json(p: &ArchParams, r: &Result) -> String {
    let kind = match p.kind { ArchType::Gothic => "gothic", ArchType::Roman => "roman", ArchType::Catenary => "catenary" };
    let opt = |v: Option<f64>| v.map(|x| format!("{:.2}", x)).unwrap_or("null".into());
    format!(
        "{{\"arch\":\"{}\",\"span_m\":{},\"thickness_m\":{},\"voussoirs\":{},\"stable\":{},\"crown_thrust_N\":{:.2},\"min_thrust_N\":{},\"max_thrust_N\":{},\"max_eccentricity_ratio\":{:.4},\"total_weight_N\":{:.2}}}",
        kind, p.span, p.thickness, p.voussoirs, r.stable, r.crown_thrust_n, opt(r.min_thrust_n), opt(r.max_thrust_n), r.max_eccentricity, r.total_weight_n
    )
}
