// Lancer : node tests/test.mjs   (option : un mot pour ne jouer que certains scénarios)
import assert from 'node:assert/strict';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { rmSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launch, sleep } from './robot.mjs';
import { bench, modules } from './scan.mjs';
import { cameraFile } from './camera.mjs';
import { create, newCode } from '../serveur/sauvegarde.mjs';

const nutella = { code: '3017620422003', product_name: 'Nutella', brands: ['xx:Ferrero'], quantity: '400 g', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } };
const mechant = { code: '1', product_name: '<img src=x onerror=window.pwned=1>Biscuit', brands: ['<b>x</b>'], nutriments: { 'energy-kcal_100g': 450 } };
const rare = { ...nutella, code: '2000000000015', product_name: 'Confiture du voisin' }, faux = { ...nutella, code: '3', product_name: 'Zygoma douteux', nutriments: { ...nutella.nutriments, 'energy-kcal_100g': 90 } };
const off = u => u.includes('/product/2000000000015') ? { body: { product: rare } } : u.includes('/product/') ? { status: 404, body: {} } : { body: { hits: [faux, nutella, mechant, { ...faux, code: '4', product_name: 'Zygoma normal', nutriments: nutella.nutriments }] } };
const day = n => { const d = new Date(Date.now() - n * 864e5); return d.toLocaleDateString('sv', { timeZone: 'Europe/Paris' }); };
// Un jour de séance, quel que soit le jour où on lance les tests
const lundi = (() => { const d = new Date(); d.setDate(d.getDate() + (8 - d.getDay()) % 7); return d.toLocaleDateString('sv') + 'T10:00:00'; })();
const T = [], test = (n, f, o) => T.push([n, f, o]);

