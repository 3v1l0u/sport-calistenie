// Lit une étiquette nutritionnelle sur une photo, entièrement sur l'appareil : la photo n'est envoyée nulle part.
// Trois étapes : repérer les lignes (det.onnx), les lire (rec.onnx), puis ranger les chiffres et vérifier que les calories tombent juste.
// Lecture de texte : repère les lignes, les redresse, les lit. Ne dépend que de deux fonctions det(x,h,w) et rec(x,n,w).
function Lecteur(det, rec, dict) {
  // Échantillon bilinéaire, ordre BGR attendu par les modèles
  function crop(im, W, H, ox, oy, ux, uy, vx, vy, w, h, out, off, S, mean, std) {
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var sx = ox + ux * (x + 0.5) + vx * (y + 0.5) - 0.5, sy = oy + uy * (x + 0.5) + vy * (y + 0.5) - 0.5;
      sx = Math.max(0, Math.min(W - 1.001, sx)); sy = Math.max(0, Math.min(H - 1.001, sy));
      var x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, p = (y0 * W + x0) * 4, q = p + W * 4;
      for (var c = 0; c < 3; c++) { var k = 2 - c; out[off + c * S.w * S.h + y * S.w + x] = (((im[p + k] * (1 - fx) + im[p + 4 + k] * fx) * (1 - fy) + (im[q + k] * (1 - fx) + im[q + 4 + k] * fx) * fy) / 255 - mean[c]) / std[c]; }
    }
  }
  function rect(pts) { // plus petit rectangle penché autour des points
    pts.sort(function(a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function half(l) { var h = []; l.forEach(function(p) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); }); h.pop(); return h; }
    var h = half(pts).concat(half(pts.slice().reverse())), best = null;
    h.forEach(function(p, i) {
      var q = h[(i + 1) % h.length], a = Math.atan2(q[1] - p[1], q[0] - p[0]); a -= Math.round(a / (Math.PI / 2)) * Math.PI / 2;
      var c = Math.cos(a), s = Math.sin(a), u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      h.forEach(function(r) { var u = r[0] * c + r[1] * s, v = r[1] * c - r[0] * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
      if (!best || (u1 - u0) * (v1 - v0) < best.w * best.h) { var cu = (u0 + u1) / 2, cv = (v0 + v1) / 2; best = { x: cu * c - cv * s, y: cu * s + cv * c, w: u1 - u0, h: v1 - v0, a: a }; }
    });
    return best;
  }
  async function boxes(im, W, H, size) {
    var k = Math.min(1, size / Math.max(W, H)), w = Math.max(32, Math.round(W * k / 32) * 32), h = Math.max(32, Math.round(H * k / 32) * 32), x = new Float32Array(3 * w * h);
    crop(im, W, H, 0, 0, W / w, 0, 0, H / h, w, h, x, 0, { w: w, h: h }, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
    var p = await det(x, h, w), seen = new Uint8Array(w * h), out = [], st = new Int32Array(w * h);
    for (var i = 0; i < w * h; i++) {
      if (seen[i] || p[i] <= 0.3) continue;
      var n = 1, sum = 0, pts = [], m = 0; st[0] = i; seen[i] = 1;
      for (var j = 0; j < n; j++) {
        var c = st[j], cx = c % w, cy = (c / w) | 0, edge = 0; sum += p[c]; m++;
        for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) { var X = cx + dx, Y = cy + dy, z = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h) { edge = 1; continue; } if (p[z] <= 0.3) { edge = 1; continue; } if (!seen[z]) { seen[z] = 1; st[n++] = z; } }
        if (edge) pts.push([cx, cy], [cx + 1, cy], [cx, cy + 1], [cx + 1, cy + 1]);
      }
      if (m < 12 || sum / m < 0.5) continue;
      var r = rect(pts); if (Math.min(r.w, r.h) < 3) continue;
      var d = r.w * r.h * 1.5 / (2 * (r.w + r.h)); r.w += 2 * d; r.h += 2 * d; r.w += 0.25 * r.h; // un peu de marge : sinon le 1 de « 13 » saute
      r.x *= W / w; r.y *= H / h; r.w *= W / w; r.h *= H / h; out.push(r);
    }
    return out;
  }
  // assez(l) : appelé après les zones courtes, qui portent presque toujours tout le tableau. S'il répond oui, on s'arrête là.
  async function read(im, W, H, l, assez) {
    // Très longues lignes (étiquettes en vingt langues) : on ne lit que les deux bouts, le nom au début et la valeur à la fin
    l = l.reduce(function(o, b) {
      if (b.w < b.h * 16) { o.push(b); return o; }
      [-1, 1].forEach(function(z) { var w = b.h * 9, d = z * (b.w - w) / 2; o.push({ x: b.x + Math.cos(b.a) * d, y: b.y + Math.sin(b.a) * d, w: w, h: b.h, a: b.a }); });
      return o;
    }, []);
    var order = l.map(function(b, i) { return i; }).sort(function(a, b) { return l[a].w / l[a].h - l[b].w / l[b].h; }), at = 0;
    var tested = !assez;
    while (at < order.length) {
      if (!tested && l[order[at]].w / l[order[at]].h > 8) { tested = true; if (assez(l.filter(good))) break; }
      var g = order.slice(at, at + 6), cw = g.map(function(i) { return Math.max(16, Math.min(2400, Math.round(48 * l[i].w / l[i].h))); }), w = Math.max(320, Math.ceil(Math.max.apply(0, cw) / 32) * 32), x = new Float32Array(g.length * 3 * 48 * w);
      if (w > 960) { g = g.slice(0, 1); cw = cw.slice(0, 1); w = Math.max(320, Math.ceil(cw[0] / 32) * 32); x = new Float32Array(3 * 48 * w); }
      at += g.length;
      g.forEach(function(i, n) { var b = l[i], c = Math.cos(b.a), s = Math.sin(b.a), kx = b.w / cw[n], ky = b.h / 48; crop(im, W, H, b.x - c * b.w / 2 + s * b.h / 2, b.y - s * b.w / 2 - c * b.h / 2, c * kx, s * kx, -s * ky, c * ky, cw[n], 48, x, n * 3 * 48 * w, { w: w, h: 48 }, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]); });
      var r = await rec(x, g.length, w), T = r.dims[1], C = r.dims[2];
      g.forEach(function(i, n) {
        var last = 0, t = '', pos = [], sc = 0;
        for (var k = 0; k < T; k++) { var o = (n * T + k) * C, m = 0; for (var q = 1; q < C; q++) if (r.data[o + q] > r.data[o + m]) m = q; if (m && m !== last) { var ch = m <= dict.length ? dict[m - 1] : ' '; t += ch; for (var e = 0; e < ch.length; e++) pos.push((k + 0.5) / T * w / cw[n]); sc += r.data[o + m]; } last = m; }
        l[i].t = t; l[i].pos = pos; l[i].s = t ? sc / t.length : 0;
      });
    }
    return l.filter(good);
  }
  function good(b) { return b.t && b.s > 0.5; }
  return { boxes: boxes, read: read };
}

