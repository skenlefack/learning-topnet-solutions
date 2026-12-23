# Topnet Academy — application mobile

Application Android et iOS de Topnet Solutions Academy : React Native + Expo (SDK 58),
TypeScript, navigation Expo Router. Elle utilise la même API que le site
(`https://learning.topnet-solutions.com/api`) avec le jeton de connexion de l'apprenant.

## Règles produit

- **Aucun achat dans l'application.** Les cours payants s'achètent sur le site (Mobile Money).
  L'application ne montre ni prix ni lien d'achat (règles Google Play / App Store pour les
  contenus numériques) : un cours premium non acquis indique seulement qu'il n'est pas encore
  dans l'espace de l'apprenant.
- Les tests de niveau gratuits se passent dans l'application ; un format complet utilise un crédit ou un
  pass déjà acquis sur le site (avec confirmation), sinon il est simplement indiqué comme indisponible.
- **Aucun service de notification externe** (ni Firebase ni service push d'Expo) : les données des
  apprenants restent entre le téléphone et nos serveurs (voir Notifications).
- Android d'abord (Google Play), iOS ensuite avec le même code.

## Lancer

```bash
npm install
npx expo start          # puis « a » (Android) ou scanner le QR code avec Expo Go
npx expo start --web    # aperçu dans le navigateur (l'API refuse le web local : CORS)
```

`EXPO_PUBLIC_SITE_URL` change le serveur visé (par défaut la production).

## Vérifier

```bash
npx tsc --noEmit
npx expo lint
npx expo export --platform android   # compile le bundle Android
```

## Organisation

- `src/app/` : les écrans (un fichier = une route). `(tabs)/` : Accueil, Explorer, Tests, Mes cours, Profil ;
  `lesson/[id]` : lecteur de leçons ; `exam/[pathId]` : examen final d'un parcours ; `certificates` : certificats ;
  `skills/[code]`, `skill-test`, `skills/result/[id]`, `skills/history` : tests de niveau et conseiller d'orientation ;
  `notifications` : centre de notifications et réglages.
- `src/components/lesson-html.tsx` : composant DOM (`'use dom'`) qui affiche le texte HTML des leçons
  (tableaux, listes, code) comme sur le site.
- `src/lib/` : client API, session (jeton dans le stockage sécurisé du téléphone), requêtes, helpers.
- `src/components/` : cartes de cours et de parcours, éléments d'interface.
- Les dossiers `android/` et `ios/` sont générés (`npx expo prebuild`) : ne pas les modifier à la main,
  tout se configure dans `app.json`.

## Notifications

Sans service externe, tout est local au téléphone (`src/lib/notifications.ts`) :

- le centre de notifications lit `/learning/notifications`, comme la cloche du site ;
- une tâche de fond (WorkManager sur Android, environ toutes les heures) affiche les nouvelles notifications
  avec le jeton de 24 h gardé par la session. Elle ne renouvelle jamais la connexion elle-même (pas de course
  avec l'application sur le jeton de rafraîchissement) : si l'application n'a pas été ouverte depuis 24 h, elle
  attend la prochaine ouverture ;
- un rappel d'étude est programmé sur le téléphone deux jours après la dernière leçon ouverte, à 18 h.

Contrepartie : pas de notification instantanée (délai d'une heure environ, selon Android et la batterie).

## Build Android (version signée)

Construite sur ce PC, sans le cloud d'Expo : ni le code ni la clé d'envoi ne quittent la machine.

```bash
scripts/build-android.sh          # releases/topnet-academy-<version>-<versionCode>.aab pour Google Play
scripts/build-android.sh --apk    # + un .apk à installer directement sur un téléphone de test
```

- Il faut Android Studio (son JDK) et le SDK Android. Le script régénère `android/` depuis `app.json`.
- **Clé d'envoi (upload key)** : `../key/topnet-academy-upload.jks` (à côté de la clé SSH, hors dépôt). Son mot
  de passe est dans `~/.gradle/gradle.properties` (`TOPNET_UPLOAD_STORE_FILE`, `TOPNET_UPLOAD_KEY_ALIAS`,
  `TOPNET_UPLOAD_STORE_PASSWORD`, `TOPNET_UPLOAD_KEY_PASSWORD`), lu par `plugins/with-release-signing.js`.
  Garder une copie des deux dans un coffre de mots de passe. Avec la signature d'application par Google Play,
  Google garde la clé finale : une clé d'envoi perdue se remplace via le support de la Play Console.
- Le script vérifie que le `.aab` est bien signé par cette clé.
- Chaque nouvel envoi sur Google Play exige d'augmenter `expo.android.versionCode` dans `app.json`
  (et `expo.version` pour le numéro affiché).
- Fiche du Store, réponses « Sécurité des données » et points restants : `store/google-play.md`.

## Prochaines étapes

1. ~~Lecteur de leçons (texte, vidéo, documents), quiz, progression, examen final, certificats.~~ Fait.
2. ~~Connexion longue durée~~ Fait : jeton d'accès de 24 h renouvelé avec un jeton de rafraîchissement
   (60 jours glissants, remplacé à chaque usage, révoqué à la déconnexion et au changement de mot de passe).
3. ~~Leçons téléchargeables hors connexion~~ Fait (`src/lib/offline.ts`) : cours, leçons et PDF gardés sur le
   téléphone ; leçons terminées hors connexion envoyées au retour du réseau. Les quiz et vidéos demandent le réseau.
4. ~~Notifications et tests de niveau avec le conseiller d'orientation~~ Fait : onglet Tests (métiers et
   examens blancs), test repris après une coupure (réponses gardées sur le téléphone, chronomètre du serveur),
   résultat par domaine et plan de formation guidé, sans prix.
5. Build signé (EAS) et publication sur Google Play.
