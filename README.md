# Applis perso pour Umbrel

Boutique communautaire Umbrel. Pour l'utiliser : App Store > Community App Stores, puis coller l'adresse de ce dépôt.

- **Films vus** (`perso-films`) : carnet des films regardés, sur téléphone et PC. Serveur Python sans dépendance, données SQLite gardées sur l'Umbrel. Désinstaller l'appli efface ses données : faire d'abord « Sauvegarder (JSON) ».

Pour publier une mise à jour : modifier le code dans `perso-films/hooks/app/` (umbrelOS recopie `hooks/` à chaque mise à jour), puis augmenter `version` dans `umbrel-app.yml`.

Polices Big Shoulders Display et Instrument Sans : SIL Open Font License 1.1.