// Range ce qui a été lu : kcal, protéines, glucides, lipides pour 100 g. Rend null si rien de crédible.
function Valeurs(l) {
  if (l.length < 4) return null;
  var A = l.slice().sort(function(a, b) { return a.a - b.a; }), wt = 0, half = 0, ang = 0, i;
  l.forEach(function(b) { if (b.w > 2 * b.h) half += b.w / 2; });
  for (i = 0; i < A.length; i++) if (A[i].w > 2 * A[i].h) { wt += A[i].w; if (wt >= half) { ang = A[i].a; break; } }
  var LAB = [['s', /satur/], ['f', /mati[eo]res? ?gras|graisses|lipid|\bfat\b|grassi|\bfett\b/], ['u', /sucre|sugar|zucch|zucker/], ['c', /gluc[il]d|carbohyd|kohlenh|carboid/], ['b', /fibre|ballast/], ['p', /prot[ea]|eiwei/], ['z', /\bsel\b|\bsalt\b/], ['e', /energ/]];
  var lines = [], nums = [], labs = [], heads = [], hs = l.map(function(b) { return b.h; }).sort(function(a, b) { return a - b; }), H = hs[hs.length >> 1];
  l.forEach(function(b) {
    var t = b.t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), c = Math.cos(b.a), s = Math.sin(b.a), pos = b.t.length === t.length ? b.pos : null;
    t = t.replace(/(^| )g-[a-z0-9]?(?= ?\d)| g(?=\d)/g, function(m) { return m.replace(/./g, ' '); }); // étiquettes multilingues : l'unité « g-г » vient avant le chiffre
    lines.push({ o: at(0, 1), t: t });
    function at(k, n) { var p = pos ? (pos[k] + pos[Math.min(pos.length - 1, k + n - 1)]) / 2 : (k + n / 2) / t.length, d = (p - 0.5) * b.w, x = b.x + c * d, y = b.y + s * d; return { x: x * Math.cos(ang) + y * Math.sin(ang), y: y * Math.cos(ang) - x * Math.sin(ang), a: b.a - ang }; }
    var m = t.match(/(pour|per|par) ?100|100 ?(g|ml)/); if (m && t.length < 14) heads.push(at(m.index, m[0].length));
    LAB.forEach(function(L) { var q = t.match(L[1]); if (q) { var o = at(q.index, q[0].length); o.k = L[0]; labs.push(o); } });
    var re = /(^|[^a-z0-9.,])(<?\s?)([0-9oO]{1,4}(?:[.,] ?[0-9oO]{1,2})?)[.,]?\s*(kj|kca|kal|g|q|mg|%|ml)?(?![0-9]|-[a-z])/g, r;
    while ((r = re.exec(t))) {
      if (/^o+$/.test(r[3]) && !r[4]) continue;
      if (/^\D*100/.test(r[0]) && (t.length < 14 || /pour|nutri/.test(t))) continue;
      var o = at(r.index + r[1].length, r[0].length - r[1].length), v = r[3].replace(/o/g, '0').replace(/ /g, '').replace(',', '.');
      o.u = r[4] || ''; o.v = +v; o.id = nums.length; o.w = [];
      if (o.u === 'mg' || o.u === '%') continue;
      if (o.u !== 'kj' && o.u !== 'kca' && o.u !== 'kal') {
        var g = o.u === 'g' || o.u === 'q';
        if (o.v <= 100) o.w.push([o.v, g || !/9$/.test(v) ? 0 : 0.35]);
        if (!g && /\d9$/.test(v)) o.w.push([+v.slice(0, -1), 0.05]); // « 78 g » lu « 789 »
        if (/^\d9$/.test(v) && !g) o.w.push([+v[0], 0.05]);
        if (/^\d\d$/.test(v)) o.w.push([+(v[0] + '.' + v[1]), 0.9]); // virgule perdue
      }
      nums.push(o);
    }
  });
  // Calories : écrites avec leur unité, ou retrouvées grâce aux kJ (4,184 fois plus)
  var kc = [];
  nums.forEach(function(n) { if (n.u === 'kca' || n.u === 'kal') kc.push({ v: n.v, n: n, c: 0.3 }); });
  nums.forEach(function(j) { nums.forEach(function(k) { if (j !== k && j.v > 40 && k.v > 9 && k.v % 1 === 0 && j.u !== 'g' && k.u !== 'g' && Math.abs(j.v / k.v / 4.2 - 1) < 0.035 && Math.abs(j.y - k.y) < 2.5 * H) kc.push({ v: k.v, n: k, c: 0 }); }); });
  if (!kc.length) return null;
  // Deux colonnes (100 g et portion) : on suit celle qui s'appelle « 100 g ». Sans titre lisible, on ne tranche pas.
  var doubt = false;
  kc.forEach(function(a) { if (heads.length) a.c += Math.min(6, Math.min.apply(0, heads.map(function(h) { return Math.abs(h.x - a.n.x); })) / H * 0.6); else if (kc.some(function(b) { return Math.abs(b.v / a.v - 1) > 0.05 && Math.abs(b.n.y - a.n.y) < H; })) doubt = true; });
  function energy(k, f, c, p, b) { var lo = 9 * f + 4 * c + 4 * p, e = lo + 2 * (b || 0), d = b === null ? Math.max(0, k - lo * 1.03 - 32, lo - k * 1.03 - 3) : Math.max(0, Math.abs(k - e) - 3 - 0.02 * k); return d / Math.max(k, 40); }
  var best = null, part = null;
  function keep(k, f, c, p, cost, d) { var t = cost + d * 14; if (!best || t < best.cost) best = { k: k.v, p: p, g: c, l: f, cost: t, ecart: d }; }
  kc.forEach(function(k) {
    var head = heads.length ? heads.slice().sort(function(a, b) { return Math.abs(a.x - k.n.x) - Math.abs(b.x - k.n.x); })[0] : null;
    // 1. chaque nom avec la valeur en face
    function cand(key) {
      var out = [];
      labs.forEach(function(L) {
        if (L.k !== key) return;
        var stop = 1e9; labs.forEach(function(q) { if (q.x > L.x + 3 * H && Math.abs(q.y - L.y - (q.x - L.x) * Math.tan(L.a) * 0.6) < 0.55 * H) stop = Math.min(stop, q.x); });
        var near = nums.filter(function(n) { return n.w.length && n.x > L.x && n.x < stop; }).map(function(n) { return { n: n, d: Math.abs(n.y - L.y - (n.x - L.x) * Math.tan(L.a) * 0.6) / H, x: n.x }; }).filter(function(n) { return n.d < 1.1; });
        var x0 = Math.min.apply(0, near.map(function(n) { return n.x; }));
        near.forEach(function(n) { var col = head && Math.abs(head.x - k.n.x) < 6 * H && near.some(function(q) { return Math.abs(q.x - head.x) < 2.5 * H; }) ? Math.min(1.5, Math.abs(n.x - head.x) / H / 4) : Math.min(1.5, (n.x - x0) / H / 3); n.n.w.forEach(function(w) { out.push({ v: w[0], c: w[1] + n.d + col, id: n.n.id }); }); });
      });
      return out.sort(function(a, b) { return a.c - b.c; }).slice(0, 8);
    }
    var F = cand('f'), C = cand('c'), P = cand('p'), B = cand('b'); part = part || { k: k.v, l: F[0], g: C[0], p: P[0] };
    if (!B.length) B = [{ v: null, c: 0, id: -1 }];
    F.forEach(function(f) { C.forEach(function(c) { if (c.id === f.id) return; P.forEach(function(p) { if (p.id === f.id || p.id === c.id || f.v + c.v + p.v > 101) return; B.forEach(function(b) { if (b.id === f.id || b.id === c.id || b.id === p.id) return; keep(k, f.v, c.v, p.v, k.c + f.c + c.c + p.c + b.c / 2, energy(k.v, f.v, c.v, p.v, b.v)); }); }); }); });
    // 2. sinon la colonne sous les calories, dans l'ordre imposé : lipides, saturés, glucides, sucres, (fibres), protéines, sel
    var col = nums.filter(function(n) { return n.w.length && n !== k.n && n.y > k.n.y + 0.4 * H && Math.abs(n.x - k.n.x) < 1.8 * H + (n.y - k.n.y) * 0.08; }).sort(function(a, b) { return a.y - b.y; }).reduce(function(o, n) { var z = o[o.length - 1]; if (z && n.y - z.y < 0.45 * H) { if (Math.abs(n.x - k.n.x) < Math.abs(z.x - k.n.x)) o[o.length - 1] = n; } else o.push(n); return o; }, []).slice(0, 7);
    [[0, 1, 2, 3, 5, 4], [0, 1, 2, 3, 4, -1]].forEach(function(o) {
      if (col.length <= o[4]) return;
      col[o[0]].w.forEach(function(f) { col[o[1]].w.forEach(function(s) { if (s[0] > f[0]) return; col[o[2]].w.forEach(function(c) { col[o[3]].w.forEach(function(u) { if (u[0] > c[0]) return; col[o[4]].w.forEach(function(p) { if (f[0] + c[0] + p[0] > 101) return; var b = o[5] < 0 ? 0 : col[o[5]].w[0][0]; keep(k, f[0], c[0], p[0], 1.6 + k.c + f[1] + s[1] + c[1] + u[1] + p[1], energy(k.v, f[0], c[0], p[0], b)); }); }); }); }); });
    });
  });
  // 3. sinon un texte à la suite, sans tableau
  if (!best || best.ecart > 0.05) {
    lines.sort(function(a, b) { return a.o.y - b.o.y; }); var rows = [], txt;
    lines.forEach(function(x) { var r = rows[rows.length - 1]; if (r && x.o.y - r[0].o.y < 0.5 * H) r.push(x); else rows.push([x]); });
    txt = rows.map(function(r) { return r.sort(function(a, b) { return a.o.x - b.o.x; }).map(function(x) { return x.t; }).join(' '); }).join(' ');
    var seq = [/(?:grasses|lipides)\D{0,10}?(\d{1,2}(?:[.,]\d)?) ?g/, /(?:^|[^a])cides?\D{0,10}?(\d{1,2}(?:[.,]\d)?) ?g/, /teines\D{0,10}?(\d{1,2}(?:[.,]\d)?) ?g/].map(function(r) { var m = txt.match(r); return m ? +m[1].replace(',', '.') : null; });
    if (seq.every(function(x) { return x !== null; })) kc.forEach(function(k) { var d = energy(k.v, seq[0], seq[1], seq[2], null); if (d < 0.05) keep(k, seq[0], seq[1], seq[2], 2.5 + k.c, d); });
  }
  // Une valeur illisible : on rend le reste, jamais une valeur devinée
  if (!best || best.ecart > 0.12) {
    var solo = function(x, y) { return x && x.c < 0.8 && !(y && y.id === x.id) ? x.v : null; };
    return { k: part.k, p: solo(part.p), g: solo(part.g), l: solo(part.l), sur: false };
  }
  best.sur = best.ecart < 0.05 && !doubt;
  return best;
}