test('premier lancement : écran Aujourd\'hui, rien ne casse', async p => {
  const r = await p.run(() => ({ s: txt('#tS'), f: txt('#tF'), w: txt('#tW'), b: $q('#tB').hidden, tabs: [...document.querySelectorAll('.tabs button')].map(b => b.innerText) }));
  assert.match(r.s, /séance 1 sur 4 Pecs, épaules et triceps/); assert.match(r.f, /Fixer mon objectif/); assert.equal(r.b, true); assert.equal(r.tabs.length, 4);
}, { now: lundi });
test('reprise des anciennes pages : poids, mode sans ancrage, semaine', async p => {
  const r = await p.run(() => ({ w: data('weights'), c: $q('[data-wt="b-curl-barre"]') && 1, a: data('anchor'), n: (tap('[data-tab="1"]'), txt('#weekNo')), l: txt('#list') }));
  assert.equal(r.w['b-dev-militaire'], 30); assert.equal(r.w['b-rowing'], 22); assert.equal(r.w['b-triceps-nuque'], 20); 
  assert.equal(r.a, 1); assert.equal(r.n, 'Semaine 13'); assert.match(r.l, /Pompes larges/); assert.doesNotMatch(r.l, /Écarté un bras/);
}, { now: '2027-01-05T10:00:00', seed: { sw_v3: '{}', sw_mode: '1', sw_wmig_bras1: '1', sw_v2_start: '42', sw_weights: { 'day1-1': 30, 'day3-0': 22, 'day1-4': 20, 'day3-3': 999 } } });
test('les trois programmes : chaque séance va jusqu\'au bout', async p => {
  const r = await p.run(async () => {
    const out = {}, now = Date.now;
    for (const id of ['barre', 'cali', 'salle']) for (let d = 0; d < 4; d++) {
      tap('[data-tab="1"]'); tap('[data-act="prog"]'); tap(`[data-prog="${id}"]`); tap('#box [data-act="shut"]'); await pause(230);
      tap(`[data-day="${d}"]`); tap('#go');
      let n = 0, exos = new Set();
      while ($q('#live').getAttribute('data-phase') !== 'end' && n++ < 400) {
        exos.add($q('#pageIn h2').textContent); let c = 0; Date.now = () => now() + (c += 0) + n * 1000; // pas d'attente du garde anti double-tap
        const a = $q('#main').getAttribute('data-act'); if (a === 'set') $q('#sets').getBoundingClientRect(); tap('#main'); await 0;
      }
      Date.now = now;
      out[id + d] = [exos.size, document.querySelectorAll('.recap li').length]; await pause(380); tap('#main');
    }
    tap('[data-tab="0"]');
    return { out, log: data('log').length, p: [...new Set(data('log').map(l => l.p))], t: txt('#tS') };
  });
  assert.deepEqual(r.out, { barre0: [7, 7], barre1: [6, 6], barre2: [7, 7], barre3: [6, 6], cali0: [4, 4], cali1: [5, 5], cali2: [5, 5], cali3: [1, 1], salle0: [6, 6], salle1: [6, 6], salle2: [6, 6], salle3: [7, 7] });
  assert.equal(r.log, 12); assert.equal(r.p.length, 3); assert.match(r.t, /Séance faite/); assert.match(r.t, /Semaine bouclée/);
});
test('élastiques : paliers réels et couleurs', async p => {
  const r = await p.run(async () => {
    const o = {}, btn = (id, d) => { const b = $q(`.weight[data-id="${id}"] [data-w="${d}"]`); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); window.dispatchEvent(new Event('pointerup')); };
    tap('[data-tab="1"]'); tap('#list [data-ex]');
    const s = [14]; for (let i = 0; i < 7; i++) { btn('b-dev-poitrine', 1); s.push(data('weights')['b-dev-poitrine']); } o.sp = s; o.max = txt('.weight[data-id="b-dev-poitrine"] small');
    type('.weight[data-id="b-dev-poitrine"] input', '20'); done(); o.snap = data('weights')['b-dev-poitrine'];
    tap(document.querySelectorAll('#list [data-ex]')[1]); await pause(450);
    type('.weight[data-id="b-dev-militaire"] input', '47'); done(); o.el = [data('weights')['b-dev-militaire'], txt('.weight[data-id="b-dev-militaire"] small')];
    type('.weight[data-id="b-dev-militaire"] input', ''); done(); o.vide = data('weights')['b-dev-militaire'];
    return o;
  });
  assert.deepEqual(r.sp, [14, 18, 22, 26, 32, 40, 40, 40]); assert.equal(r.max, 'Bleu + noir + blanc, par bras'); assert.ok([18, 22].includes(r.snap));
  assert.deepEqual(r.el, [45, 'Bleu clair + noir']); assert.equal(r.vide, 25);
});
test('séance en pause : retrouvée après fermeture, même en changeant de programme', async p => {
  await p.run(async () => { tap('#go'); await pause(400); tap('#main'); tap('[data-act="quit"]'); tap('[data-act="pause"]'); await pause(250); tap('[data-act="cfg"]'); tap('[data-act="prog"]'); tap('[data-prog="cali"]'); });
  await p.go('accueil.html');
  const r = await p.run(async () => { const a = txt('#tS'); tap('#go'); await pause(100); return [a, $q('#pageIn h2').textContent, $q('#rT').textContent, txt('#progName')]; });
  assert.match(r[0], /Séance en pause/); assert.equal(r[1], 'Développé poitrine SmartPress'); assert.match(r[2], /Ensuite, série 2/);
}, { now: lundi });
test('repas : recherche, noms piégés, ajout rapide, objectif', async p => {
  const r = await p.run(async () => {
    const o = {}; tap('[data-act="fgoal"]'); type('#box .weight input', '2200'); type('#gp', '140'); tap('[data-act="fgoalSave"]'); await pause(250); o.goal = txt('#tF');
    tap('[data-act="eat"]'); type('#fq', 'nute'); await pause(900); o.found = txt('#fRes'); o.img = !!$q('#fRes img');
    type('#fq', 'zygoma'); await pause(900); o.doute = [...document.querySelectorAll('#fRes .food b')].map(b => b.innerText);
    type('#fq', 'onerror biscuit'); await pause(900); o.img = o.img || !!$q('#fRes img');
    tap([...document.querySelectorAll('#fRes .food')].find(b => /onerror/.test(b.innerText))); o.img2 = !!$q('#box img'); tap('[data-act="fadd"]'); await pause(250);
    tap('[data-act="quick"]'); type('#box .weight input', '850'); type('#eN', 'Pizza'); tap('[data-act="quickOk"]'); await pause(300); o.today = txt('#tF');
    tap('[data-act="food"]'); o.meals = txt('#meals'); tap([...document.querySelectorAll('#meals .food')].find(b => /Pizza/.test(b.innerText))); type('#box .weight input', '900'); tap('[data-act="quickOk"]'); await pause(300); o.edit = txt('#meals'); o.sum = txt('#fSum'); o.pwned = window.pwned; return o;
  });
  assert.deepEqual(r.doute, ['Zygoma normal', 'Zygoma douteux']); assert.match(r.goal, /2 200 kcal restantes/); assert.match(r.found, /Nutella Ferrero/); assert.equal(r.img || r.img2, false); assert.equal(r.pwned, undefined);
  assert.match(r.today, /900 kcal restantes/); assert.match(r.meals, /Pizza Estimation 850 kcal/); assert.match(r.edit, /900 kcal/); assert.match(r.sum, /850 kcal restantes/);
});
test('grande base : bons aliments en tête, pluriels, petits mots, fautes de frappe', async p => {
  const r = await p.run(async () => {
    const o = {}, t0 = performance.now(); tap('[data-act="eat"]');
    const first = () => [...document.querySelectorAll('#fRes .food b')].map(b => b.innerText);
    for (const q of ['riz', 'poulet', 'lasagne', 'magret canard', 'filets de poulet', 'yaourts', 'oeuf', 'choux de bruxelles', 'tartiflette', 'biere', 'brocolli', 'camenbert', 'pates', 'lait d\'avoine', 'porridge', 'whey', 'pad thai']) { type('#fq', q); o[q] = first(); }
    o.ms = Math.round((performance.now() - t0) / 17); type('#fq', 'poulet'); const n = first().length; o.plus = !!$q('[data-more="base"]'); tap('[data-more="base"]'); o.gain = first().length - n;
    type('#fq', 'tartiflette'); tap('#fRes .food'); tap('[data-act="fadd"]'); await pause(300); o.vu = txt('#fSum') && data('food'); return o;
  });
  const has = (q, re, n = 3) => assert.ok(r[q].slice(0, n).some(x => re.test(x)), q + ' : ' + r[q].slice(0, 5).join(' ; '));
  has('riz', /^Riz blanc cuit/, 1); has('poulet', /Blanc de poulet/, 1); has('lasagne', /asagne/, 1); has('magret canard', /magret/i, 1); has('filets de poulet', /poulet/i, 1); has('yaourts', /Yaourt/, 1);
  has('lait d\'avoine', /Boisson à l'avoine/, 1); has('porridge', /Flocons/, 1); has('whey', /Whey/, 1); has('pad thai', /Pad thaï/, 1);
  has('oeuf', /Œuf/, 1); has('choux de bruxelles', /Bruxelles/i, 1); has('tartiflette', /artiflette/, 1); has('biere', /Bière/, 1); has('brocolli', /Brocoli/, 1); has('camenbert', /Camembert/, 1); has('pates', /Pâtes/, 1);
  assert.equal(r.plus, true); assert.ok(r.gain > 5, 'voir plus : ' + r.gain); console.log('     recherche en', r.ms, 'ms ;', Object.entries(r).filter(e => Array.isArray(e[1])).map(([q, l]) => q + ' (' + l.length + ') ' + l.slice(0, 3).join(' ; ')).join('\n       '));
});
const mange = (() => { // 12 jours : même petit-déjeuner, déjeuner qui varie
  const A = (n, k, q, m, x) => ({ n, b: '', k, p: 5, c: 20, f: 2, q, m, u: '', ...x }), food = {};
  for (let i = 1; i <= 12; i++) food[day(i)] = [A("Flocons d'avoine", 369, i === 3 ? 90 : 60, 0), A('Skyr nature', 57, 150, 0, { b: 'Danone' }), ...(i % 3 ? [A('Banane', 90, 120, 0)] : []),
    A('Riz blanc cuit', 155, 200, 1), i % 2 ? A('Blanc de poulet grillé', 141, 150, 1) : A('Saumon cuit', 200, 130, 1), ...(i === 5 ? [A('Resto', 900, 100, 1, { z: 1 })] : []), ...(i === 2 ? [A('Gâteau oublié', 400, 80, 0, { oid: 99 })] : [])];
  return { sport_food: food, sport_foods: [A('Saumon cuit', 200, 130, 1), A('Riz blanc cuit', 155, 200, 1), A('Riz au lait', 130, 125, 3)] };
})();
test('habitudes : le bon repas, la quantité habituelle, ajout et annulation en un geste', async p => {
  const r = await p.run(async () => {
    const o = {}, lab = t => { const l = [...document.querySelectorAll('#fRes .lab')].find(e => e.innerText.startsWith(t)), out = []; for (let e = l && l.nextElementSibling; e && !e.matches('.lab'); e = e.nextElementSibling) if (e.matches('.row, .food')) out.push(e.innerText.replace(/\s+/g, ' ').trim()); return out; };
    const kcal = () => (Object.entries(data('food')).sort().at(-1)[1]);
    tap('[data-tab="2"]'); tap('[data-meal="0"]'); o.pd = lab('Tes habitudes au petit-déjeuner'); o.sets = lab('Souvent ensemble');
    tap('#fRes [data-add]'); o.un = kcal().map(x => [x.n, x.q, x.m]); tap('#fRes [data-add]'); o.annule = Object.keys(data('food')).length;
    tap('[data-addset="0"]'); o.trois = kcal().length;
    tap('[data-set="0"]'); tap('[data-part="1"]'); tap('[data-act="comboOk"]'); await pause(300); o.deux = kcal().map(x => x.n);
    tap('[data-act="addX"]'); tap('[data-meal="1"]'); o.dej = lab('Tes habitudes au déjeuner'); type('#fq', 'riz'); o.riz = lab('Déjà utilisés'); return o;
  });
  assert.match(r.pd[0], /Flocons d'avoine 60 g, 221 kcal/); assert.match(r.pd[1], /Skyr nature Danone, 150 g/); assert.equal(r.pd.length, 3);
  assert.match(r.sets[0], /Flocons d'avoine, banane et Skyr nature 415 kcal, pris 8 fois/); assert.deepEqual(r.un, [["Flocons d'avoine", 60, 0]]); assert.equal(r.annule, 12); assert.equal(r.trois, 3); assert.deepEqual(r.deux, ["Flocons d'avoine", 'Skyr nature']);
  assert.match(r.dej[0], /Riz blanc cuit 200 g/); assert.ok(!r.dej.some(x => /Flocons|Resto/.test(x))); assert.match(r.riz[0], /Riz blanc cuit/); assert.match(r.riz[1], /Riz au lait/);
}, { seed: mange });
test('sans historique : les classiques du repas choisi, ajout en un geste', async p => {
  const r = await p.run(async () => { const o = []; tap('[data-tab="2"]'); for (const m of [0, 1, 2, 3]) { tap(`[data-meal="${m}"]`); o.push(txt('#fRes .row')+' | '+document.querySelectorAll('#fRes .row').length); if (m < 3) tap('[data-act="addX"]'); } tap('[data-add]'); tap('[data-act="addX"]'); return [o, txt('#meals')]; });
  assert.match(r[0][0], /^Pain, baguette.*\| 10$/); assert.match(r[0][1], /^Pâtes cuites 1 assiette \(200 g\), 334 kcal \| 10$/); assert.match(r[0][2], /^Soupe.*\| 10$/); assert.match(r[0][3], /^Banane.*\| 10$/); assert.match(r[1], /Collations 1\d\d kcal Banane/);
});
test('recherche de produits sans réseau : message clair et bouton', async p => {
  const r = await p.run(async () => { tap('[data-act="eat"]'); type('#fq', 'poulet'); await pause(1200); return txt('#fRes'); });
  assert.match(r, /Blanc de poulet grillé/); assert.match(r, /Pas de réseau : tu vois/); assert.match(r, /Réessayer/);
}, { off: null });
test('scanner : lit un paquet penché et flou, ouvre la fiche, coupe la caméra', async p => {
  const r = await p.run(async () => {
    tap('[data-act="eat"]'); tap('[data-act="scan"]'); const v = $q('#scanV'), t0 = performance.now(); let tr;
    while (!($q('#box').open) && performance.now() - t0 < 9000) { if (v.srcObject) tr = v.srcObject.getTracks()[0]; await pause(50); }
    return { ms: Math.round(performance.now() - t0), q: $q('#fq').value, box: $q('#box').open && txt('#boxIn h2'), cam: tr && tr.readyState, on: $q('#scan').classList.contains('on') };
  });
  assert.equal(r.q, '3017620422003', JSON.stringify(r)); assert.equal(r.box, 'Nutella'); assert.equal(r.cam, 'ended'); assert.equal(r.on, false); console.log('     lu et affiché en', r.ms, 'ms');
});
// Un paquet filmé comme sur un iPhone : 9 cm de large, tenu à 25 cm, un peu penché, avec du grain
const paquet = (W, H, champ) => `window.paquet = () => { const m = ${JSON.stringify(modules('3017620422003'))}, c = document.createElement('canvas'); c.width = ${W}; c.height = ${H}; const g = c.getContext('2d'), k = ${W} / ${champ}, u = 3.135 / 95 * k; g.fillStyle = '#777'; g.fillRect(0, 0, c.width, c.height); g.translate(${W} / 2, ${H} * .47); g.rotate(.05); g.fillStyle = '#ddd'; g.fillRect(-4.5 * k, -4 * k, 9 * k, 8 * k); g.fillStyle = '#222'; m.forEach((b, i) => { if (b) g.fillRect((i - 47.5) * u, -1.1 * k, u + .02, 2.2 * k); }); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'blur(' + (${W} / 1080 * .7) + 'px)'; g.drawImage(c, 0, 0); g.filter = 'none'; return c; };
  window.demande = null; window.regle = []; if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async q => { window.demande = q.video; const c = paquet(), s = c.captureStream(10), g = c.getContext('2d'); setInterval(() => { g.fillStyle = '#777'; g.fillRect(0, 0, 2, 2); }, 60); const v = s.getVideoTracks()[0]; v.getCapabilities = () => ({ zoom: { min: 1, max: 10 }, torch: true, focusMode: ['continuous'] }); v.applyConstraints = async x => { window.regle.push(x.advanced); }; return s; };`;
const filme = async p => { const r = await p.run(async () => { tap('[data-act="eat"]'); tap('[data-act="scan"]'); const t0 = performance.now(); while (!$q('#box').open && performance.now() - t0 < 12000) await pause(40); return { ms: Math.round(performance.now() - t0), q: $q('#fq').value, d: demande, r: regle }; }); assert.equal(r.q, '3017620422003', JSON.stringify(r)); return r; };
test('scanner à 25 cm, image détaillée : zoom et netteté demandés, code lu', async p => {
  await p.S('Emulation.setCPUThrottlingRate', { rate: 4 }); const r = await filme(p); assert.equal(r.d.width.ideal, 3840); assert.deepEqual(r.r[0], [{ focusMode: 'continuous' }, { zoom: 2 }]); console.log('     lu en', r.ms, 'ms, téléphone lent');
}, { w: 393, h: 852, init: paquet(2160, 3840, 23) });
test('scanner à 22 cm, image ordinaire et sans zoom : code lu quand même', async p => { const r = await filme(p); console.log('     lu en', r.ms, 'ms'); }, { w: 393, h: 852, init: paquet(1080, 1920, 20) });
test('scanner : code imprimé à la verticale lu sans tourner le téléphone', async p => { const r = await filme(p); console.log('     lu en', r.ms, 'ms'); }, { w: 393, h: 852, init: paquet(2160, 3840, 20).replace('g.rotate(.05)', 'g.rotate(Math.PI / 2 + .05)') });
test('séance lancée dès l\'ouverture : le câble passe devant l\'écran, bouton puis repos', async p => {
  const r = await p.run(async () => { const z = e => +getComputedStyle(e).zIndex, o = []; tap('[data-tab="1"]'); tap('#go'); await pause(500); o.push(z($q('#cable')) > z($q('#live'))); tap('#main'); await pause(500); o.push($q('#live').getAttribute('data-phase'), z($q('#cable')) > z($q('#live'))); return o; });
  assert.deepEqual(r, [true, 'rest', true]);
}, { seed: { sport_prog: '"salle"' } });
test('téléphone couché : deux colonnes, onglets et bouton sur une ligne, retour à la verticale intact', async p => {
  const mesure = () => p.run(async () => { await pause(450); const b = s => { const r = $q(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }, o = {}; o.large = document.documentElement.scrollWidth - innerWidth;
    tap('[data-tab="0"]'); await pause(400); o.go = b('#go'); o.nav = b('.tabs'); o.pds = b('#tW'); o.sea = b('#tS'); tap('[data-tab="2"]'); await pause(400); o.fan = b('#fan'); o.meals = b('#meals'); tap('[data-tab="3"]'); tap('[data-view="1"]'); await pause(400); o.courbe = b('#bwC'); o.eau = b('#wb'); o.cable = b('#cable'); tap('[data-view="0"]'); return o; });
  const taille = (width, height) => p.S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  const droit = await mesure(); await taille(852, 393); const c = await mesure(); await taille(393, 852); const retour = await mesure();
  assert.deepEqual(retour, droit); for (const m of [droit, c]) assert.ok(m.large <= 0, JSON.stringify(m));
  assert.ok(c.nav[2] <= c.go[0] && Math.abs((c.nav[1] + c.nav[3]) - (c.go[1] + c.go[3])) <= 4, JSON.stringify(c)); assert.ok(c.pds[2] <= c.sea[0] && c.pds[3] <= c.nav[1] + 4, JSON.stringify(c));
  assert.ok(c.fan[2] <= c.meals[0] && c.fan[3] <= c.nav[1], JSON.stringify(c)); assert.ok(c.courbe[2] <= c.eau[0] && c.cable[2] - c.cable[0] === 852, JSON.stringify(c));
}, { w: 393, h: 852, seed: { sport_prog: '"salle"', sport_food_goal: { k: 2650, p: 220, c: 240, f: 83, r: [30, 40, 25, 5] }, sport_body: [{ d: day(3), v: 81 }, { d: day(0), v: 80 }] } });
test('scanner téléphone couché : rien ne se chevauche et le code est lu', async p => {
  const r = await p.run(async () => { const o = {}; navigator.mediaDevices.getUserMedia = () => new Promise(() => {}); tap('[data-act="eat"]'); tap('[data-act="scan"]'); await pause(400); const b = s => $q(s).getBoundingClientRect(), c = b('.aimbox'), a = b('.scanfoot .snap'), t = b('.scanfoot [data-act="scanType"]'), m = b('#scanP'), x = b('[data-act="scanX"]'); o.haut = c.top - x.bottom; o.bas = m.top - c.bottom; o.txt = a.top - m.bottom; o.cote = t.left - a.right; o.fin = innerHeight - Math.max(a.bottom, t.bottom); o.h = c.height; return o; });
  assert.ok(r.haut >= 4 && r.bas >= 4 && r.txt >= 4 && r.cote >= 4 && r.fin >= 4 && r.h > 120, JSON.stringify(r));
}, { w: 852, h: 393 });
test('scanner : une photo du code le lit, même tournée, et une photo sans code le dit', async p => {
  const r = await p.run(async () => { navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); }; const o = {}, donne = async c => { const b = await new Promise(k => c.toBlob(k, 'image/jpeg', .9)), d = new DataTransfer(); d.items.add(new File([b], 'a.jpg', { type: 'image/jpeg' })); $q('#scanF').files = d.files; $q('#scanF').dispatchEvent(new Event('change', { bubbles: true })); };
    tap('[data-act="eat"]'); tap('[data-act="scan"]'); await pause(100); o.refus = txt('#scanP'); const v = document.createElement('canvas'); v.width = 900; v.height = 1200; await donne(v); let t = performance.now(); while (!/Pas de code/.test(o.vide = txt('#scanP')) && performance.now() - t < 6000) await pause(50);
    const c = paquet(), q = document.createElement('canvas'); q.width = c.height; q.height = c.width; const g = q.getContext('2d'); g.translate(q.width, 0); g.rotate(Math.PI / 2); g.drawImage(c, 0, 0); await donne(q); t = performance.now(); while (!$q('#box').open && performance.now() - t < 9000) await pause(50); o.ms = Math.round(performance.now() - t); o.q = $q('#fq').value; return o; });
  assert.match(r.refus, /refusé/); assert.match(r.vide, /Pas de code/); assert.equal(r.q, '3017620422003', JSON.stringify(r)); console.log('     photo lue en', r.ms, 'ms');
}, { w: 393, h: 852, init: paquet(2160, 2880, 16) });
test('produits embarqués : code connu sans Internet, code rare en ligne, vitesse sur téléphone lent', async p => {
  const n = p.asked.length;
  const r = await p.run(async () => { const o = {}; tap('[data-act="eat"]'); while (!PRODOK()) await pause(30); type('#fq', '3017620422003'); await pause(100); o.un = txt('#fRes .row, #fRes .food'); return o; function PRODOK() { type('#fq', 'nutella'); return /Ferrero/.test($q('#fRes').innerText); } });
  assert.match(r.un, /Nutella Ferrero/); assert.equal(p.asked.slice(n).filter(u => u.includes('/product/')).length, 0);
  assert.match(await p.run(async () => { type('#fq', '2000000000015'); await pause(500); return txt('#fRes'); }), /Confiture du voisin/);
  await p.S('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await p.run(() => ['p', 'po', 'pou', 'poul', 'poulet', 'yaourt', 'chocolat noir'].map(q => { const t = performance.now(); type('#fq', q); return Math.round(performance.now() - t); }));
  await p.S('Emulation.setCPUThrottlingRate', { rate: 1 }); console.log('     par lettre tapée, téléphone lent :', ms.join(', '), 'ms'); assert.ok(Math.max(...ms) < 400, ms.join());
});
for (const [h, kb, pan] of [[852, 386, 0], [852, 386, 150], [568, 260, 0]]) test(`clavier ouvert (${h} px, décalage ${pan}) : chaque champ de chaque fiche reste visible`, async p => {
  const bad = await p.run(async (kb, pan) => {
    const v = visualViewport, bad = [], H = innerHeight, box = $q('#box'); let k = 0, o = 0;
    Object.defineProperty(v, 'height', { get: () => H - k }); Object.defineProperty(v, 'offsetTop', { get: () => o });
    const kbd = on => { k = on ? kb : 0; o = on ? pan : 0; v.dispatchEvent(new Event('resize')); v.dispatchEvent(new Event('scroll')); };
    const see = async (name, open) => {
      kbd(false); open(); await pause(30); const l = [...box.querySelectorAll('input:not([type=file])')]; if (!l.length) bad.push(name + ' : aucun champ');
      for (const e of [...l, ...l.slice().reverse()]) { e.focus(); kbd(true); await pause(80); const r = e.getBoundingClientRect(), b = box.getBoundingClientRect(); if (b.top < pan - 1) bad.push(name + ' : fiche coupée en haut ' + Math.round(b.top)); if (r.top < Math.max(pan, b.top) || r.bottom > H - kb + pan * 0 + 1 - 0 && r.bottom > pan + H - kb) bad.push(name + ' : ' + (e.id || 'valeur') + ' caché ' + Math.round(r.top) + '-' + Math.round(r.bottom)); }
      box.scrollTop = 1e5; const m = [...box.querySelectorAll('.main')].pop().getBoundingClientRect(); if (m.bottom > pan + H - kb + 1) bad.push(name + ' : bouton caché'); document.activeElement.blur(); kbd(false); box.close();
    };
    await see('serveur', () => { tap('[data-act="cfg"]'); tap('#box [data-act="cloud"]'); }); await see('poids', () => tap('[data-act="bw"]')); await see('objectif kcal', () => tap('[data-act="fgoal"]')); await see('objectif eau', () => tap('[data-act="goal"]')); await see('cardio', () => tap('[data-act="cardio"]')); await see('pas', () => { tap('[data-act="cardio"]'); tap('#box [data-act="pas"]'); });
    tap('[data-act="eat"]'); await see('aliment', () => tap('[data-act="fnew"]')); await see('estimation', () => tap('[data-act="quick"]')); await see('quantité', () => tap('#fRes .food'));
    return [...new Set(bad)];
  }, kb, pan);
  assert.deepEqual(bad, []);
}, { w: h > 600 ? 393 : 320, h, calm: 1 });
test('créer un aliment : le code-barres entier est gardé, vérifié et retrouvé', async p => {
  const r = await p.run(async () => {
    const put = (id, v) => { const e = $q('#' + id); e.focus(); e.select(); document.execCommand('insertText', false, v); return e.value; };
    tap('[data-act="eat"]'); tap('[data-act="fnew"]'); await pause(40);
    const o = { nom: put('nN', 'Skyr test maison'), kcal: put('nK', '76'), prot: put('np', '8,2') };
    put('nE', '3329770090423'); tap('[data-act="fmake"]'); o.faux = JSON.parse(localStorage.sport_own || '[]').length; o.msg = $q('#nE').previousElementSibling.textContent;
    o.code = put('nE', '3 329770 090422'); tap('[data-act="fmake"]'); await pause(40);
    o.own = JSON.parse(localStorage.sport_own || '[]').map(f => f.code); $q('#box').close();
    const q = $q('#fq'); q.value = '3329770090422'; q.dispatchEvent(new Event('input', { bubbles: true })); await pause(500); o.first = $q('#fRes .food').textContent;
    return o;
  });
  assert.equal(r.code, '3 329770 090422'); assert.equal(r.faux, 0); assert.match(r.msg, /vérifier/);
  assert.deepEqual(r.own, ['3329770090422']); assert.match(r.first, /Skyr test maison/); assert.equal(r.prot, '8,2');
}, { calm: 1 });
// Un aliment à soi, scanné : pas de « inconnu » derrière la fiche, avec ou sans réseau ; un vrai inconnu est toujours annoncé
const AMOI = { calm: 1, seed: { sport_own: [{ n: 'Skyr test maison', b: '', k: 76, p: 8, c: 4, f: 0, u: '', code: '0329770090422', q: 150 }] } }, cherche = async p => p.run(async () => {
  tap('[data-act="eat"]'); const q = $q('#fq'), o = []; for (const c of ['329770090422', '0329770090422', '4006381333931']) { q.value = c; q.dispatchEvent(new Event('input', { bubbles: true })); await pause(2500); o.push([/Skyr test maison/.test($q('#fRes').textContent), [...document.querySelectorAll('#fRes .wait')].map(e => e.textContent).join(' ')]); } return o; });
test('code-barres d\'un aliment à soi : jamais dit inconnu', async p => {
  const r = await cherche(p); assert.deepEqual(r[1], [true, '']); assert.equal(r[2][0], false); assert.match(r[2][1], /^Code-barres inconnu/);
}, { ...AMOI, off: () => ({ body: { hits: [], products: [], count: 0, status: 0 } }) });
test('code-barres d\'un aliment à soi, sans réseau : pas de message d\'erreur', async p => {
  const r = await cherche(p); assert.deepEqual(r[1], [true, '']); assert.match(r[2][1], /ne répond pas/);
}, { ...AMOI, off: null });
test('eau et poids depuis Aujourd\'hui, courbes dans Progrès', async p => {
  const r = await p.run(async () => { const o = {}; tap('[data-pour="50"]'); tap('[data-pour="25"]'); tap('[data-pour="-25"]'); await pause(900); o.w = txt('#wNow'); tap('[data-act="bw"]'); type('#box .weight input', '80,4'); tap('[data-act="bwSave"]'); await pause(250); o.p = txt('#tW'); tap('[data-tab="3"]'); tap('[data-view="1"]'); await pause(100); o.v = [txt('#wbR'), /1 point/.test($q('#bwC').getAttribute('aria-label'))]; tap('[data-view="2"]'); o.c = txt('#pT'); return o; });
  assert.equal(r.w, '0,5 L'); assert.match(r.p, /80,4 kg/); assert.match(r.v[0], /0,5 L/); assert.equal(r.v[1], true); assert.match(r.c, /0 séance sur 4/);
});
test('sauvegarde puis restauration sur un téléphone vide', async (p, b) => {
  const seed = { sport_log: [{ d: day(1), p: 'barre', day: 0, total: 1800, ex: { 'b-planche': 100 }, s: { 'b-planche': [[40, 0]] } }], sport_body: [{ d: day(1), v: 80 }], sport_food: { [day(1)]: [{ n: 'Riz', b: '', k: 155, p: 3, c: 33, f: 1, q: 100, m: 1 }] } };
  const a = await b.page({ seed });
  const file = await a.run(async () => { let t; const c = URL.createObjectURL; URL.createObjectURL = x => { t = x; return c(x); }; HTMLAnchorElement.prototype.click = function() {}; Object.defineProperty(navigator, 'canShare', { value: undefined }); tap('[data-act="cfg"]'); tap('#box [data-act="backup"]'); return t.text(); });
  await a.close();
  const put = async t => { const i = $q('#bkFile'), d = new DataTransfer(); d.items.add(new File([t], 'sport.json')); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); await pause(150); return txt('#boxIn'); };
  await p.run(() => tap('[data-act="cfg"]'));
  assert.match(await p.run(put, '{"app":"autre"}'), /non reconnu/);
  await p.run(() => tap('[data-act="cfg"]'));
  assert.match(await p.run(put, file), /1 séance, 1 jour de repas et 1 pesée/);
  await p.run(() => tap('[data-act="restore"]')).catch(() => {}); await sleep(700);
  assert.match(await p.run(() => txt('#tW')), /80 kg/); assert.equal(await p.run(() => data('log').length), 1);
});
const ing = (n, q, k = 100, u = '') => ({ n, b: '', k, p: 10, c: 5, f: 4, u, s: null, x: 0, q });
const lot = () => ({ app: 'sport', v: 1, date: '2026-12-26', ajout: { recipes: [
  { rid: 101, n: 'Tartiflette', parts: 1, w: 0, items: [ing('Pomme de terre', 2500, 80), ing('Reblochon', 500, 300)] },
  { rid: 102, n: 'Chili  ', parts: 1, w: 0, items: [ing('Haricots', 400), ing('Bouillon', 100, 0, 'ml')] },
  { rid: 103, n: 'Wok <img src=x onerror=window.pwned=1>', parts: 2, w: 0, items: [ing('Nouilles', 300)] }],
  own: [{ oid: 201, n: 'Matcha', b: 'Café', k: 160, p: 21, c: 12, f: 3, u: 'ml', s: ['1 bouteille', 473], code: '3017620422003' }] } });
const choisir = async (t, id = '#adFile') => { const i = $q(id), d = new DataTransfer(); d.items.add(new File([t], 'recettes.json')); i.files = d.files; i.dispatchEvent(new Event('change', { bubbles: true })); await pause(150); return txt('#boxIn'); };
test('import de recettes : s\'ajoutent, sans rien remplacer ni doubler', async p => {
  const avant = await p.run(() => localStorage.sport_food), f = JSON.stringify(lot()), ouvrir = () => p.run(() => tap('[data-act="cfg"]'));
  for (const non of ['{"app":"autre"}', 'pas du json', JSON.stringify({ app: 'sport', ajout: { recipes: [{ rid: 1, n: 'x', items: [{ n: 'y', k: 'beaucoup', q: 1 }] }], own: [] } })]) { await ouvrir(); assert.match(await p.run(choisir, non), /non reconnu/); }
  await ouvrir(); const t = await p.run(choisir, f);
  assert.match(t, /Tartiflette 3 500 kcal le plat/); assert.match(t, /1 déjà dans l'appli/); assert.doesNotMatch(t, /Chili/); assert.match(t, /Importer 2 recettes et 1 aliment/);
  const r = await p.run(() => { const o = {}; type('[data-prt="0"]', '5'); o.part = txt('#boxIn .row'); tap('[data-imp="1"]'); o.un = txt('[data-act="addGo"]'); tap('[data-imp="1"]'); tap('[data-act="addGo"]'); return o; });
  assert.match(r.part, /700 kcal la part/); assert.equal(r.un, 'Importer 1 recette et 1 aliment');
  const d = await p.run(() => ({ r: data('recipes'), o: data('own'), p: window.pwned }));
  assert.deepEqual(d.r.map(x => [x.rid, x.parts]), [[7, 4], [101, 5], [103, 2]]); assert.equal(d.r[0].items[0].q, 800); assert.equal(d.o.length, 1); assert.equal(d.o[0].u, 'ml'); assert.equal(d.p, undefined); assert.equal(await p.run(() => localStorage.sport_food), avant);
  await sleep(400); await ouvrir(); assert.match(await p.run(choisir, f), /Déjà importé/);
  // Une part servie au déjeuner, puis le produit corrigé sans perdre ses millilitres
  const m = await p.run(async () => { $q('#box').close(); tap('[data-tab="2"]'); tap('[data-meal="1"]'); tap('[data-mode="1"]'); const o = [txt('#fRes')]; tap('#fRes .food[data-found="1"]'); o.push(txt('#rSum')); tap('[data-act="recX"]'); tap('[data-mode="2"]'); tap('#fRes .food'); tap('[data-act="oedit"]'); type('#nK', '150'); tap('[data-act="fmake"]'); return [...o, data('own')[0]]; });
  assert.match(m[0], /Tartiflette Recette, 1 part \(600 g\), 700 kcal/); assert.match(m[1], /Calories 700/); assert.equal(m[2].u, 'ml'); assert.equal(m[2].k, 150); assert.deepEqual(m[2].s, ['1 bouteille', 473]);
}, { seed: { sport_recipes: [{ rid: 7, n: 'Chili', parts: 4, w: 0, items: [{ n: 'Riz', b: '', k: 150, p: 3, c: 33, f: 1, u: '', s: null, x: 0, q: 800 }] }], sport_food: { [day(1)]: [{ n: 'Riz', b: '', k: 155, p: 3, c: 33, f: 1, q: 100, m: 1 }] } } });
test('recette ajustée pour un repas : les poids du jour, sans toucher à la recette', async p => {
  const ouvrir = () => p.run(() => { if (!$q('#add').classList.contains('on')) { tap('[data-tab="2"]'); tap('[data-meal="1"]'); } tap('[data-mode="1"]'); tap('#fRes .food'); });
  await ouvrir();
  const r = await p.run(async () => {
    const o = { avant: txt('#rSum'), cache: $q('#ckCh').hidden }; type('[data-ig="0"]', '1000'); o.apres = txt('#rSum'); o.ligne = txt('#recIn .row'); o.vu = $q('#ckCh').hidden;
    tap('[data-sh="0.5"]'); o.moitie = [txt('#rSum'), $q('#cE').value]; $q('#cE').focus(); type('#cE', '300'); o.g = [txt('#rSum'), !!$q('.pill.on')]; tap('[data-act="recX"]'); return o;
  });
  // 800 g de riz à 150 kcal + 200 g de poulet à 100 kcal, en 4 parts
  assert.match(r.avant, /Calories 350 reste 1 495/); assert.equal(r.cache, true); assert.match(r.apres, /Calories 425 /); assert.match(r.ligne, /Riz 1 500 kcal/); assert.equal(r.vu, false);
  assert.match(r.moitie[0], /Calories 850 /); assert.equal(r.moitie[1], '600'); assert.match(r.g[0], /Calories 425 /); assert.equal(r.g[1], false);
  // Fermé en cours de route : les poids tapés sont toujours là
  await ouvrir(); assert.equal(await p.run(() => $q('[data-ig="0"]').value), '1000');
  // Un ingrédient de plus, un de moins, puis on ajoute
  const s = await p.run(async () => { tap('[data-act="radd"]'); type('#fq', 'emmental'); await pause(200); tap('#fRes .food'); tap('[data-act="fadd"]'); await pause(250); const n = document.querySelectorAll('[data-ig]').length; type('[data-ig="1"]', '0'); tap('[data-sh="0.25"]'); tap('[data-act="cookGo"]'); await pause(300); return { n, f: data('food'), r: data('recipes')[0], c: localStorage.sport_cook, add: $q('#add').classList.contains('on'), on: !!$q('#fRes .row .round.on') }; });
  const x = s.f[day(0)][1]; assert.equal(s.n, 3); assert.equal(s.f[day(0)].length, 2); assert.equal(x.ck.i.length, 2); assert.equal(x.m, 1); assert.equal(x.q, Math.round((1000 + x.ck.i[1].q) / 4)); assert.deepEqual(s.r.items.map(i => i.q), [800, 200]); assert.equal(s.c, undefined); assert.ok(s.add && s.on);
  // Rouvert depuis le repas, corrigé, puis gardé comme recette
  const u = await p.run(async () => { tap('[data-act="addX"]'); tap([...document.querySelectorAll('[data-item]')].find(e => /Chili/.test(e.textContent))); const o = [$q('[data-ig="0"]').value, $q('.pill.on').textContent]; type('[data-ig="0"]', '600'); tap('[data-act="cookKeep"]'); tap('[data-act="cookGo"]'); await pause(200); o.push(data('recipes')[0].items[0].q, data('food'), $q('#rec').classList.contains('on')); return o; });
  assert.deepEqual(u.slice(0, 3), ['1000', 'Quart', 600]); assert.equal(u[3][day(0)].length, 2); assert.equal(u[3][day(0)][1].ck.i[0].q, 600); assert.equal(u[4], false);
  const v = await p.run(() => { tap([...document.querySelectorAll('[data-item]')].find(e => /Chili/.test(e.textContent))); tap('[data-act="cookDel"]'); return data('food'); }); assert.equal(v[day(0)].length, 1);
}, { seed: { sport_food_goal: { k: 2000, p: 140, r: [50, 0, 50, 0] }, sport_recipes: [{ rid: 7, n: 'Chili', parts: 4, w: 0, items: [{ n: 'Riz', b: '', k: 150, p: 3, c: 33, f: 1, u: '', s: null, x: 0, q: 800 }, { n: 'Poulet', b: '', k: 100, p: 20, c: 0, f: 2, u: '', s: null, x: 0, q: 200 }] }], sport_food: { [day(0)]: [{ n: 'Pain', b: '', k: 155, p: 3, c: 33, f: 1, q: 100, m: 0 }] } } });
test('recette : combien en prendre pour son objectif', async p => {
  // Plat de 1 000 g : 200 kcal, 10 p, 20 g, 8 l pour 100 g. Déjà mangé : 500 kcal, 50 g, 30 l.
  const voir = (g, mange = 1) => p.run(async (g, mange) => {
    if ($q('#rec').classList.contains('on')) { tap('[data-act="recX"]'); tap('[data-act="addX"]'); }
    localStorage.sport_food_goal = JSON.stringify(g.k ? { r: [50, 0, 50, 0], ...g } : g); localStorage.sport_food = JSON.stringify({ [new Date().toLocaleDateString('sv')]: [{ n: 'Avant', b: '', k: 500, p: 20, c: 50, f: 30, u: '', q: 100 * mange, m: 0 }] });
    tap('[data-tab="2"]'); tap('[data-meal="1"]'); tap('[data-mode="1"]'); tap('#fRes .food'); return txt('#ckMx');
  }, g, mange);
  assert.match(await voir({ k: 2000, p: 140, c: 200, f: 70 }), /Sans rien dépasser 50 % du plat, bloqué par les lipides 500 g .*Jusqu'aux calories 75 % du plat 750 g/);
  const r = await p.run(() => { tap('#ckMx [data-eat="500"]'); return [txt('#rSum'), $q('#cE').value, !!$q('[data-sh].on'), $q('#ckMx [aria-pressed="true"]').textContent]; });
  assert.match(r[0], /Calories 1 000 reste 500 .*Lipides 40 g reste 0/); assert.equal(r[1], '500'); assert.equal(r[2], false); assert.match(r[3], /Sans rien/);
  await p.run(() => tap('[data-act="recX"]')); await p.run(() => { delete localStorage.sport_cook; });
  assert.match(await voir({ k: 1500 }), /^Maximum pour ton objectif 50 % du plat 500 g$/);
  // Plat cuit pesé : les grammes suivent, pas le pourcentage
  assert.match(await p.run(() => { type('#cW', '800'); return txt('#ckMx'); }), /50 % du plat 400 g/); await p.run(() => { delete localStorage.sport_cook; });
  assert.match(await voir({ k: 4000 }), /^Tout le plat rentre/); assert.match(await voir({ k: 400 }), /déjà atteintes/); assert.match(await voir({ k: 2000, f: 30 }), /déjà atteint les lipides .*750 g/); assert.match(await voir({}), /Fixe ton objectif/);
}, { seed: { sport_recipes: [{ rid: 9, n: 'Gratin', parts: 1, w: 0, items: [{ n: 'Base', b: '', k: 200, p: 10, c: 20, f: 8, u: '', s: null, x: 0, q: 1000 }] }] } });
test('objectif par repas : réglage, écran Repas et maximum d\'un plat', async p => {
  const r = await p.run(async () => {
    const o = {}; tap('[data-tab="2"]'); o.avant = txt('#meals'); tap('#fDet [data-act="fgoal"]'); type('#box .weight input', '2000'); done(); type('#gf', '80'); o.defaut = [0, 1, 2, 3].map(i => $q('#gr' + i).previousElementSibling.textContent);
    ['0', '50', '40', '10'].forEach((v, i) => type('#gr' + i, v)); o.regle = [0, 1].map(i => $q('#gr' + i).previousElementSibling.textContent); tap('[data-act="fgoalSave"]'); await pause(300);
    o.but = data('food_goal'); o.repas = [...document.querySelectorAll('#meals .head span')].map(e => e.textContent.replace(/\s+/g, ' '));
    tap('[data-meal="1"]'); tap('[data-mode="1"]'); tap('#fRes .food'); o.titre = txt('#recIn .sub'); o.max = txt('#ckMx'); o.reste = txt('#rSum'); return o;
  });
  assert.doesNotMatch(r.avant, / \/ /); assert.deepEqual(r.defaut.map(x => x.replace(/\s+/g, ' ')), ['Petit-déj., 600 kcal', 'Déjeuner, 800 kcal', 'Dîner, 500 kcal', 'Collations, 100 kcal']);
  assert.deepEqual(r.regle.map(x => x.replace(/\s+/g, ' ')), ['Petit-déj.', 'Déjeuner, 1 000 kcal']); assert.deepEqual(r.but, { k: 2000, f: 80, r: [0, 50, 40, 10] });
  // Déjeuner : 1 000 kcal prévues, 300 mangées. Le petit-déjeuner n'a pas d'objectif, ses 100 kcal comptent dans la journée.
  assert.deepEqual(r.repas, ['100 kcal', '300 / 1 000 kcal', '0 / 800 kcal', '0 / 200 kcal']); assert.match(r.titre, /Il reste 700 kcal pour le déjeuner/);
  assert.match(r.max, /Sans rien dépasser 25 % du plat, bloqué par les lipides 250 g .*Jusqu'aux calories 35 % du plat 350 g/); assert.match(r.reste, /Calories 2 000 \+1 300/);
  // Journée presque pleine : elle passe avant l'objectif du repas
  const m = await p.run(() => { tap('[data-act="recX"]'); tap('[data-act="addX"]'); const f = data('food'), d = Object.keys(f)[0]; f[d][0].q = 1500; localStorage.sport_food = JSON.stringify(f); tap('[data-meal="1"]'); tap('[data-mode="1"]'); tap('#fRes .food'); return txt('#ckMx'); });
  assert.match(m, /Maximum pour ton objectif 10 % du plat 100 g/);
}, { seed: { sport_recipes: [{ rid: 9, n: 'Gratin', parts: 1, w: 0, items: [{ n: 'Base', b: '', k: 200, p: 10, c: 20, f: 8, u: '', s: null, x: 0, q: 1000 }] }], sport_food: { [day(0)]: [{ n: 'Café', b: '', k: 100, p: 0, c: 0, f: 0, u: '', q: 100, m: 0 }, { n: 'Entrée', b: '', k: 300, p: 9, c: 9, f: 20, u: '', q: 100, m: 1 }] } } });
test('images des machines : chaque exo avec du matériel a la sienne, elle existe et s\'ouvre en grand', async p => {
  const src = readFileSync(new URL('../accueil.html', import.meta.url), 'utf8'), sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), bloc = src.slice(src.indexOf('var PICS = {'), src.indexOf('Object.keys(PICS)')), noms = [...bloc.matchAll(/^    '([a-z-]+)':/gm)].map(m => m[1]);
  const fichiers = readdirSync(new URL('../machines', import.meta.url)).map(x => x.replace('.webp', '')); assert.deepEqual([...noms].sort(), fichiers.sort()); assert.deepEqual([...sw.match(/MACHINES = \[(.*)\]/)[1].matchAll(/'([a-z-]+)'/g)].map(m => m[1]).sort(), [...noms].sort());
  const r = await p.run(async () => {
    const o = [], lit = async () => { const i = $q('#pageIn .mach img'); if (i) await i.decode().catch(() => {}); o.push([$q('#pageIn h2').textContent, !!i, i ? i.naturalWidth : 0, !!$q('#pageIn .weight')]); };
    for (let d = 0; d < 4; d++) { tap('[data-tab="1"]'); tap(`[data-day="${d}"]`); tap('#go'); const n = $q('#segs').children.length;
      for (let i = 0; i < n; i++) { await lit(); if ($q('#pageIn [data-act="swap"]')) { tap('#pageIn [data-act="swap"]'); await lit(); tap('#pageIn [data-act="swap"]'); } if (i < n - 1) tap('#later'); }
      tap('[data-act="quit"]'); if ($q('#quitBox').open) tap('[data-act="drop"]'); await pause(450); }
    tap('[data-tab="1"]'); tap('[data-day="0"]'); tap('#go'); tap('#pageIn .mach'); await $q('#box .machb').decode(); return { o, fiche: txt('#boxIn') };
  });
  assert.ok(r.o.length > 40); assert.deepEqual(r.o.filter(x => x[1] && x[2] < 600), []);
  assert.deepEqual([...new Set(r.o.filter(x => !x[1]).map(x => x[0]))].sort(), ['Curl au pupitre machine', 'Hollow hold', 'Mountain climbers croisés', 'Planche', 'Relevés de genoux à la chaise', 'Relevés de jambes']);
  assert.match(r.fiche, /^Presse à pectoraux Un siège et deux poignées à hauteur de poitrine\. .* Fermer Mettre ma photo$/);
}, { now: lundi, seed: { sport_prog: '"salle"' } });
test('ma photo d\'une machine : recadrée, gardée après fermeture, partagée entre exos, retirable, et une image absente ne laisse pas de cadre', async p => {
  const ouvre = () => p.run(async () => { tap('[data-tab="1"]'); tap('[data-day="1"]'); tap('#go'); await pause(200); }), vue = () => p.run(async () => { const i = $q('#pageIn .mach img'); await i.decode(); return [i.src.slice(0, 5), i.naturalWidth, i.naturalHeight]; });
  await ouvre();
  await p.run(async () => { tap('#pageIn .mach'); const c = document.createElement('canvas'); c.width = 900; c.height = 1600; const g = c.getContext('2d'); g.fillStyle = '#0a0'; g.fillRect(0, 0, 900, 1600); const b = await new Promise(r => c.toBlob(r, 'image/png')), d = new DataTransfer(); d.items.add(new File([b], 'a.png', { type: 'image/png' })); $q('#mP').files = d.files; $q('#mP').dispatchEvent(new Event('change', { bubbles: true })); await pause(500); });
  assert.match(await p.run(() => txt('#boxIn')), /Ta photo\. Fermer Changer ma photo Remettre l'image d'origine/); assert.deepEqual(await vue(), ['blob:', 800, 600]); assert.equal(await p.run(() => JSON.stringify(localStorage).includes('blob')), false);
  await p.go('accueil.html'); await sleep(300); assert.deepEqual(await p.run(async () => { tap('[data-tab="1"]'); await pause(300); if (!$q('#pageIn .mach')) tap('#go'); await pause(300); const i = $q('#pageIn .mach img'); await i.decode(); return i.src.slice(0, 5); }), 'blob:');
  await p.run(async () => { tap('#pageIn .mach'); tap('[data-act="machNo"]'); await pause(300); }); assert.equal((await vue())[0], 'http:'); assert.match(await p.run(() => txt('#boxIn')), /Mettre ma photo/);
  assert.equal(await p.run(async () => { const m = $q('#pageIn .mach'); m.querySelector('img').src = 'machines/rien.webp'; await pause(300); return getComputedStyle(m).display; }), 'none');
}, { now: lundi, seed: { sport_prog: '"salle"' } });
test('combien en prendre : le dîner compte ce qui reste de la journée, le choix du repas reste possible', async p => {
  // Son risotto : 1 127 g, 1 951 kcal, 217 g de glucides, 77 de lipides. Il reste 1 815 kcal, 140 et 68.
  const r = await p.run(async () => {
    const voir = () => [txt('#ckGo'), txt('#ckMx'), $q('#ckDay .on').textContent.replace(/\s+/g, ' '), txt('#rSum')], ouvre = m => { tap(`[data-meal="${m}"]`); tap('[data-mode="1"]'); tap('#fRes .food'); }, ferme = () => { tap('[data-act="recX"]'); tap('[data-act="addX"]'); }, o = {};
    tap('[data-tab="2"]'); ouvre(2); o.soir = voir(); tap('[data-ref="0"]'); o.repas = voir(); o.brouillon = localStorage.sport_cook; tap('[data-ref="1"]'); o.retour = voir(); ferme();
    ouvre(3); o.colla = voir()[2]; ferme(); await pause(400); ouvre(1); o.midi = voir(); return o;
  });
  assert.match(r.soir[0], /^Il reste 1 815 kcal sur la journée$/); assert.match(r.soir[1], /Sans rien dépasser 6[45] % du plat, bloqué par les glucides 72\d g .*Jusqu'aux calories 93 % du plat 1 04\d g/); assert.equal(r.soir[2], 'Journée : 1 815 kcal'); assert.match(r.soir[3], /Calories 1 951 \+136/);
  assert.match(r.repas[0], /^Il reste 663 kcal pour le dîner$/); assert.match(r.repas[1], /27 % du plat, bloqué par les lipides 30\d g .*34 % du plat 38\d g/); assert.equal(r.brouillon, undefined); assert.deepEqual(r.retour, r.soir);
  assert.match(r.colla, /^Collations : 133 kcal/); assert.match(r.midi[2], /^Déjeuner : 398 kcal/);
}, { seed: { sport_food_goal: { k: 2650, p: 220, c: 239, f: 83, r: [30, 40, 25, 5] }, sport_recipes: [{ rid: 9, n: 'Risotto', parts: 1, w: 0, items: [{ n: 'Base', b: '', k: 173.1, p: 7, c: 19.25, f: 6.83, u: '', s: null, x: 0, q: 1127 }] }], sport_food: { [day(0)]: [{ n: 'Hipro', b: '', k: 173, p: 30, c: 14, f: 1, u: '', q: 100, m: 0 }, { n: 'Midi', b: '', k: 662, p: 45, c: 85, f: 14, u: '', q: 100, m: 1 }] } } });
test('plat cuisiné : gardé pour plus tard, décompté, rendu si on se trompe', async p => {
  const reste = () => p.run(() => (data('dishes') || []).map(x => Math.round(x.left * 1000) / 1000)), page = m => p.run(m => { for (const [l, x] of [['rec', 'recX'], ['add', 'addX']]) if ($q('#' + l).classList.contains('on')) tap(`[data-act="${x}"]`); tap('[data-tab="2"]'); tap(`[data-meal="${m}"]`); }, m);
  // Midi : on cuisine avec d'autres poids, on ne mange rien
  await page(1); await p.run(() => { tap('[data-mode="1"]'); tap('#fRes .food'); type('[data-ig="0"]', '1200'); tap('[data-act="cookLater"]'); });
  assert.deepEqual(await reste(), [1]); assert.equal(await p.run(() => data('recipes')[0].items[0].q), 1000); assert.equal(await p.run(() => Object.keys(data('food') || {}).length), 0);
  // Soir : il est en haut de la liste, on en prend la moitié
  await page(2); assert.match(await p.run(() => txt('#fRes')), /^Déjà cuisiné Gratin Cuisiné aujourd'hui 1 200 g/);
  const s = await p.run(() => { tap('[data-dish]'); const o = [txt('#ckAv')]; tap('[data-sh="0.5"]'); o.push(txt('#rSum')); tap('[data-act="cookGo"]'); return o; });
  assert.match(s[0], /Il en reste 100 %, 1 200 g/); assert.match(s[1], /Calories 1 200/); assert.deepEqual(await reste(), [0.5]);
  // Le reste : moitié de ce qui reste ; le maximum aussi parle du reste
  await page(2); const t = await p.run(() => { const o = [txt('#fRes')]; tap('[data-dish]'); tap('[data-sh="0.5"]'); tap('[data-ref="0"]'); o.push($q('#cE').value, txt('#ckMx')); return o; });
  assert.match(t[0], /il en reste 50 % 600 g/); assert.equal(t[1], '300'); assert.match(t[2], /50 % du reste 300 g/);
  await p.run(() => tap('[data-act="cookGo"]')); assert.deepEqual(await reste(), [0.25]);
  // Le + allumé annule et rend la part ; un repas corrigé puis supprimé aussi
  await p.run(() => tap('#fRes .row .round.on')); assert.deepEqual(await reste(), [0.5]);
  await p.run(() => { tap('[data-act="addX"]'); tap('[data-item="0"]'); }); assert.match(await p.run(() => txt('#ckAv')), /Il en reste 100 %/);
  await p.run(() => { type('#cE', '300'); tap('[data-act="cookGo"]'); }); assert.deepEqual(await reste(), [0.75]);
  await p.run(() => { tap('[data-item="0"]'); tap('[data-act="cookDel"]'); }); assert.deepEqual(await reste(), [1]);
  // Fini : il disparaît
  await page(3); await p.run(async () => { tap('[data-dish]'); tap('[data-act="cookToss"]'); }); assert.deepEqual(await reste(), [1]); await p.run(() => tap('[data-act="cookToss"]')); assert.deepEqual(await reste(), [0]); assert.doesNotMatch(await p.run(() => txt('#fRes')), /Déjà cuisiné/);
  // Un quart maintenant, le reste gardé
  await p.run(async () => { tap('[data-mode="1"]'); tap('#fRes .food'); tap('[data-sh="0.25"]'); tap('[data-act="cookRest"]'); await pause(5); tap('[data-act="cookGo"]'); }); assert.deepEqual(await reste(), [0.75, 0]);
}, { seed: { sport_food_goal: { k: 3600, r: [50, 0, 50, 0] }, sport_recipes: [{ rid: 9, n: 'Gratin', parts: 1, w: 0, items: [{ n: 'Base', b: '', k: 200, p: 10, c: 20, f: 8, u: '', s: null, x: 0, q: 1000 }] }] } });
test('plat cuisiné la veille : toujours là, et la copie du repas ne prend rien dessus', async p => {
  const r = await p.run(async () => { const o = {}; tap('[data-tab="2"]'); tap('[data-copy="1"]'); o.f = data('food'); o.d = data('dishes')[0].left; tap('[data-meal="2"]'); o.l = txt('#fRes'); type('#fq', 'grat'); await pause(100); o.q = txt('#fRes'); type('#fq', 'zzz'); await pause(100); o.z = txt('#fRes'); return o; });
  assert.equal(r.f[day(0)][0].ck.did, undefined); assert.equal(r.f[day(1)][0].ck.did, 5); assert.equal(r.d, 0.6); assert.match(r.l, /Gratin Cuisiné hier, il en reste 60 % 600 g/); assert.match(r.q, /Déjà cuisiné Gratin/); assert.doesNotMatch(r.z, /Déjà cuisiné/);
}, { seed: { sport_dishes: [{ did: 5, rid: 9, n: 'Gratin', d: day(1), items: [{ n: 'Base', b: '', k: 200, p: 10, c: 20, f: 8, u: '', s: null, x: 0, q: 1000 }], parts: 1, w: 0, y: 0, left: 0.6 }],
  sport_food: { [day(1)]: [{ n: 'Gratin', b: 'Recette', k: 200, p: 10, c: 20, f: 8, u: '', s: ['1 part', 1000], x: 0, rid: 9, q: 400, m: 1, ck: { i: [{ n: 'Base', b: '', k: 200, p: 10, c: 20, f: 8, u: '', s: null, x: 0, q: 1000 }], w: 0, y: 0, s: 0, p: 1, did: 5, fr: 0.4 } }] } } });
test('détail d\'un repas : même répartition que Yazio, dépassement, ajout', async p => {
  const r = await p.run(async () => { const o = []; tap('[data-tab="2"]'); for (const m of [0, 1, 2, 3]) { tap(`[data-msee="${m}"]`); o.push(txt('#boxIn')); o.push([...document.querySelectorAll('.part u')].map(e => e.style.width)); $q('#box').close(); } tap('[data-msee="1"]'); tap('[data-act="mealAdd"]'); await pause(300); return [...o, txt('#addT')]; });
  assert.match(r[0], /30 % de ta journée Calories 110 \/ 795 kcal Protéines 6 \/ 66 g Glucides 16 \/ 72 g Lipides 3 \/ 25 g/);
  assert.match(r[2], /Calories 1 200 \/ 1 060 kcal, \+140 Protéines 44 \/ 88 g Glucides 98 \/ 96 g, \+2 Lipides 72 \/ 33 g, \+39/); assert.deepEqual(r[3], ['100%', '50%', '100%', '100%']);
  assert.match(r[4], /0 \/ 663 kcal .*0 \/ 55 g .*0 \/ 60 g .*0 \/ 21 g/); assert.match(r[6], /0 \/ 133 kcal .*0 \/ 11 g .*0 \/ 12 g .*0 \/ 4 g/); assert.equal(r[8], 'Déjeuner');
}, { seed: { sport_food_goal: { k: 2650, p: 220, c: 240, f: 83 }, sport_food: { [day(0)]: [{ n: 'Skyr Fraise', b: '', k: 55, p: 3, c: 8, f: 1.5, u: '', q: 200, m: 0 }, { n: 'Kazdal', b: '', k: 1200, p: 44, c: 98, f: 72, z: 1, q: 100, m: 1 }] } } });
const NUIT = {"sport_prog":"\"salle\"","sport_water":{"2026-12-26":100},"sport_body":[{"d":"2026-12-26","v":80}],"sport_food":{"2026-12-26":[{"n":"Riz","b":"","k":130,"p":3,"c":28,"f":0,"u":"","q":100,"m":1}]},"sport_steps":{"2026-12-26":{"s":4000}}};
test('exo de remplacement : son poids et ses records à lui, retour possible, jamais deux fois le même', async p => {
  const r = await p.run(async () => {
    const o = {}, now = Date.now; let k = 0; const skip = () => { k += 1000; Date.now = () => now() + k; }, main = () => { skip(); tap('#main'); }, set = () => { main(); main(); }, exo = () => { set(); set(); set(); }, h = () => $q('#pageIn h2').textContent;
    tap('[data-tab="1"]'); tap('#go'); await pause(300); o.avant = txt('.swap'); tap('[data-act="swap"]'); o.apres = [h(), txt('.swap'), $q('#pageIn .weight input').value];
    tap('[data-act="swap"]'); o.retour = h(); tap('[data-act="swap"]'); type('#pageIn .weight input', '20'); done(); main(); skip(); tap('[data-act="undo"]'); await pause(20);
    o.annule = !!$q('#pageIn [data-act="swap"]'); tap('[data-act="swap"]'); o.trace = Object.keys(data('live').sets); tap('[data-act="swap"]');
    set(); o.entame = !!$q('#pageIn .swap'); set(); main(); // repos avant l'exo 2 : on le change depuis la fiche
    tap('[data-act="prep"]'); tap('#box [data-act="swap"]'); await pause(20); o.prep = [txt('#box h2'), $q('#rT').textContent, $q('#live').getAttribute('data-phase')]; $q('#box').close(); main(); exo();
    exo(); exo(); tap('#pageIn [data-act="swap"]'); o.nuque = h(); exo(); o.second = txt('.swap'); tap('#pageIn [data-act="swap"]'); o.bras = h(); set(); set(); main(); Date.now = now;
    o.fin = txt('.recap'); const l = data('log'); o.log = Object.keys(l[l.length - 1].s); o.w = data('weights'); await pause(400); tap('#main'); tap('[data-tab="3"]'); o.prog = txt('#exos'); return o;
  });
  assert.match(r.avant, /Machine prise ou absente Développé couché haltères Faire celui-là Plus tard/); assert.equal(r.apres[0], 'Développé couché haltères'); assert.match(r.apres[1], /À la place de l'exo prévu Presse à pectoraux Revenir à celui-là/); assert.equal(r.apres[2], '');
  assert.equal(r.retour, 'Presse à pectoraux'); assert.equal(r.annule, true); assert.deepEqual(r.trace, []); assert.equal(r.entame, false);
  assert.deepEqual(r.prep, ['Écarté à la machine', 'Ensuite, écarté à la machine', 'rest']); assert.equal(r.nuque, 'Extension nuque haltère'); assert.match(r.second, /Extension nuque à un bras/); assert.equal(r.bras, 'Extension nuque à un bras');
  assert.deepEqual(r.log, ['dev-couche-halt', 'pec-deck', 'dev-epaules', 'elev-lat', 'nuque-haltere', 'nuque-un-bras']); assert.equal(r.w['presse-pecs'], 60); assert.equal(r.w['dev-couche-halt'], 20); assert.doesNotMatch(r.fin, /Presse à pectoraux/);
  assert.match(r.prog, /Presse à pectoraux Record : 60 kg.*Développé couché haltères Record : 20 kg/); assert.doesNotMatch(r.prog, /Extension nuque haltère/);
}, { now: lundi, seed: { sport_prog: '"salle"', sport_weights: { 'presse-pecs': 60 }, sport_log: [{ d: day(8), p: 'salle', day: 0, total: 1800, ex: { 'presse-pecs': 300 }, s: { 'presse-pecs': [[10, 60], [10, 60], [10, 60]] } }] } });
test('exo de remplacement : chaque exo de la salle qui en propose un l\'ouvre vraiment, et une séance fermée le garde', async p => {
  const r = await p.run(async () => {
    const o = []; for (let d = 0; d < 4; d++) { tap('[data-tab="1"]'); tap(`[data-day="${d}"]`); tap('#go'); const n = $q('#segs').children.length;
      for (let i = 0; i < n; i++) { const a = $q('#pageIn h2').textContent, b = $q('#pageIn [data-act="swap"]'); if (b) { const v = $q('.swap p').textContent; b.click(); o.push([a, v, $q('#pageIn h2').textContent, document.querySelectorAll('#pageIn .how li').length]); tap('#pageIn [data-act="swap"]'); if ($q('#pageIn h2').textContent !== a) o.push(['pas de retour', a]); } if ($q('#later')) tap('#later'); }
      tap('[data-act="quit"]'); if ($q('#quitBox').open) tap('[data-act="drop"]'); await pause(400); }
    tap('[data-day="0"]'); tap('#go'); tap('#pageIn [data-act="swap"]'); return o; });
  assert.deepEqual(r.filter(x => x.length < 4), []); assert.equal(r.length, 22, JSON.stringify(r.map(x => x[0]))); r.forEach(x => { assert.equal(x[1], x[2]); assert.notEqual(x[0], x[2]); assert.equal(x[3], 3); });
  await p.go('accueil.html'); assert.match(await p.run(async () => { tap('#go'); await pause(400); return txt('#pageIn'); }), /^Développé couché haltères.*Presse à pectoraux Revenir/);
}, { now: lundi, seed: { sport_prog: '"salle"' } });
const suivi = ({ n = 28, k = 2500, pente = -0.05, trou = () => 0, pese = i => i % 3 === 0 || i === n, bruit = () => 0, dec = 0 } = {}) => {
  const food = {}, body = []; for (let i = 0; i <= n; i++) { const d = day(n - i + dec); if (pese(i)) body.push({ d, v: Math.round((80 + pente * i + bruit(i)) * 100) / 100 }); food[d] = [{ n: 'Tout', b: '', k: trou(i) || k, p: 10, c: 10, f: 10, u: '', q: 100, m: 1 }]; }
  return { sport_food: food, sport_body: body, sport_food_goal: { k: 2650, p: 220, c: 240, f: 83, r: [30, 40, 25, 5] } }; };
test('objectif vérifié : dépense calculée, étape proposée, glucides ajustés, puis on attend 2 semaines', async p => {
  const r = await p.run(async () => { const o = {}; tap('[data-tab="2"]'); o.sans = txt('#fTune'); tap('#fDet [data-act="fgoal"]'); tap('#box [data-act="tune"]'); o.a = txt('#box'); tap('[data-tune="1"]'); await pause(20); o.b = txt('#box'); $q('#box').close(); o.bar = txt('#fTune');
    tap('#fTune [data-act="tune"]'); tap('[data-act="tuneNo"]'); await pause(250); o.non = [txt('#fTune'), data('food_goal').k]; tap('[data-tab="3"]'); tap('[data-view="1"]'); o.corps = txt('#bwE'); tap('#bwE'); tap('[data-act="tuneGo"]'); await pause(250); o.g = data('food_goal'); tap('#bwE'); o.c = txt('#box'); o.go = !!$q('[data-act="tuneGo"]');
    tap('[data-tune="1"]'); await pause(20); o.meme = !!$q('[data-act="tuneGo"]'); $q('#box').close(); tap('[data-tab="2"]'); o.fin = txt('#fTune'); return o; });
  assert.equal(r.sans, ''); assert.match(r.a, /Tu manges 2 500 kcal par jour Ton poids −0,[34] kg par semaine Tu dépenses environ 2 900 kcal par jour.*Choisis ton but/); // 2 500 + 0,05 × 7 700 = 2 885
  assert.match(r.b, /Passe de 2 650 à 2 850 kcal par jour\. Le but est autour de 3 100.*glucides passent de 240 à 290 g/); assert.match(r.bar, /2 650 kcal, ce n'est pas assez pour prendre du muscle Voir/);
  assert.deepEqual(r.non, ['', 2650]); assert.equal(r.corps, 'Tu dépenses environ 2 900 kcal par jour'); assert.deepEqual(r.g, { k: 2850, p: 220, c: 290, f: 83, r: [30, 40, 25, 5] });
  assert.match(r.c, /Objectif changé il y a peu/); assert.equal(r.go, false); assert.equal(r.meme, false); assert.equal(r.fin, '');
}, { seed: suivi() });
const lu = (a, s, re) => async (p, b) => { const q = await b.page({ seed: { ...s, sport_tune: { a } } }); try { assert.match(await q.run(() => { tap('[data-tab="3"]'); tap('[data-view="1"]'); tap('#bwE'); return txt('#box'); }), re); assert.deepEqual(q.errors, []); } finally { await q.close(); } };
test('objectif vérifié : stable et perte de gras', async (p, b) => {
  await lu(0, suivi({ k: 2650, pente: 0 }), /Ton poids stable.*Tes 2 650 kcal sont bons/)(p, b);
  await lu(-1, suivi({ k: 2650, pente: 0 }), /Passe de 2 650 à 2 450 kcal.*autour de 2 200.*de 240 à 190 g/)(p, b); // 2 650 − 0,5 % de 80 kg par semaine = 2 210
});
test('objectif vérifié : se tait tant qu\'il ne sait pas', async (p, b) => {
  await lu(1, {}, /Tout démarre à ta première pesée.*Pesées 0 sur 6/)(p, b);
  await lu(1, suivi({ n: 9 }), /Pesées 4 sur 6 Période couverte 9 sur 18 jours Jours de repas bien notés 9 sur 14/)(p, b);
  await lu(1, suivi({ trou: i => i % 2 && 900 }), /bien notés 14 sur 19 Une journée sous 1 600 kcal/)(p, b); // un jour sur deux noté à moitié
  await lu(1, suivi({ trou: i => i % 9 === 1 && 900 }), /Tu manges 2 500 kcal/)(p, b); // quelques jours à moitié : écartés de la moyenne
  await lu(1, suivi({ bruit: i => i % 2 ? 1.6 : -1.6 }), /varient trop/)(p, b);
  await lu(1, suivi({ dec: 9, n: 19 }), /dernière pesée date du .* Pèse-toi/)(p, b);
});
test('après minuit : la journée continue, un bouton passe au lendemain et on peut revenir', async p => {
  const cle = k => p.run(k => Object.keys(data(k) || {}).sort(), k);
  assert.match(await p.run(() => txt('#tab0')), /^Samedi 26 décembre Ta journée de samedi continue Passer à dimanche/i);
  await p.run(() => { tap('[data-tab="2"]'); tap('[data-act="eat"]'); }); assert.equal(await p.run(() => txt('#addT')), 'Dîner');
  await p.run(async () => { type('#fq', 'pomme'); await pause(150); tap('#fRes .round'); tap('[data-act="addX"]'); tap('[data-lane="4"]'); tap('[data-pour="25"]'); });
  assert.deepEqual(await cle('food'), ['2026-12-26']); assert.equal(await p.run(() => data('food')['2026-12-26'].length), 2); assert.deepEqual(await p.run(() => data('water')), { '2026-12-26': 125 });
  const r = await p.run(() => { const o = [txt('#fNight'), txt('#fDay')]; tap('#fNight [data-act="night"]'); o.push(txt('#fNight'), data('night'), $q('#tab2 .meal').parentNode.innerText); return o; });
  assert.equal(r[0], 'Ta journée de samedi continue Passer à dimanche'); assert.equal(r[1], "Aujourd'hui"); assert.equal(r[2], 'Journée de dimanche commencée Revenir à samedi'); assert.equal(r[3], '2026-12-27'); assert.doesNotMatch(r[4], /Pomme/);
  assert.match(await p.run(() => { tap('[data-tab="0"]'); return txt('#tDate'); }), /dimanche 27 décembre/i);
  assert.match(await p.run(() => { tap('#tNight [data-act="night"]'); return txt('#tDate'); }), /samedi 26 décembre/i);
  for (const t of [1, 3]) await p.run(t => tap(`[data-tab="${t}"]`), t);
}, { now: '2026-12-27T00:40:00', seed: NUIT });
test('après 5 h et avant minuit : rien ne change, le vrai jour', async (p, b) => {
  assert.match(await p.run(() => txt('#tDate')), /dimanche 27 décembre/i); assert.equal(await p.run(() => $q('#tNight').innerHTML + $q('#fNight').innerHTML), '');
  for (const [now, jour, barre] of [['2026-12-27T04:59:00', /samedi 26/i, 1], ['2026-12-26T23:59:00', /samedi 26/i, 0], ['2027-01-01T01:00:00', /jeudi 31 décembre/i, 1], ['2026-12-28T00:30:00', /dimanche 27/i, 1]]) {
    const q = await b.page({ now, seed: { ...NUIT, sport_night: '"2026-12-20"' } }); assert.match(await q.run(() => txt('#tDate')), jour); assert.equal(await q.run(() => !!$q('#tNight .night')), !!barre); assert.deepEqual(q.errors, []); await q.close();
  }
}, { now: '2026-12-27T05:00:00', seed: NUIT });
test('après minuit : la barre tient sur les petits écrans', async (p, b) => {
  for (const w of [320, 375]) { const q = await b.page({ now: '2026-12-31T00:40:00', w, h: 568, seed: NUIT, calm: 1 }); // mercredi vers jeudi : les noms les plus longs
    for (const t of [0, 2]) { const o = await q.run(t => { tap(`[data-tab="${t}"]`); const r = $q(`#tab${t} .night`).getBoundingClientRect(), c = $q(`#tab${t} .night .pill`).getBoundingClientRect(); return [r.left, r.right, c.right, c.height, document.documentElement.scrollWidth]; }, t); assert.ok(o[0] >= 0 && o[1] <= w && o[2] <= o[1] + 0.5 && o[3] >= 44 && o[4] <= w, w + ' ' + o); }
    await q.close(); }
}, { now: '2026-12-31T00:40:00', seed: NUIT });
const perso = () => ({ sport_log: [{ d: day(1), p: 'barre', day: 0, total: 1800, ex: { 'b-planche': 100 }, s: { 'b-planche': [[40, 0]] } }], sport_body: [{ d: day(1), v: 80 }], sport_food: { [day(1)]: [{ n: 'Riz', b: '', k: 155, p: 3, c: 33, f: 1, q: 100, m: 1 }] } });
// Le vrai service, sur un dossier jetable
async function service(origin) {
  const dir = mkdtempSync(join(tmpdir(), 'sport-nuage-')), code = newCode(dir), f = join(dir, 'reglages.json');
  writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), origines: [origin.replace(/\/$/, '')] }));
  let srv, port = 0; const up = async () => { srv = create(dir); await new Promise(r => srv.listen(port, '127.0.0.1', r)); port = srv.address().port; }, down = () => new Promise(r => { srv.close(r); srv.closeAllConnections(); });
  await up();
  const all = () => readdirSync(join(dir, 'versions')).filter(x => x.endsWith('.json')).sort().map(x => JSON.parse(readFileSync(join(dir, 'versions', x), 'utf8')));
  return { url: `http://127.0.0.1:${port}`, code, all, up, down, end: async () => { await down().catch(() => {}); rmSync(dir, { recursive: true, force: true }); } };
}
test('connexion au serveur : la réponse se voit toujours, clavier fermé, et la touche Entrée marche', async p => {
  const r = await p.run(async () => {
    const o = {}, enter = id => $q(id).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })), err = () => { const e = $q('#cErr'), b = e.getBoundingClientRect(); return e.hidden ? null : [e.textContent, b.top >= 0 && b.bottom <= innerHeight, document.activeElement.tagName !== 'INPUT']; };
    tap('[data-act="cfg"]'); tap('#box [data-act="cloud"]'); await pause(700); $q('#aA').focus();
    tap('[data-act="cloudOn"]'); o.vide = err();
    type('#aA', ' Sport. exemple.invalid. '); enter('#aA'); o.suivant = document.activeElement.id;
    type('#aC', 'abcd-1234-ABCD-1234-ABCD-123'); o.compte = $q('#aC').previousElementSibling.textContent; enter('#aC'); o.court = err();
    type('#aC', 'abcd-1234-ABCD-1234-ABCD-1234'); enter('#aC'); o.bouton = txt('[data-act="cloudOn"]'); for (let i = 0; i < 240 && $q('#cErr').hidden; i++) await pause(50); o.mort = err(); o.fin = txt('[data-act="cloudOn"]');
    return o;
  });
  assert.deepEqual(r.vide, ['Adresse à vérifier, par exemple sport.exemple.fr', true, true]); assert.equal(r.suivant, 'aC'); assert.equal(r.compte, 'Code, 23 sur 24');
  assert.deepEqual(r.court, ['Le code fait 24 caractères, il y en a 23.', true, true]); assert.equal(r.bouton, 'Connexion…'); assert.deepEqual(r.mort, ["Serveur injoignable. Vérifie l'adresse et le réseau.", true, true]); assert.equal(r.fin, 'Connecter');
});
const joindre = async (u, c) => { tap('[data-act="cfg"]'); tap('#box [data-act="cloud"]'); type('#aA', u); type('#aC', c); tap('[data-act="cloudOn"]'); for (let i = 0; i < 60 && $q('#aA') && $q('#cErr').hidden; i++) await pause(50); await pause(250); return txt('#boxIn'); };
const attendre = async (f, m) => { for (let i = 0; i < 100; i++) { if (await f()) return; await sleep(50); } throw new Error('trop long : ' + m); };
test('sauvegarde automatique : envoi, coupure, reprise, puis récupération sur un téléphone neuf', async (p, b) => {
  const s = await service(p.base);
  try {
    assert.match(await p.run(joindre, 'pas une adresse', s.code), /Adresse à vérifier/); await p.run(() => $q('#box').close());
    assert.match(await p.run(joindre, s.url, 'ABCD'), /il y en a 4/); await p.run(() => $q('#box').close());
    assert.match(await p.run(joindre, s.url, '0'.repeat(24)), /Code refusé/); assert.equal(await p.run(() => localStorage.sport_cloud), undefined); await p.run(() => $q('#box').close());
    assert.match(await p.run(joindre, s.url, s.code.toLowerCase()), /Sauvegarder maintenant/);
    await attendre(() => s.all().length === 1, 'premier envoi'); const v = s.all()[0];
    assert.equal(v.data.log.length, 1); assert.deepEqual(v.data.food, perso().sport_food); assert.ok(!JSON.stringify(v).includes(s.code.replace(/-/g, '')));
    await sleep(150); assert.match(await p.run(() => txt('#cStat')), /Dernier envoi aujourd'hui/);
    // rien de neuf : rien ne part ; une pesée : part quand on quitte l'appli
    await p.run(async () => { $q('#box').close(); document.dispatchEvent(new Event('visibilitychange')); await pause(300); }); assert.equal(s.all().length, 1);
    await p.run(() => { tap('[data-act="bw"]'); type('#box .weight input', '79'); done(); tap('[data-act="bwSave"]'); document.dispatchEvent(new Event('visibilitychange')); }); await attendre(() => s.all().length === 2, 'pesée');
    assert.equal(s.all()[1].data.body.at(-1).v, 79);
    // serveur coupé : l'appli continue, puis rattrape
    await s.down(); const off = await p.run(async () => { tap('[data-pour="25"]') ; document.dispatchEvent(new Event('visibilitychange')); for (let i = 0; i < 80 && !data('cloud').err; i++) await pause(50); return { c: data('cloud'), w: data('water') }; });
    assert.equal(off.c.err, -1); assert.equal(Object.keys(off.w).length, 1);
    await s.up(); await p.run(() => window.dispatchEvent(new Event('online'))); await attendre(() => s.all().length === 3, 'rattrapage'); await sleep(150); assert.equal(await p.run(() => data('cloud').err), 0);
    const n = await b.page({}); const m = await n.run(joindre, s.url, s.code); assert.match(m, /Une sauvegarde existe déjà/); assert.match(m, /1 séance, 1 jour de repas, 2 pesées/); assert.match(m, /Commencer à zéro/);
    await n.run(async () => { tap('[data-act="cloudGet"]'); for (let i = 0; i < 60 && !$q('[data-act="restore"]'); i++) await pause(50); }); assert.equal(await n.run(() => localStorage.sport_log), undefined);
    await n.run(() => tap('[data-act="restore"]')).catch(() => {}); await sleep(700);
    assert.match(await n.run(() => txt('#tW')), /79 kg/); assert.deepEqual(await n.run(() => [data('log').length, !!data('cloud').c]), [1, true]); assert.deepEqual(n.errors, []); await n.close();
    // revenir à une version d'avant ne perd pas la plus récente
    const l = await p.run(async () => { tap('[data-act="cfg"]'); tap('#box [data-act="cloud"]'); tap('[data-act="cloudList"]'); for (let i = 0; i < 60 && !$q('#box [data-act="cloudGet"]'); i++) await pause(50); return [...document.querySelectorAll('#box [data-act="cloudGet"]')].map(x => x.innerText); });
    assert.equal(l.length, 3); assert.match(l[2], /1 pesée/);
    await p.run(async () => { tap([...document.querySelectorAll('#box [data-act="cloudGet"]')].pop()); for (let i = 0; i < 60 && !$q('[data-act="restore"]'); i++) await pause(50); tap('[data-act="restore"]'); }).catch(() => {}); await sleep(700);
    assert.equal(await p.run(() => data('body').at(-1).v), 80); assert.ok(s.all().some(x => x.data.body.at(-1).v === 79));
    // déconnexion : plus rien ne part
    await p.run(() => { tap('[data-act="cfg"]'); tap('#box [data-act="cloud"]'); tap('[data-act="cloudOff"]'); tap('[data-act="cloudOff"]'); $q('#box').close(); }); await sleep(200); const k = s.all().length;
    await p.run(async () => { tap('[data-pour="25"]'); document.dispatchEvent(new Event('visibilitychange')); await pause(400); }); assert.equal(s.all().length, k); assert.equal(await p.run(() => localStorage.sport_cloud), undefined);
  } finally { await s.end(); }
}, { seed: perso(), calm: 1 });
test('sauvegarde automatique : deux téléphones remplis, on choisit, et un téléphone vide n\'écrase rien', async (p, b) => {
  const s = await service(p.base);
  try {
    await p.run(joindre, s.url, s.code); await attendre(() => s.all().length === 1, 'envoi');
    const e = await b.page({ calm: 1 }); assert.match(await e.run(joindre, s.url, s.code), /Commencer à zéro/); await e.run(async () => { tap('[data-act="cloudKeep"]'); await pause(300); tap('[data-act="cloudNow"]'); await pause(400); }); assert.equal(s.all().length, 1); assert.deepEqual(e.errors, []); await e.close();
    const o = await b.page({ calm: 1, seed: { sport_body: [{ d: day(0), v: 70 }] } }); assert.match(await o.run(joindre, s.url, s.code), /choisis ce que tu gardes/); assert.equal(s.all().length, 1);
    await o.run(() => tap('[data-act="cloudKeep"]')); await attendre(() => s.all().length === 2, 'second téléphone'); assert.equal(await o.run(() => data('body')[0].v), 70); assert.equal(new Set(s.all().map(x => x.dev)).size, 2); await o.close();
  } finally { await s.end(); }
}, { seed: perso(), calm: 1 });
test('sauvegarde automatique : prévient au bout d\'une semaine sans envoi, pas avant', async (p, b) => {
  const c = n => ({ u: 'http://127.0.0.1:9', c: '0'.repeat(24), dev: 'aaaaaaaa', on: Date.now() - 20 * 864e5, at: Date.now() - n * 864e5, h: '', err: -1 });
  const see = async n => { const q = await b.page({ seed: { ...perso(), sport_cloud: c(n) } }); const r = await q.run(() => [$q('#tB').hidden, $q('#tB').textContent]); await q.close(); return r; };
  assert.equal((await see(3))[0], true); const r = await see(9); assert.equal(r[0], false); assert.match(r[1], /ne passe plus/);
});
test('hors ligne : l\'appli s\'ouvre quand même', async (p, b) => {
  await p.run(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await pause(50); await pause(300); });
  b.net.down = true;
  try { await p.go('accueil.html'); assert.match(await p.run(() => txt('#go')), /Commencer la séance/); assert.match(await p.run(async () => { tap('[data-act="eat"]'); await pause(900); type('#fq', 'babybel'); await pause(1200); return txt('#fRes'); }), /Produits du commerce .*Babybel/i); await p.go('barre.html'); await sleep(900); assert.match(await p.run(() => txt('#go')), /Commencer la séance/); } finally { b.net.down = false; }
}, { now: lundi });
test('anciennes adresses : ouvrent l\'appli, et les Réglages n\'en parlent plus', async p => {
  for (const u of ['index.html', 'barre.html']) { await p.go(u); await sleep(700); assert.equal(await p.run(() => location.pathname.split('/').pop()), 'accueil.html'); assert.match(await p.run(() => txt('#go')), /Commencer la séance/); }
  const r = await p.run(() => { const o = []; for (const c of [null, { u: 'https://sport.exemple.invalid', c: '0'.repeat(24), dev: '00000000', on: Date.now(), at: Date.now(), h: '', err: 0 }]) { if (c) localStorage.sport_cloud = JSON.stringify(c); tap('[data-act="cfg"]'); o.push([...document.querySelectorAll('#boxIn .opts b')].map(x => x.textContent)); $q('#box').close(); } return o; });
  assert.deepEqual(r, [['Programme', 'Objectif de calories', "Objectif d'eau", 'Objectif de pas', 'Sauvegarde automatique', 'Enregistrer un fichier', 'Restaurer une sauvegarde', 'Importer des recettes'], ['Programme', 'Objectif de calories', "Objectif d'eau", 'Objectif de pas', 'Sauvegarde automatique', 'Importer des recettes']]);
}, { now: lundi });

const rich = () => {
  const log = [], body = [], food = {}, water = {};
  for (let i = 60; i >= 1; i--) {
    if (i % 7 % 2) log.push({ d: day(i), p: 'barre', day: Math.floor(i / 2) % 4, total: 2400 + i * 7, ex: { 'b-dev-militaire': 300 }, s: { 'b-dev-militaire': [[10, 25 + 5 * Math.floor((60 - i) / 20)], [10, 25], [9, 25]] } });
    if (i % 4 === 0) body.push({ d: day(i), v: 80 - (60 - i) / 30 });
    food[day(i)] = [{ n: 'Riz', b: '', k: 150, p: 9, c: 33, f: 5, q: 1100 + i * 9, m: 1 }]; water[day(i)] = 150 + i % 5 * 25;
  }
  food[day(0)] = [{ n: 'Fromage blanc nature au lait demi-écrémé avec un nom vraiment très long', b: 'Une marque interminable', k: 75, p: 8, c: 4, f: 3, q: 1250, m: 0, u: 'ml' }];
  return { sport_log: log, sport_body: body, sport_food: food, sport_water: water, sport_food_goal: { k: 2200, p: 140, c: 250, f: 70 } };
};
// Le câble : il se pose là où il faut, suit la séance d'un onglet à l'autre, et s'endort
const glow = (x, y) => { const c = $q('#cable'), r = c.getBoundingClientRect(), k = c.width / r.width, g = c.getContext('webgl'), d = new Uint8Array(9 * 9 * 4); g.readPixels(Math.round((x - r.left) * k) - 4, c.height - Math.round((y - r.top) * k) - 5, 9, 9, g.RGBA, g.UNSIGNED_BYTE, d); let m = 0; for (let i = 3; i < d.length; i += 4) m = Math.max(m, d[i]); return m; };
test('câble : posé sur le bouton, les cinq fils, la courbe, le repos', async p => {
  const at = async (sel, fx, fy, dy = 0) => { const [x, y] = await p.run((s, fx, fy, dy) => { const r = $q(s).getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy + dy]; }, sel, fx, fy, dy); return p.run(glow, x, y); };
  await sleep(1300); assert.ok(await at('#go', 0.5, 0, 1) > 60); assert.ok(await at('#go', 0.5, 1, -1) > 60); assert.equal(await at('#tF', 0.5, 0.5), 0);
  await p.run(() => tap('[data-tab="2"]')); await sleep(1500);
  for (let i = 0; i < 5; i++) { const v = +await p.run(i => $q(`[data-lane="${i}"]`).getAttribute('data-p'), i); assert.ok(await at(`[data-lane="${i}"]`, v, 1, -1) > 150, 'fil ' + i); }
  await p.run(() => window.scrollTo(0, 200)); await sleep(150); assert.ok(await at('[data-lane="4"]', +await p.run(() => $q('[data-lane="4"]').getAttribute('data-p')), 1, -1) > 150, 'suit le défilement');
  await p.run(() => { tap('[data-tab="3"]'); tap('[data-view="1"]'); }); await sleep(1500);
  const c = await p.run(() => { const e = $q('#bwC'), r = e.getBoundingClientRect(), l = e._c.line[e._c.line.length - 1]; return [r.left + 3 + (r.width - 60) * l[0], r.top + 18 + (r.height - 56) * l[1]]; }); assert.ok(await p.run(glow, ...c) > 200);
  await p.run(async () => { tap('[data-tab="0"]'); await pause(400); tap('#go'); await pause(400); tap('#main'); }); await sleep(1500); assert.ok(await at('#wave', 0.05, 0.5) + await at('#wave', 0.05, 0.5, 10) + await at('#wave', 0.05, 0.5, -10) > 60);
}, { now: lundi, seed: rich() });
test('séance : on peut aller voir ses repas pendant le repos, le chrono suit', async p => {
  const r = await p.run(async () => {
    const o = {}; tap('#go'); await pause(400); tap('#main'); await pause(400); tap('[data-tab="2"]'); o.live = $q('#live').classList.contains('on'); o.tab = txt('#sea'); o.meals = !$q('#home').inert;
    tap('[data-act="eat"]'); o.caches = getComputedStyle($q('.tabs')).pointerEvents; tap('[data-act="addX"]'); await pause(1100); o.tab2 = txt('#sea');
    tap('[data-tab="0"]'); o.go = txt('#go'); tap('#go'); o.back = [$q('#live').classList.contains('on'), $q('#live').getAttribute('data-phase'), $q('[data-tab="1"]').getAttribute('aria-current')]; o.n = data('live').set; return o;
  });
  assert.equal(r.live, false); assert.match(r.tab, /^[01]:\d\d$/); assert.notEqual(r.tab, r.tab2); assert.equal(r.meals, true); assert.equal(r.go, 'Reprendre la séance'); assert.equal(r.back[0], true); assert.equal(r.back[1], 'rest'); assert.ok(r.back[2]); assert.equal(r.n, 2);
}, { now: lundi });
test('câble : revient si l\'iPhone reprend la puce graphique, et marche sans elle', async (p, b) => {
  await sleep(1300); const at = q => q.run(() => { const r = $q('#go').getBoundingClientRect(); return [r.left + r.width / 2, r.top + 1]; });
  await p.run(async () => { $q('#cable').getContext('webgl').getExtension('WEBGL_lose_context').loseContext(); await pause(200); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(1300);
  assert.ok(await p.run(glow, ...await at(p)) > 60);
  const q = await b.page({ now: lundi, init: "const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function(k, o) { return k === 'webgl' ? null : g.call(this, k, o); };" }); await sleep(1300);
  const [x, y] = await at(q); assert.ok(await q.run((x, y) => { const c = $q('#cable'), r = c.getBoundingClientRect(), k = c.width / r.width; return Math.max(...c.getContext('2d').getImageData((x - r.left) * k - 4, (y - r.top) * k - 4, 9, 9).data.filter((v, i) => i % 4 === 3)); }, x, y) > 60); assert.deepEqual(q.errors, []); await q.close();
}, { now: lundi });
test('jours sans séance : repos, et le bon prochain jour', async (p, b) => {
  const see = async (now, seed = {}) => { const q = await b.page({ now, seed }); const r = await q.run(() => [txt('#tS'), $q('#go').hidden ? '' : txt('#go')]); assert.deepEqual(q.errors, []); await q.close(); return r; };
  const L = (d, n) => ({ d, p: 'salle', day: n, total: 1800, ex: {}, s: {} }), salle = { sport_prog: '"salle"' }, tout = { ...salle, sport_log: [L('2026-12-21', 0), L('2026-12-22', 1), L('2026-12-24', 2), L('2026-12-25', 3)] };
  assert.deepEqual(await see('2026-12-26T18:42:00', salle), ['Repos Prochaine séance lundi : Pecs, épaules et triceps Faire une séance quand même', 'Faire du cardio']);
  assert.deepEqual(await see('2026-12-23T10:00:00', { ...salle, sport_log: tout.sport_log.slice(0, 2) }), ['Repos Prochaine séance demain : Dos et biceps Faire une séance quand même', 'Faire du cardio']);
  assert.deepEqual(await see('2026-12-27T10:00:00', tout), ['Repos Semaine bouclée. Prochaine séance demain : Pecs, épaules et triceps', 'Faire du cardio']);
  const fait = await see('2026-12-25T20:00:00', tout); assert.match(fait[0], /Séance faite Jambes, bras et gainage .*Semaine bouclée\. Prochaine séance lundi : Pecs/); assert.equal(fait[1], 'Faire du cardio');
  assert.match((await see('2026-12-24T10:00:00', { ...salle, sport_log: tout.sport_log.slice(0, 2) }))[0], /séance 3 sur 4 Dos et biceps/);
  await p.run(() => tap('#tS [data-act="sess"]')); assert.equal(await p.run(() => txt('#dayTitle')), 'Pecs, épaules et triceps');
}, { now: '2026-12-26T18:42:00', seed: { sport_prog: '"salle"' } });
test('jour de repos : la ligne respire, se tire au doigt, et s\'arrête si les animations sont réduites', async p => {
  const y = () => p.run(() => { const c = $q('#cable'), g = c.getContext('webgl'), r = $q('#fgT').getBoundingClientRect(), q = c.getBoundingClientRect(), k = c.width / q.width, h = Math.round(300 * k), d = new Uint8Array(h * 4); g.readPixels(Math.round(120 * k), c.height - Math.round((r.top - 90 - q.top) * k) - h, 1, h, g.RGBA, g.UNSIGNED_BYTE, d); let s = 0, n = 0; for (let i = 0; i < h; i++) if (d[i * 4 + 3] > 150) { s += (h - i) / k; n++; } return n ? s / n : -1; });
  await sleep(7500); const a = []; for (let i = 0; i < 8; i++) { a.push(await y()); await sleep(300); } assert.ok(Math.min(...a) > 0); assert.ok(Math.max(...a) - Math.min(...a) > 3, a.join());
  const c = await p.run(() => { const r = $q('#fgT').getBoundingClientRect(); return r.top + r.height / 2; }), b0 = await y();
  await p.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: c }] }); for (let i = 1; i < 8; i++) { await p.S('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120, y: c + i * 9 }] }); await sleep(16); }
  await sleep(80); assert.ok(await y() - b0 > 25); await p.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await sleep(1500); const f = await y(); await sleep(600); assert.equal(await y(), f);
}, { now: '2026-12-26T18:42:00', seed: { sport_prog: '"salle"' } });
test('glisser : change d\'onglet, ou de jour sur la rangée des jours, sans gêner le reste', async p => {
  const T = (type, touchPoints) => p.S('Input.dispatchTouchEvent', { type, touchPoints });
  const go = async (sel, dx, dy = 0) => { const [x, y] = await p.run(s => { const r = (typeof s === 'string' ? $q(s) : 0).getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height / 2, 300)]; }, sel); const x0 = Math.max(60, Math.min(330, x - dx / 2)); await T('touchStart', [{ x: x0, y }]); for (let i = 1; i < 9; i++) { await T('touchMove', [{ x: x0 + dx * i / 8, y: y + dy * i / 8 }]); await sleep(16); } await T('touchEnd', []); await sleep(450); return p.run(() => [...document.querySelectorAll('.tabs button')].findIndex(b => b.getAttribute('aria-current'))); };
  assert.equal(await go('#tDate', 200), 0); assert.equal(await go('#tDate', -200), 1);
  assert.equal(await go('#days', -200), 1); assert.equal(await p.run(() => $q('#days [aria-pressed="true"]').getAttribute('data-day')), '1');
  assert.equal(await go('#list li:nth-child(3)', -200), 2); assert.equal(await go('[data-lane="1"]', -200), 3); assert.equal(await p.run(() => $q('[data-lane="1"]').getAttribute('aria-pressed')), 'false');
  assert.equal(await go('#pT', -200), 3); await p.run(() => { tap('[data-view="1"]'); }); await sleep(200); assert.equal(await go('#bwC', 200), 3, 'la courbe garde son geste');
  assert.equal(await go('#pT', 40, 150), 3, 'défiler ne change pas d\'onglet'); assert.equal(await go('#pT', 200), 2);
  await sleep(900); const [x, y] = await p.run(() => { const b = $q('[data-lane="0"]'), r = b.getBoundingClientRect(); return [r.left + r.width * b.getAttribute('data-p'), r.bottom - 1]; }); assert.ok(await p.run(glow, x, y) > 150, 'le câble arrive au bon endroit');
  await p.run(async () => { tap('[data-tab="1"]'); tap('#go'); await pause(400); tap('#main'); await pause(300); }); assert.equal(await go('#wave', 150), 1); assert.equal(await go('#left', -200), 2); assert.equal(await go('#fSum', 200), 1); assert.equal(await p.run(() => $q('#live').getAttribute('data-phase')), 'rest');
  await p.run(() => { tap('[data-tab="2"]'); tap('[data-act="eat"]'); }); await sleep(300); assert.equal(await go('#fRes', -200), 2);
}, { now: lundi, w: 393, h: 852, seed: rich() });
test('cardio : minutes converties en pas, chrono qui survit à une fermeture, paliers, et effacement', async (p, b) => {
  const nb = t => t.replace(/[\u202f\u00a0]/g, ' '), row = async () => nb(await p.run(() => txt('#tC')));
  assert.equal(await row(), 'Cardio 0 sur 6 000 pas');
  await p.run(() => { tap('#go'); }); assert.match(nb(await p.run(() => txt('#boxIn'))), /Il en manque 6 000 sur 6 000, soit 60 min de marche ou 27 min de vélo/);
  await p.run(async () => { type('#box .weight input', '45'); done(); tap('[data-act="moveAdd"]'); await pause(300); }); assert.equal(await row(), 'Cardio 10 000 pas, objectif atteint'); assert.equal(await p.run(() => $q('#go').hidden), true);
  await p.run(async () => { tap('#tC [data-act="cardio"]'); tap('[data-move="2"]'); tap('[data-act="moveGo"]'); await pause(300); const m = data('move'); m.t -= 20 * 6e4; localStorage.sport_move = JSON.stringify(m); }); await p.go('accueil.html'); await sleep(1300);
  assert.match(await row(), /^Marche en cours 20:0\d Terminer$/); await p.run(async () => { tap('[data-act="moveEnd"]'); await pause(300); }); assert.equal(await row(), 'Cardio 12 000 pas, objectif atteint');
  await p.run(async () => { tap('#tC [data-act="cardio"]'); tap('#box [data-act="pas"]'); type('#box .weight input', '4512'); done(); tap('[data-act="pasSave"]'); await pause(300); }); assert.equal(await row(), 'Cardio 16 512 pas, objectif atteint');
  await p.run(async () => { tap('#tC [data-act="cardio"]'); for (let i = 0; i < 2; i++) { tap('#box [data-act="moveDel"]'); tap('#box [data-act="moveDel"]'); } await pause(100); $q('#box').close(); }); assert.equal(await row(), 'Cardio 4 512 sur 6 000 pas');
  await p.run(async () => { tap('[data-tab="3"]'); tap('[data-view="1"]'); await pause(200); }); assert.match(nb(await p.run(() => txt('#cbR') + txt('#cbK'))), /4 512 pas.*objectif de 6 000 pas/);
  const goal = async (d, extra = {}) => { const q = await b.page({ now: '2026-12-26T18:42:00', seed: { sport_steps: { [d]: { s: 900 } }, ...extra } }); const t = nb(await q.run(() => txt('#tC'))); assert.deepEqual(q.errors, []); await q.close(); return t; };
  assert.match(await goal('2026-12-13'), /sur 6 000/); assert.match(await goal('2026-12-12'), /sur 8 000/); assert.match(await goal('2026-11-28'), /sur 10 000/); assert.match(await goal('2026-11-28', { sport_step_goal: 6000 }), /sur 6 000/);
}, { now: '2026-12-26T18:42:00', seed: { sport_prog: '"salle"' }, calm: 1 });
test('pas automatiques : code à part, réception, et pas de double compte', async (p, b) => {
  const s = await service(p.base), nb = t => t.replace(/[\u202f\u00a0]/g, ' ');
  try {
    assert.match(await p.run(() => { tap('#tC [data-act="cardio"]'); tap('#box [data-act="link"]'); return txt('#boxIn'); }), /Connecte-le d'abord/); await p.run(() => $q('#box').close());
    await p.run(joindre, s.url, s.code); await p.run(() => $q('#box').close());
    const c = await p.run(async () => { tap('#tC [data-act="cardio"]'); tap('#box [data-act="link"]'); tap('[data-act="linkNew"]'); for (let i = 0; i < 60 && !$q('[data-copytxt]'); i++) await pause(50); return [...document.querySelectorAll('[data-copytxt]')].map(x => x.getAttribute('data-copytxt')); });
    assert.match(c[0], /\/v1\/pas$/); assert.notEqual(c[1], s.code); assert.ok(!(await p.run(() => JSON.stringify(localStorage))).includes(c[1]));
    const r = await fetch(c[0], { method: 'POST', headers: { authorization: c[1] }, body: JSON.stringify({ pas: 4512.4 }) }); assert.equal(r.status, 200);
    await p.run(async () => { tap('[data-act="linkPull"]'); for (let i = 0; i < 60 && !/Derniers/.test(txt('#lStat')); i++) await pause(50); }); assert.match(await p.run(() => txt('#lStat')), /Derniers pas reçus aujourd'hui/);
    await p.run(async () => { $q('#box').close(); await pause(100); }); assert.equal(nb(await p.run(() => txt('#tC'))), 'Cardio 4 512 sur 6 000 pas', 'reçus pendant qu\'une fiche était ouverte');
    await p.run(async () => { tap('#tC [data-act="cardio"]'); tap('#box [data-act="pas"]'); type('#box .weight input', '4000'); done(); tap('[data-act="pasSave"]'); await pause(200); }); assert.equal(nb(await p.run(() => txt('#tC'))), 'Cardio 4 512 sur 6 000 pas');
    // Appli réinstallée à côté : on récupère la sauvegarde, les pas reprennent, et le raccourci garde son code
    await p.run(async () => { tap('[data-tab="0"]'); tap('[data-act="cfg"]'); tap('[data-act="cloud"]'); tap('[data-act="cloudNow"]'); await pause(500); }); await attendre(() => s.all().length >= 1, 'envoi');
    const envoi = async n => assert.equal((await fetch(c[0], { method: 'POST', headers: { authorization: c[1] }, body: JSON.stringify({ pas: n }) })).status, 200);
    const vu = async (q, t) => { for (let i = 0; i < 80; i++) { if (nb(await q.run(() => document.querySelector('#tC') ? txt('#tC') : '').catch(() => '')) === t) return; await new Promise(f => setTimeout(f, 100)); } assert.equal(nb(await q.run(() => txt('#tC'))), t); };
    for (const garder of [false, true]) {
      const q = await b.page({ calm: 1 }); await q.run(joindre, s.url, s.code);
      if (garder) await q.run(() => { tap('[data-act="cloudKeep"]'); $q('#box').close(); });
      else { await q.run(async () => { tap('[data-act="cloudGet"]'); for (let i = 0; i < 60 && !$q('[data-act="restore"]'); i++) await pause(50); setTimeout(() => tap('[data-act="restore"]'), 50); }); await new Promise(f => setTimeout(f, 700)); }
      await vu(q, garder ? 'Cardio 5 200 sur 6 000 pas' : 'Cardio 4 512 sur 6 000 pas'); await envoi(garder ? 5600 : 5200);
      assert.match(await q.run(async () => { tap('#tC [data-act="cardio"]'); tap('#box [data-act="link"]'); const v = txt('#boxIn'); tap('[data-act="linkPull"]'); await pause(400); $q('#box').close(); return v; }), /Derniers pas reçus aujourd'hui.*Vérifier maintenant/);
      await vu(q, garder ? 'Cardio 5 600 sur 6 000 pas' : 'Cardio 5 200 sur 6 000 pas'); assert.deepEqual(q.errors, []); await q.close();
    }
    // Déconnecté : plus rien n'est repris
    await p.run(async () => { tap('[data-act="cloudOff"]'); if ($q('[data-act="cloudOff"]')) tap('[data-act="cloudOff"]'); document.dispatchEvent(new Event('visibilitychange')); await pause(400); }); assert.equal(await p.run(() => localStorage.sport_step_link), undefined);
  } finally { await s.end(); }
}, { calm: 1, seed: { sport_body: [{ d: day(1), v: 80 }] } });
test('étiquette : virgule perdue, jamais une valeur fausse annoncée sûre', async () => {
  const { Valeurs } = await import('../lecture/lecteur.mjs');
  const lu = v => { const T = [['Énergie', '352 kcal'], ['Matières grasses', v[0]], ['dont acides gras saturés', '0,3 g'], ['Glucides', v[1]], ['dont sucres', '0,2 g'], ['Protéines', v[2]], ['Sel', '0,01 g']], l = [];
    T.forEach(([a, b], j) => [[300, a, a], [700, ...[].concat(b).concat(b).slice(0, 2)]].forEach(([x, t, t2]) => l.push({ x, y: 100 + j * 50, w: t.length * 16, h: 40, a: 0, t, t2, s: 1, pos: [...t].map((_, z) => (z + 0.5) / t.length) }))); const r = Valeurs(l); return [r.sur, r.k, r.p, r.g, r.l]; };
  assert.deepEqual(lu(['0,9 g', '78 g', '7,4 g']), [true, 352, 7.4, 78, 0.9]);
  assert.deepEqual(lu(['0,9 g', '78 g', ['74 g', '7,4 g']]), [true, 352, 7.4, 78, 0.9], 'la deuxième lecture rattrape la virgule');
  const r = lu(['0,9 g', '78 g', '74 g']); // le risotto du 26 décembre : 74 et 7,8 annoncés comme bons
  assert.ok(r[2] !== 74 && r[3] !== 7.8 && (r[0] ? r[2] === 7.4 && r[3] === 78 : true), 'reçu ' + r);
});
test('photo d\'étiquette : lue sur l\'appareil, bonne colonne, puis sans réseau', async (p, b) => {
  const lire = (rows, angle = 0) => p.run(async (rows, angle) => {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1100; c.height = 1100; x.fillStyle = '#e9e2d0'; x.fillRect(0, 0, 1100, 1100); x.translate(550, 550); x.rotate(angle * Math.PI / 180); x.fillStyle = '#1b2a4a'; x.font = '34px Arial';
    rows.forEach((r, i) => r.forEach((t, k) => x.fillText(t, [-480, 60, 290][k], -380 + i * 74)));
    const f = new File([await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))], 'e.jpg', { type: 'image/jpeg' }), d = new DataTransfer(); d.items.add(f);
    for (const i of ['nK', 'np', 'nc', 'nf']) $q('#' + i).value = ''; $q('#nP').files = d.files; $q('#nP').dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 500 && /…$|%$/.test(txt('#nPs')); i++) await pause(50); return [txt('#nPs').split('.')[0], ...['nK', 'np', 'nc', 'nf'].map(i => $q('#' + i).value)];
  }, rows, angle);
  const T = [['', 'Par pot', 'Pour 100 g'], ['Énergie', '76 kcal', '61 kcal'], ['Matières grasses', '4,0 g', '3,2 g'], ['dont acides gras saturés', '2,6 g', '2,1 g'], ['Glucides', '5,9 g', '4,7 g'], ['dont sucres', '5,9 g', '4,7 g'], ['Protéines', '4,4 g', '3,5 g'], ['Sel', '0,13 g', '0,10 g']];
  await p.run(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await pause(50); tap('[data-act="eat"]'); await pause(300); tap('[data-act="fnew"]'); });
  assert.deepEqual(await lire(T, -4), ['Valeurs lues', '61', '3,5', '4,7', '3,2']);
  b.net.down = true;
  try {
    assert.deepEqual(await lire(T.map(r => [r[0], r[2]]), 90), ['Valeurs lues', '61', '3,5', '4,7', '3,2']);
    assert.deepEqual(await lire(T.map(r => [r[0], r[0] === 'Protéines' ? '' : r[2]])), ['À compléter : protéines', '61', '', '4,7', '3,2'], 'jamais une valeur devinée');
    assert.deepEqual(await lire([['Bonjour']]), ['Rien de lisible', '', '', '', '']);
    await p.run(async () => { $q('#nN').value = 'Yaourt'; $q('#nK').value = '61'; tap('[data-act="fmake"]'); }); assert.equal(await p.run(() => data('own')[0].k), 61);
  } finally { b.net.down = false; }
});
test('lancement sur iPhone : le bas est à sa place, et le câble suit la correction de l\'écran', async p => {
  const size = h => p.S('Emulation.setDeviceMetricsOverride', { width: 393, height: h, screenWidth: 393, screenHeight: 852, deviceScaleFactor: 2, mobile: true });
  const see = () => p.run(() => { const r = s => $q(s).getBoundingClientRect(); return [r('#go').top, r('.tabs').bottom, r('#cable').height]; });
  await size(793); await p.go('accueil.html'); await sleep(1300); const a = await see();
  await size(852); await sleep(700); const c = await see(); assert.deepEqual(a.slice(0, 2), c.slice(0, 2)); assert.ok(a[2] >= 852);
  for (const x of [0.5, 0.2]) assert.ok(await p.run(glow, 393 * x, c[0] + 1) > 60, 'câble sur le bouton');
  await p.run(() => { document.querySelector('.dock').style.transition = 'none'; $q('#dockH').style.bottom = '60px'; }); await sleep(400); // un décalage que personne n'annonce
  assert.ok(await p.run(glow, 196, c[0] - 59) > 60, 'le câble suit le bouton');
}, { now: lundi, init: "Object.defineProperty(navigator, 'standalone', { value: true }); addEventListener('resize', e => e.stopImmediatePropagation(), true);" });
test('repos fini pendant qu\'on est ailleurs : le chrono sonne et la série suivante attend', async p => {
  const r = await p.run(async () => { tap('#go'); await pause(400); tap('#main'); await pause(100); tap('[data-tab="2"]'); const now = Date.now; Date.now = () => now() + 61000; await pause(700); const o = [txt('#sea'), $q('#live').classList.contains('on'), data('live').phase]; tap('[data-tab="1"]'); await pause(400); return [...o, txt('#sets')]; });
  assert.deepEqual(r, ['En cours', false, 'work', 'Série 2 sur 3, 10 reps']);
}, { now: lundi });
test('progrès : un exo ouvert devient une courbe, lue au doigt et au clavier', async p => {
  await p.run(() => { tap('[data-tab="3"]'); const d = [...document.querySelectorAll('#days2 [data-day2]')]; for (const x of d) { x.click(); if ($q('#exos [data-id="b-dev-militaire"]')) break; } tap('#exos [data-id="b-dev-militaire"]'); }); await sleep(900);
  const [t, x, y] = await p.run(() => { const r = $q('#fg0').getBoundingClientRect(); return [txt('#pT'), r.left + 6, r.top + 100]; }); assert.equal(t, 'Développé militaire');
  await p.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(80); assert.equal(await p.run(() => txt('#pT')), '25 kg');
  await p.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(80); assert.equal(await p.run(() => txt('#pT')), 'Développé militaire');
  assert.equal(await p.run(() => { $q('#fg0').focus(); $q('#fg0').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); return /kg$/.test(txt('#pT')); }), true);
}, { seed: rich() });
test('câble : dort quand rien ne bouge, immobile si les animations sont réduites', async p => {
  const n = () => p.run(async () => { let k = 0; const P = WebGLRenderingContext.prototype, f = P.clear; P.clear = function(...a) { k++; return f.apply(this, a); }; await pause(700); P.clear = f; return k; });
  assert.ok(await n() > 5); await sleep(6500); assert.equal(await n(), 0);
  await p.run(() => tap('[data-tab="2"]')); assert.ok(await n() > 5);
  await p.S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await sleep(300); await p.run(() => tap('[data-tab="0"]')); await sleep(300); assert.equal(await n(), 0);
}, { now: lundi });

