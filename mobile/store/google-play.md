# Fiche Google Play — Topnet Academy

Textes et réponses à recopier dans la Play Console. Les sections marquées **À FAIRE** bloquent la
publication tant qu'elles ne sont pas réglées.

## Identité

| Champ | Valeur |
| --- | --- |
| Nom de l'application | Topnet Academy |
| Nom du paquet | `com.topnetsolutions.academy` (définitif après le premier envoi) |
| Langue par défaut | Français (France) — `fr-FR` |
| Catégorie | Éducation |
| Application ou jeu | Application |
| Gratuite ou payante | Gratuite (aucun achat dans l'application) |
| Adresse e-mail de contact | privacy@topnet-solutions.com (à créer sur le serveur mail) |
| Site web | https://learning.topnet-solutions.com |

## Fiche du Store

**Description courte** (80 caractères max) :

> Cours, parcours métiers et tests de niveau en informatique, même hors connexion.

**Description complète** (4 000 caractères max) :

> Topnet Academy vous accompagne dans votre progression en informatique et dans les métiers du
> numérique : développement web, réseaux, systèmes, cybersécurité, données et bien plus.
>
> SUIVEZ VOS COURS PARTOUT
> • Leçons texte, vidéo et PDF, quiz et travaux pratiques
> • Votre progression est enregistrée et synchronisée avec le site
> • Téléchargez un cours pour l'étudier sans connexion : votre avancée est envoyée dès le retour
>   du réseau
>
> PARCOURS MÉTIERS ET CERTIFICATS
> • Des parcours complets, du premier cours à l'examen final
> • Des certificats vérifiables en ligne
>
> TESTS DE NIVEAU ET CONSEILLER D'ORIENTATION
> • Évaluez vos compétences sur 16 métiers et 34 examens blancs de certification
> • Obtenez votre niveau et vos scores par domaine
> • Le conseiller vous propose un plan de formation adapté à votre objectif et à votre
>   disponibilité
>
> RESTEZ RÉGULIER
> • Notifications de votre compte (inscriptions, certificats, cours terminés)
> • Rappel d'étude quand vous n'avez pas ouvert un cours depuis deux jours
>
> VOS DONNÉES RESTENT CHEZ NOUS
> L'application n'utilise aucun service publicitaire ni aucun outil de suivi : vos données
> d'apprentissage restent sur les serveurs de Topnet Solutions.
>
> Les formations premium s'obtiennent sur le site learning.topnet-solutions.com ; elles
> apparaissent ensuite automatiquement dans l'application.

Le dernier paragraphe peut être retiré : Google Play tolère la mention du site mais pas un lien
d'achat ni un prix dans l'application elle-même (c'est déjà le cas).

**Éléments graphiques**

| Élément | Format | Source |
| --- | --- | --- |
| Icône | PNG 512 × 512, 32 bits | `assets/images/icon.png` redimensionnée |
| Image de présentation | PNG/JPEG 1024 × 500 | **À FAIRE** |
| Captures téléphone | 2 à 8, côté court ≥ 320 px, ratio max 2:1 | captures d'un vrai téléphone (l'APK de test) |

## Contenu de l'application (Play Console › Règles)

| Section | Réponse |
| --- | --- |
| Règles de confidentialité | `https://learning.topnet-solutions.com/confidentialite` (aussi dans Profil › Confidentialité) |
| Accès à l'application | Une partie demande une connexion : **À FAIRE**, fournir un compte de démonstration aux vérificateurs Google |
| Annonces | Non, l'application ne contient pas d'annonces |
| Classification du contenu | Catégorie « Référence, actualités ou éducation » ; réponses « Non » à violence, sexualité, langage, substances, jeux d'argent ; interaction entre utilisateurs : non (pas de messagerie dans l'app) |
| Public cible | 18 ans et plus (ou 16+). Éviter « moins de 13 ans » : cela imposerait le programme Familles |
| Application d'actualités | Non |
| Applications gouvernementales | Non |
| Fonctionnalités financières | Aucune |
| Santé | Aucune |
| Suppression du compte | **À FAIRE** : obligatoire car on peut créer un compte dans l'app — un moyen dans l'app **et** une URL web. Règle retenue : anonymisation (commandes gardées sans nom, certificats vérifiables sans nom) |

## Sécurité des données (Data safety)

Réponses correspondant au code actuel (pas de SDK tiers d'analyse, de publicité ni de push) :

- Collecte ou partage de données : **Oui, collecte** ; **aucun partage** avec des tiers.
- Chiffrement en transit : **Oui** (HTTPS uniquement).
- Suppression sur demande : **Oui**, à condition d'avoir réglé la section « Suppression du compte ».

| Type de données | Collectée | Obligatoire | Finalité |
| --- | --- | --- | --- |
| Informations personnelles › Nom | Oui | Oui | Gestion du compte, fonctionnalités (certificats) |
| Informations personnelles › Adresse e-mail | Oui | Oui | Gestion du compte, communications |
| Informations personnelles › ID utilisateur | Oui | Oui | Gestion du compte |
| Activité dans l'application › Interactions | Oui (progression, résultats de quiz et de tests) | Oui | Fonctionnalités de l'application |
| Activité › Autre contenu généré | Oui (réponses aux tests de niveau) | Oui | Fonctionnalités de l'application |

Non collectés : position, contacts, photos/vidéos, fichiers, audio, agenda, informations
financières (les paiements se font sur le site, pas dans l'application), santé, identifiants
publicitaires, journaux de plantage envoyés à un tiers.

## Autorisations Android demandées

`INTERNET`, `POST_NOTIFICATIONS` (notifications et rappels), `RECEIVE_BOOT_COMPLETED` et
`WAKE_LOCK` (vérification en arrière-plan, WorkManager), `VIBRATE`. Les autorisations
`SYSTEM_ALERT_WINDOW` et stockage externe sont bloquées dans `app.json` (inutiles, et la première
déclenche un examen supplémentaire).

## Compte personnel ou organisation

- **Organisation** (Topnet Solutions) : numéro D-U-N-S requis, pas de test fermé obligatoire.
- **Personnel** créé après novembre 2023 : test fermé avec au moins 12 testeurs inscrits pendant
  14 jours d'affilée avant de pouvoir demander l'accès à la production.

## Premier envoi

1. Créer l'application dans la Play Console (nom, langue, application gratuite).
2. Activer la signature d'application par Google Play (proposée par défaut) : Google garde la clé
   de signature finale, notre clé `topnet-academy-upload.jks` sert uniquement à l'envoi et peut
   être réinitialisée par le support Google si elle est perdue.
3. Test interne › Créer une version › envoyer `releases/topnet-academy-<version>-<code>.aab`.
4. Chaque nouvel envoi exige un `android.versionCode` plus grand dans `app.json`.
