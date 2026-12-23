# Topnet Academy — application mobile

Application Android et iOS de Topnet Solutions Academy : React Native + Expo (SDK 58),
TypeScript, navigation Expo Router. Elle utilise la même API que le site
(`https://learning.topnet-solutions.com/api`) avec le jeton de connexion de l'apprenant.

## Règles produit

- **Aucun achat dans l'application.** Les cours payants s'achètent sur le site (Mobile Money).
  L'application ne montre ni prix ni lien d'achat (règles Google Play / App Store pour les
  contenus numériques) : un cours premium non acquis indique seulement qu'il n'est pas encore
  dans l'espace de l'apprenant.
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

- `src/app/` : les écrans (un fichier = une route). `(tabs)/` : Accueil, Explorer, Mes cours, Profil ;
  `lesson/[id]` : lecteur de leçons ; `exam/[pathId]` : examen final d'un parcours ; `certificates` : certificats.
- `src/components/lesson-html.tsx` : composant DOM (`'use dom'`) qui affiche le texte HTML des leçons
  (tableaux, listes, code) comme sur le site.
- `src/lib/` : client API, session (jeton dans le stockage sécurisé du téléphone), requêtes, helpers.
- `src/components/` : cartes de cours et de parcours, éléments d'interface.
- Les dossiers `android/` et `ios/` sont générés (`npx expo prebuild`) : ne pas les modifier à la main,
  tout se configure dans `app.json`.

## Prochaines étapes

1. ~~Lecteur de leçons (texte, vidéo, documents), quiz, progression, examen final, certificats.~~ Fait.
2. ~~Connexion longue durée~~ Fait : jeton d'accès de 24 h renouvelé avec un jeton de rafraîchissement
   (60 jours glissants, remplacé à chaque usage, révoqué à la déconnexion et au changement de mot de passe).
3. ~~Leçons téléchargeables hors connexion~~ Fait (`src/lib/offline.ts`) : cours, leçons et PDF gardés sur le
   téléphone ; leçons terminées hors connexion envoyées au retour du réseau. Les quiz et vidéos demandent le réseau.
4. Notifications et tests de niveau avec le conseiller d'orientation.
5. Build signé (EAS) et publication sur Google Play.
