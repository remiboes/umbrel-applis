# Applis perso pour Umbrel

Boutique communautaire Umbrel. Pour l'utiliser : App Store > Community App Stores, puis coller l'adresse de ce dépôt.

- **Films vus** (`perso-films`) : carnet des films regardés, sur téléphone et PC. Serveur Python sans dépendance, données SQLite gardées sur l'Umbrel. Désinstaller l'appli efface ses données : faire d'abord « Sauvegarder (JSON) ».
- **Étagère** (`perso-etagere`) : films et livres, avec des comptes, des listes partagées, la recherche sur TMDB, Google Books et Open Library, et les e-mails de vérification. Clés et service d'e-mail se règlent dans l'appli. Désinstaller l'appli efface ses données.

Accès depuis Internet à Films vus, avec Tailscale Funnel et le mot de passe affiché par Umbrel :

    tailscale funnel --bg --https=8443 --set-path=/films http://127.0.0.1:4874

L'adresse se termine par `:8443/films/`. Pour fermer l'accès : `tailscale funnel --https=8443 --set-path=/films off`.

Pour publier une mise à jour : modifier le code dans `perso-films/hooks/app/` (umbrelOS recopie `hooks/` à chaque mise à jour), puis augmenter `version` dans `umbrel-app.yml`.

Appli Android d'Étagère : code dans `perso-etagere/android/`, construite avec `construire.sh`. La clé de signature n'est pas dans ce dépôt ; sans elle, une nouvelle version ne peut pas remplacer l'ancienne.

Ce produit utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB. Lecteur de codes-barres : zxing-wasm (MIT).

Polices Big Shoulders Display, Instrument Sans et Schibsted Grotesk : SIL Open Font License 1.1.
