# MyGymTracker

Un journal d’entraînement et de nutrition pour préparer ses séances, enregistrer ses performances et suivre sa progression.

**Application : [www.my-gym-tracker.app](https://www.my-gym-tracker.app/)**

Interface responsive en français et en anglais, avec choix des unités kg/lb. Les données du compte sont conservées avec Supabase ; les aperçus de développement utilisent des données fictives.

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Comprendre les calculs](#comprendre-les-calculs)
- [Lancer le projet](#lancer-le-projet)
- [Vérifier les changements](#vérifier-les-changements)
- [Structure du projet](#structure-du-projet)
- [Données et sécurité](#données-et-sécurité)
- [Déploiement](#déploiement)
- [Connexion à une IA](#connexion-à-une-ia)

## Fonctionnalités

### Séances : des programmes réutilisables

- Créer une séance ou partir d’un modèle prédéfini.
- Définir exercices, séries, charges et répétitions ; modifier rapidement les séries depuis la bibliothèque.
- Regrouper des exercices équivalents en alternatives, avec leurs propres charges, sans cumuler leurs séries dans le total du programme. Un exercice peut être repris depuis une autre séance.
- Valider une **séance réalisée**, pour le jour même ou une date passée, sans recréer le programme.
- Consulter le contenu enregistré dans l’historique. Les cinq entraînements récents sont affichés d’abord ; les précédents restent accessibles.
- Retrouver les brouillons de création et d’édition conservés sur l’appareil.

Créer un modèle ne compte pas comme un entraînement réalisé. Les anciennes validations sans copie des exercices sont signalées comme telles : leur contenu n’est pas reconstitué depuis le programme actuel.

### Force : programmation et performances séparées

- Blocs de **1 à 24 semaines**, avec un RPE choisi par semaine.
- Mouvements : tractions, bench, dips, squat, soulevé de terre et muscle-up.
- **1 à 8 séances par exercice et par semaine**, avec **1 à 10 séries** et **1 à 12 répétitions** par séance.
- Bench classique, Larsen ou tempo **3-1-1-0**, avec coefficient réglable.
- Modification des séances d’un bloc existant et de leurs coefficients. Le panneau **Mes séances par semaine** est replié par défaut.
- Ajustement d’une charge prévue, enregistré en quittant le champ ou avec Entrée ; recalcul depuis les réglages de l’exercice.
- Saisie des performances réellement réalisées : date, charge, répétitions, note et RPE facultatif.
- Enregistrement des **1RM réellement testés** dans l’onglet **Tests 1RM**.

Un recalcul du programme ne réécrit pas les entraînements enregistrés. Les variantes ont des identifiants distincts pour ne pas confondre leurs performances avec celles du bench classique.

### Nutrition : journal, habitudes et objectifs

- Journal daté : petit-déjeuner, déjeuner, en-cas et dîner.
- Recherche par nom ou marque dans les aliments courants ANSES-CIQUAL 2025 et les produits Open Food Facts.
- Scan de codes-barres avec autorisation caméra, saisie du code ou création manuelle d’un aliment.
- Portions proposées, quantités en g/ml, calories, protéines, glucides, lipides et fibres. Les valeurs inconnues sont signalées.
- Filtre **Récents** affiché par défaut et historique alimentaire avec marques et dernières portions.
- Après un ajout, retour à la sélection du même repas pour continuer rapidement.
- **Repas enregistrés** : sauvegarder un déjeuner habituel, puis ajouter tous ses aliments en une fois. Les modèles sont modifiables et archivables, sans changer les anciennes journées.
- Hydratation, pesées datées et suivi des pas.
- Profil avec objectif, poids, taille, âge, formule homme/femme et activité quotidienne et sportive.
- Objectif de poids avec date libre ou raccourcis **1, 2, 4, 6, 8 ou 12 mois**.
- Macros affichées sous la forme **consommé / cible**.

**Apple Santé n’est pas activé sur le déploiement actuel.** Un navigateur ne lit pas directement HealthKit : l’intégration prévue nécessite une configuration Supabase et un Raccourci autorisé sur l’iPhone. Voir [le guide Santé](supabase/NUTRITION_HEALTH.md). Un déploiement du frontend seul ne suffit pas à l’activer.

### Statistiques et export

- Périodes : 4 semaines, 12 semaines, 6 mois ou tout l’historique.
- Courbes des charges réalisées en Force, par exercice et nombre de répétitions.
- Courbes distinctes des **1RM testés** et **1RM estimés**.
- Évolution du poids et moyenne des pesées disponibles sur les **7 derniers jours**, sans inventer les jours manquants.
- Régularité, jours d’entraînement, semaines actives, séries, records et volume de Force.
- Export local **Excel `.xlsx`** sur la période sélectionnée ; aucun fichier n’est envoyé à un serveur.

Les charges planifiées ne sont pas des performances. Les séances ordinaires alimentent la régularité ; les courbes de charges et les records de Force reposent sur les performances Force et les tests correspondants.

## Comprendre les calculs

### Charges de Force

Les charges combinent le 1RM visé, le tableau RPE/répétitions, une correction de volume réglable et l’arrondi au pas du mouvement. Pour les exercices lestés, le calcul utilise poids du corps + lest, puis retire le poids du corps pour afficher le lest ajouté.

Pour les variantes du bench, le coefficient réduit la base utilisée **avant le calcul RPE** : **70 % ne signifie donc pas forcément 70 kg sur la barre pour un 1RM classique de 100 kg**. À 4 répétitions et RPE 9, cela donne `100 × 0,70 × 0,863 = 60,41 kg`, puis un arrondi à 60 kg pour trois séries.

Les valeurs initiales Larsen (80 %) et tempo (67,5 %) sont des repères applicatifs ajustables, pas des conversions individuelles validées. La correction de volume part de 3 séries : par défaut, chaque série supplémentaire retire 1 % avant arrondi ; 1 ou 2 séries n’augmentent pas automatiquement la charge.

Le 1RM estimé utilise Epley sur les séries de 1 à 10 répétitions ; à une répétition, la charge réalisée est conservée. Pour le lest, une valeur de poids du corps datée est nécessaire. Une estimation n’est pas un 1RM testé et ne garantit pas une performance.

### Objectifs nutritionnels

Les calories et macros sont des **estimations pour adultes**, pas une prescription médicale. Le calcul utilise Mifflin–St Jeor, l’activité renseignée, l’objectif et, s’il existe, le délai restant. Les ajustements sont plafonnés ; une échéance ne garantit ni un poids atteint ni une prise de muscle.

Le poids de référence du recalcul est choisi dans cet ordre :

1. Moyenne des pesées disponibles sur les 7 derniers jours.
2. Dernière pesée enregistrée si cette période est vide.
3. Poids du profil en l’absence de pesée.

Un objectif calorique manuel reste prioritaire. Les explications détaillées sont présentées dans le profil et le journal ; les valeurs alimentaires doivent être vérifiées avec l’étiquette si nécessaire.

## Lancer le projet

### Prérequis

- Node.js compatible avec Vite 8, par exemple Node **22.12 ou plus récent dans la branche 22**.
- npm et un projet Supabase configuré pour utiliser les données d’un compte.

```sh
npm ci
```

Créer un fichier `.env.local` à la racine avec les valeurs de son projet :

```dotenv
VITE_SUPABASE_URL=https://<projet>.supabase.co
VITE_SUPABASE_ANON_KEY=<cle-publique-anon-du-projet>
VITE_APP_URL=http://127.0.0.1:5173
```

Ces variables `VITE_` sont publiques dans le navigateur. **Ne jamais y mettre de clé `service_role`, de clé secrète ni de mot de passe.** Le fichier `.env.local` est ignoré par Git.

```sh
npm run dev
```

Ouvrir l’URL affichée par Vite, généralement `http://localhost:5173`. Utiliser une origine cohérente avec `VITE_APP_URL` et les URL autorisées dans Supabase Auth pour tester confirmation d’inscription et récupération de mot de passe.

### Aperçus sans compte

Après lancement du serveur :

- [Interface complète](http://127.0.0.1:5173/tests/premium-preview.html).
- [Nutrition et repas enregistrés](http://127.0.0.1:5173/tests/nutrition-history-preview.html).
- [Force et entraînements](http://127.0.0.1:5173/tests/training-preview.html).
- [Statistiques](http://127.0.0.1:5173/tests/statistics-preview.html).

Ces pages utilisent des données fictives et des modifications en mémoire, sans modifier le compte. Certaines fonctions externes nécessitent un accès réseau ou une autorisation du navigateur. La caméra nécessite une origine sécurisée ou locale compatible.

## Vérifier les changements

```sh
# Tests automatisés
node --test tests/*.test.mjs

# Vérification TypeScript et compilation de production
npm run build

# Compilation du serveur MCP, si concerné
npm --prefix mcp-server run build

# Prévisualisation du frontend compilé
npm run preview
```

Sous PowerShell, utiliser `npm.cmd` si l’exécution de `npm.ps1` est bloquée. Le test facultatif de base Santé peut être ignoré si son environnement PGlite n’est pas disponible. `npm run preview` sert le frontend compilé, pas les fonctions serveur Vercel ; le serveur de développement fournit le proxy alimentaire `/api/food`.

## Structure du projet

| Dossier | Contenu |
| --- | --- |
| `src/components/` | Écrans et composants React |
| `src/strength.ts`, `src/nutrition.ts`, `src/statistics.ts` | Calculs et règles métier |
| `src/*Service.ts` | Accès aux données |
| `src/premium.css` et feuilles spécialisées | Identité visuelle et responsive |
| `api/` | Fonctions serveur : aliments, MCP, connexion MCP et réception des pas |
| `tests/` | Tests automatisés, jeux de données et aperçus isolés |
| `supabase/` | Scripts de sécurité, intégration Santé et modèles d’e-mails |
| `mcp-server/` | Serveur MCP local et logique partagée avec l’API distante |

Stack : **React 19, TypeScript 6, Vite 8, Supabase, Recharts, ExcelJS et ZXing**. Hébergement : **Vercel**.

## Données et sécurité

La table `workouts` conserve les programmes et des enregistrements JSON dédiés aux blocs Force, entraînements réalisés, tests 1RM, profil nutritionnel, journées et repas enregistrés. Ces enregistrements techniques sont exclus de la bibliothèque des séances ordinaires.

Les règles de propriété doivent être appliquées côté base avec **RLS** : le filtrage dans l’interface ne suffit pas. Les scripts SQL ne doivent pas être exécutés aveuglément sur une base existante. Les brouillons locaux sont liés au compte et à l’appareil ; ils ne remplacent pas une sauvegarde serveur.

- [Politique de sécurité et vérifications](SECURITY.md).
- [Configuration des e-mails](supabase/email-templates/README.md).
- [Intégration Santé et permissions spécifiques](supabase/NUTRITION_HEALTH.md).
- Données alimentaires : [ANSES-CIQUAL 2025](https://doi.org/10.57745/RDMHWY) et [Open Food Facts](https://world.openfoodfacts.org/).

## Déploiement

Le projet utilise l’intégration GitHub → Vercel : les changements envoyés sur la branche de production `main` déclenchent un déploiement. `vercel.json` définit la compilation et les en-têtes de sécurité.

Configurer les variables publiques du projet sur Vercel, avec `VITE_APP_URL=https://www.my-gym-tracker.app` en production. Toute modification de variable de compilation nécessite un nouveau déploiement. Les URL de redirection Supabase Auth et le fournisseur d’e-mails se configurent séparément.

Pour réutiliser ce dépôt avec un autre projet Supabase, adapter aussi les domaines autorisés par la politique CSP de `vercel.json`. Aucun secret ne doit être ajouté aux sources ni aux fichiers publiés.

## Connexion à une IA

Le projet fournit un serveur **MCP local** et un endpoint distant `/api/mcp`. Ils permettent à un client compatible de consulter et, selon l’outil appelé, modifier les données du compte authentifié.

Voir [le README du serveur MCP](mcp-server/README.md) pour l’installation, les outils et la configuration. Les jetons sont temporaires et sensibles : ne pas les committer, les publier ni les inclure dans des captures d’écran. Ne jamais stocker le mot de passe dans la configuration du client MCP.