// Lisibilité : rien ne déborde, cibles d'au moins 44 px, contraste d'au moins 4,5
const audit = root => {
  document.getAnimations().forEach(a => { try { a.finish(); } catch {} });
  const bad = [], lum = c => { const v = c.map(x => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }, C = s => { const m = s.match(/[\d.]+/g).map(Number); if (s.startsWith('color(')) return [m[1] * 255, m[2] * 255, m[3] * 255, m[4] ?? 1]; return [m[0], m[1], m[2], m[3] ?? 1]; };
  document.querySelectorAll(root + ' *').forEach(e => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), id = e.tagName + '.' + (e.className.baseVal ?? e.className) + ' « ' + e.textContent.trim().slice(0, 24) + ' »';
    if (!r.width || !r.height || s.visibility === 'hidden' || e.closest('svg') || e.closest('.lvl') || e.closest('.fold') && !e.closest('.open') || e.type === 'file') return;
    if (r.right > innerWidth + 0.5 || r.left < -0.5) bad.push('déborde : ' + id);
    if (e.matches('button, a[href]') && !e.closest('.src') && (r.height < 43.5 || r.width < (innerWidth < 360 ? 34 : 40))) bad.push('petit : ' + Math.round(r.width) + '×' + Math.round(r.height) + ' ' + id);
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && !e.disabled && !(e.closest('button') || e).disabled) {
      if (e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline' && s.overflow === 'hidden') bad.push('coupé : ' + id);
      let bg = [11, 13, 17], up = [], q = e; while (q) { up.unshift(q); q = q.parentElement; }
      up.forEach(x => { const b = C(getComputedStyle(x).backgroundColor); if (b[3]) bg = bg.map((v, i) => v * (1 - b[3]) + b[i] * b[3]); });
      const f = C(s.color), a = lum(f.slice(0, 3)), b2 = lum(bg), k = (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05);
      if (k < 4.45) bad.push('contraste ' + k.toFixed(1) + ' : ' + id);
    }
  });
  return [...new Set(bad)];
};
for (const [w, h] of [[375, 812], [320, 568]]) {
  for (const part of ['onglets', 'barre', 'cali', 'salle']) test(`écrans ${w} px, ${part} : lisibles, rien ne déborde`, async p => {
    const bad = [], see = async (n, root, f) => { if (f) await p.run(f); await sleep(420); (await p.run(audit, root)).forEach(x => bad.push(n + ' : ' + x)); };
    if (part === 'onglets') {
    await see('aujourd\'hui', '#tab0'); await see('barre du bas', '.tabs');
    await see('cardio', '#box', () => tap('#tC [data-act="cardio"]')); await see('pas', '#box', () => tap('#box [data-act="pas"]')); await see('objectif de pas', '#box', () => { $q('#box').close(); tap('#tC [data-act="cardio"]'); tap('#box [data-act="sgoal"]'); });
    await see('pas automatiques', '#box', () => { $q('#box').close(); tap('#tC [data-act="cardio"]'); tap('#box [data-act="link"]'); }); await see('chrono', '#tab0', () => { $q('#box').close(); tap('#tC [data-act="cardio"]'); tap('#box [data-act="moveGo"]'); }); await see('fiche chrono', '#box', () => tap('#tC [data-act="cardio"]')); await p.run(() => { $q('#box').close(); tap('#tC [data-act="moveEnd"]'); });
    await see('réglages', '#box', () => tap('[data-act="cfg"]'));
    await p.run(() => { $q('#box').close(); tap('[data-act="cfg"]'); }); await p.run(choisir, JSON.stringify(lot())); await see('import', '#box'); await p.run(() => { $q('#box').close(); tap('[data-act="cfg"]'); });
    await see('mon objectif est-il bon', '#box', () => { $q('#box').close(); tap('[data-act="cfg"]'); tap('#box [data-act="fgoal"]'); tap('#box [data-act="tune"]'); }); await p.run(() => { $q('#box').close(); tap('[data-act="cfg"]'); });
    await see('programmes', '#box', () => tap('#box [data-act="prog"]'));
    await see('séance', '#tab1', async () => { tap('#box [data-act="shut"]'); await pause(250); tap('[data-tab="1"]'); tap('#list [data-ex]'); });
    await see('repas', '#tab2', () => tap('[data-tab="2"]')); await see('détail repas', '#box', () => tap('[data-msee="1"]')); await p.run(() => $q('#box').close()); await see('ajout', '#add', () => tap('[data-meal="1"]'));
    await see('quantité', '#box', () => tap('#fRes .food')); await see('estimation', '#box', () => tap('[data-act="quick"]'));
    await see('serveur', '#box', () => { tap('[data-act="cfg"]'); tap('#box [data-act="cloud"]'); });
    await see('création', '#box', () => tap('[data-act="fnew"]'));
    await see('ensemble', '#box', () => { $q('#box').close(); if ($q('[data-set]')) tap('[data-set]'); });
    await see('recette', '#rec', async () => { $q('#box').close(); tap('[data-mode="1"]'); tap('[data-act="rnew"]'); });
    await see('recette ajustée', '#rec', async () => { type('#rN', 'Wok'); tap('[data-act="radd"]'); type('#fq', 'riz blanc cru'); await pause(200); tap('#fRes .food'); tap('[data-act="fadd"]'); await pause(250); tap('[data-act="rsave"]'); await pause(200); tap('#fRes .food'); type('[data-ig="0"]', '250'); }); await see('plat cuisiné', '#rec', async () => { tap('[data-act="cookLater"]'); await pause(100); tap('[data-dish]'); }); await p.run(() => tap('[data-act="recX"]')); await p.run(() => tap('[data-act="rnew"]'));
    await see('progrès', '#tab3', async () => { tap('[data-act="recX"]'); tap('[data-act="addX"]'); tap('[data-tab="3"]'); const e = $q('#exos [data-ex]'); if (e) tap(e); });
    await see('corps', '#tab3', () => tap('[data-view="1"]')); await see('régularité', '#tab3', () => tap('[data-view="2"]'));
    await see('bouton du bas', '#dockH', () => tap('[data-tab="2"]')); await see('détail eau', '#tab2', () => tap('[data-lane="4"]'));
    } else {
    const id = part; for (let d = 0; d < 4; d++) {
      await p.run(async (id, d) => { tap('[data-tab="1"]'); tap('[data-act="prog"]'); tap(`[data-prog="${id}"]`); $q('#box').close(); tap(`[data-day="${d}"]`); tap('#go'); }, id, d);
      const n = await p.run(() => $q('#segs').children.length);
      for (let i = 0; i < n; i++) { await sleep(30); (await p.run(audit, '#live')).filter(x => !/déborde.*LIVE/.test(x)).forEach(x => bad.push(`${id} jour ${d + 1} exo ${i + 1} : ${x}`)); if (i < n - 1) await p.run(() => $q('#later') && tap('#later')); }
      await p.run(async () => { tap('[data-act="quit"]'); if ($q('#quitBox').open) tap('[data-act="drop"]'); await pause(60); });
    }
    await see('repos', '#live', async () => { tap('#go'); await pause(400); tap('#main'); });
    }
    assert.deepEqual([...new Set(bad)], []);
  }, { w, h, seed: rich(), calm: 1 });
}

