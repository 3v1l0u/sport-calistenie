/* Service worker : l'appli marche sans réseau et reste à jour.
   Pages    : réseau d'abord, mais 2,5 s maximum (sous-sol de la salle, 4G faible), puis la copie locale.
   Le reste : copie locale tout de suite, rafraîchie en arrière-plan.
   Les autres sites (Open Food Facts) ne passent pas par ici : rien d'eux n'est stocké.
   À chaque mise en ligne : augmenter le numéro de CACHE. */
var CACHE = 'sport-v64';
var LECTURE = 'lecture-1';
var ASSETS = ['accueil.html', 'index.html', 'barre.html', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
// Images des machines : les mêmes noms que PICS dans accueil.html
var MACHINES = ['presse-pecs', 'dev-epaules', 'pec-deck', 'tirage-vert', 'rowing-machine', 'tirage-horiz', 'presse-jambes', 'leg-ext', 'leg-curl', 'leg-curl-assis', 'crunch-machine', 'poulies', 'corde-haute', 'corde-basse', 'barre-haute', 'barre-basse', 'poignee-basse', 'halteres', 'haltere', 'banc-incline', 'banc-plat', 'banc-droit', 'banc-abdos'];

self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) {
    // La grosse liste de produits et les images sont un plus : si elles échouent, l'appli s'installe quand même
    var extra = Promise.all(['produits.txt'].concat(MACHINES.map(function(n) { return 'machines/' + n + '.webp'; })).map(function(u) { return c.add(new Request(u, { cache: 'reload' })).catch(function() {}); }));
    return c.addAll(ASSETS.map(function(u) { return new Request(u, { cache: 'reload' }); })).then(function() { return extra; });
  }).then(function() { return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e) {
  e.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.map(function(k) { return k !== CACHE && k !== LECTURE && /^(sport|lecture)-/.test(k) ? caches.delete(k) : null; }));
  }).then(function() { return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Lecteur d'étiquettes (28 Mo) : gardé à part, il ne se retélécharge pas à chaque mise à jour. Code du lecteur modifié : augmenter « ?3 » dans accueil.html et travail.mjs. Changer LECTURE retélécharge tout.
  if (/\/lecture\//.test(req.url)) {
    e.respondWith(caches.open(LECTURE).then(function(c) { return c.match(req.url).then(function(r) { return r || fetch(req).then(function(n) { if (n.ok) e.waitUntil(c.put(req.url, n.clone())); return n; }); }); }));
    return;
  }
  var page = req.mode === 'navigate';
  var net = fetch(page ? new Request(req.url, { cache: 'no-cache' }) : req).then(function(res) {
    if (res.ok) { var copy = res.clone(); e.waitUntil(caches.open(CACHE).then(function(c) { return c.put(req, copy); })); }
    return res;
  });
  var local = caches.match(req, { ignoreSearch: page });
  net.catch(function() {});
  e.respondWith(page ?
    Promise.race([net, new Promise(function(ok) { setTimeout(ok, 2500); }).then(function() { return local; }).then(function(r) { return r || net; })])
      .catch(function() { return local.then(function(r) { return r || caches.match('accueil.html'); }); }) :
    local.then(function(r) { return r || net; }));
});
