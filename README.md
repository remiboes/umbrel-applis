# Applis perso pour Umbrel

Boutique communautaire Umbrel. Pour l'utiliser : App Store > Community App Stores, puis coller l'adresse de ce dépôt.

- **Étagère** (`perso-etagere`) : films, séries et livres, avec des comptes, des listes partagées, la recherche sur TMDB, Google Books et Open Library, et les e-mails de vérification. Clés et service d'e-mail se règlent dans l'appli. Désinstaller l'appli efface ses données.
- **ADE** (`perso-ade`) : emploi du temps de la fac à partir d'un lien d'agenda ICS, avec le cours du moment, la semaine et les examens. Le lien se colle dans l'appli et reste sur le serveur.
- **Revanche** (`perso-revanche`) : mini-jeux à deux, en direct, chacun sur son téléphone. Zou (jeu de cartes, avec un mode zinzin), la bataille navale, le mancala, les dominos, les fléchettes, le bowling, le billard, Aligne 4, Murs, un duel de mots, les pions cachés, les dés menteurs et un duel de réflexes. Le serveur garde les parties et applique les règles ; pour le bowling et le billard, le mouvement est calculé par le téléphone qui joue.

Pour publier une mise à jour : modifier le code dans le dossier `hooks/app/` de l'appli (umbrelOS recopie `hooks/` à chaque mise à jour), puis augmenter `version` dans `umbrel-app.yml`.

Appli Android d'Étagère : code dans `perso-etagere/android/`, construite avec `construire.sh`. La clé de signature n'est pas dans ce dépôt ; sans elle, une nouvelle version ne peut pas remplacer l'ancienne.

Ce produit utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB. Lecteur de codes-barres : zxing-wasm (MIT).

Police Schibsted Grotesk : SIL Open Font License 1.1.