function tourne(p, z) { // quart de tour, z = 1 ou -1
  var w = p.H, h = p.W, s = new Uint32Array(p.im.buffer, p.im.byteOffset, p.W * p.H), o = new Uint32Array(w * h);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) o[y * w + x] = z > 0 ? s[(p.H - 1 - x) * p.W + y] : s[x * p.W + (p.W - 1 - y)];
  return { W: w, H: h, im: new Uint8ClampedArray(o.buffer) };
}
function plein(v) { return v ? [v.k, v.p, v.g, v.l].filter(function(x) { return x !== null && x !== undefined; }).length + (v.sur ? 9 : 0) : 0; }
// Repérage moyen d'abord (moins de mémoire), plus fin seulement si le résultat n'est pas sûr
async function etiquette(L, p) {
  var best = null, from = p, order = null;
  function sure(l) { var v = Valeurs(l); return !!v && v.sur; }
  async function go(q, size) {
    var b = await L.boxes(q.im, q.W, q.H, size);
    if (!order) { // photo couchée : les lignes sont debout
      if (b.length < 5) { order = []; return; }
      var tall = b.filter(function(x) { return x.h > 1.6 * x.w; }).length, wide = b.filter(function(x) { return x.w > 1.6 * x.h; }).length;
      order = tall > wide ? [1, -1, 0] : [0, 1, -1]; if (order[0]) return;
    }
    var v = Valeurs(await L.read(q.im, q.W, q.H, b, sure)); if (plein(v) > plein(best)) { best = v; from = q; }
  }
  await go(p, 1504);
  for (var i = order[0] === 0 ? 1 : 0; i < order.length && plein(best) < 3; i++) await go(order[i] ? tourne(p, order[i]) : p, 1504);
  if (order.length && !(best && best.sur)) await go(from, 2016);
  return best;
}
export { Lecteur, Valeurs, etiquette };
