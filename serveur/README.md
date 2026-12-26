# Service de sauvegarde

Reçoit les copies envoyées par l'appli et en garde plusieurs versions. Un seul fichier, Node 22 ou plus, aucune dépendance. Facultatif : sans lui, l'appli marche pareil.

## Installer

1. Copier `sauvegarde.mjs` dans un dossier à part.
2. `node sauvegarde.mjs code` affiche le code d'accès, **une seule fois**. Seule son empreinte est enregistrée. Relancer la commande crée un nouveau code et annule l'ancien.
3. `node sauvegarde.mjs` lance le service sur `127.0.0.1:8787`. À démarrer avec la machine.
4. Mettre un serveur web en HTTPS devant. Avec Caddy :

   ```
   sport.exemple.fr {
       reverse_proxy 127.0.0.1:8787
   }
   ```

   Garder une copie du Caddyfile, puis `caddy validate` avant `caddy reload`.
5. Dans l'appli : Réglages, Sauvegarde automatique, entrer l'adresse et le code.

Le port et les sites autorisés (`origines`) se changent dans `donnees/reglages.json`.

## Pas automatiques

`POST /v1/pas` avec `{"pas": 4512}` et l'en-tête `Authorization` enregistre le total du jour. Le code utilisé est à part : il se crée depuis l'appli (Cardio, Pas automatiques), et ne permet que d'envoyer des pas. L'appli lit les totaux avec son propre code. Ils sont dans `donnees/pas.json`, gardés 400 jours.

## Ce qui est gardé

Par téléphone : les 10 dernières versions, puis une par jour pendant 60 jours, puis une par mois pendant 3 ans. Les fichiers sont dans `donnees/versions`, lisibles par la machine qui les héberge, et peuvent aussi être restaurés à la main depuis l'appli.

## Protections

Écoute locale seulement, code de 24 caractères, 10 erreurs puis 15 minutes de blocage, 120 demandes par minute, 5 Mo maximum par envoi.