const only = process.argv[2], cam = join(tmpdir(), 'sport-camera.y4m');
cameraFile(cam, '3017620422003');
const b = await launch({ camera: cam }); let ko = 0;
const sc = bench(); console.log(sc.wrong + sc.ghosts ? '✗' : '✓', 'lecteur de codes-barres :', sc.out.map(x => x.join(' ')).join(' %, '), '%, codes inventés :', sc.wrong + sc.ghosts); if (sc.wrong + sc.ghosts) ko++;
const play = async t => {
  const [n, f, o = {}] = t; if (only && !n.includes(only)) return;
  let p;
  try { p = await b.page({ off, ...o }); await f(p, b); assert.deepEqual(p.errors, []); console.log('✓', n); }
  catch (e) { ko++; console.log('✗', n, '\n    ', String(e.message).slice(0, 2500).replace(/\n/g, '\n     ')); }
  finally { if (p) await p.close().catch(() => {}); }
};
const solo = T.filter(t => /hors ligne|sans réseau/.test(t[0])), rest = T.filter(t => !solo.includes(t)); // couper le serveur gênerait les autres
await Promise.all(Array.from({ length: Math.max(3, Math.min(8, Math.floor(cpus().length / 2))) }, async () => { for (let t; (t = rest.shift());) await play(t); }));
for (const t of solo) await play(t);
await b.close(); rmSync(cam, { force: true });
console.log(ko ? `\n${ko} échec(s)` : '\nTout passe'); process.exit(ko ? 1 : 0);
