# Sport

Une appli web pour iPhone : séances, repas, eau et poids. Un seul fichier, sans dépendance ni compte. Les données restent sur le téléphone, avec une copie automatique sur ton propre serveur si tu le veux.

## Fichiers

| Fichier | Rôle |
|---|---|
| `accueil.html` | L'appli : Aujourd'hui, Séance, Repas, Progrès |
| `barre.html`, `index.html` | Anciennes pages Barre et Callisthénie, gardées pour leur historique |
| `produits.txt` | Produits du commerce les plus consultés, pour chercher et scanner sans réseau |
| `sw.js` | Fonctionnement hors ligne et mises à jour |
| `serveur/` | Service facultatif qui reçoit les sauvegardes automatiques |
| `tests/` | Robot de test, piloté dans Chrome |

## Modifier un programme

Tout est en haut du script de `accueil.html` : `BARRE`, `CALI`, `SALLE`. On peut déplacer un exercice sans risque, mais **ne jamais changer son `id`** : les poids et les records y sont liés.

## Avant chaque mise en ligne

1. `node tests/test.mjs` et `node tests/serveur.mjs` doivent finir par « Tout passe » (Node 22 ou plus, avec Chrome ou Edge).
2. Augmenter le numéro de `CACHE` dans `sw.js`.
3. Envoyer sur `master` : GitHub Pages publie tout seul.

## Sources

Aliments et plats : table Ciqual complète, Anses (Licence Ouverte), en bas de `accueil.html`, avec quelques plats du Fichier canadien sur les éléments nutritifs (Licence du gouvernement ouvert, Canada). Produits du commerce : Open Food Facts ; `produits.txt` en est un extrait, sous la même licence (ODbL). Icônes : Lucide (ISC).
