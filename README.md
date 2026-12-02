# Noël solidaire — Tableau de bord et gestion des dons

Application web interne pour l'opération **Noël solidaire** de la Métropole de Lyon.
Elle permet à Patricia de suivre les souhaits des enfants, d'enregistrer les dons reçus
et de corriger les informations de collecte depuis son navigateur.

Stack : **Node.js + Express + MongoDB**, interface en **HTML / CSS / JavaScript** vanilla.
Aucune authentification n'est demandée (outil interne).

---

## 1. Prérequis

- **Node.js 18 ou supérieur** (`node --version`, `npm --version`)
- **MongoDB** installé et démarré en local sur `mongodb://127.0.0.1:27017`
- La base `noel_solidaire` avec la collection `lettres` importée (407 documents, 1 221 souhaits)
- MongoDB Database Tools (`mongoimport`) uniquement si vous devez réimporter les lettres

---

## 2. Structure du projet

```
tp-noel-mongodb/
├── db/
│   ├── connection.js      # connexion MongoDB partagée
│   ├── schema.js          # chargement + application du JSON Schema
│   └── init-db.js         # script d'initialisation (npm run init-db)
├── public/
│   ├── index.html         # tableau de bord
│   ├── style.css          # mise en forme
│   └── script.js          # appels fetch et interactions
├── schema-dons.json       # règle de validation de la collection dons
├── server.js              # serveur Express et routes API
├── package.json
└── README.md
```

> Le dossier `dataset-mongodb-liste-noel/` du premier TP peut rester à côté du projet :
> il est ignoré par Git car les données de départ restent disponibles dans leur dépôt source.

---

## 3. Installation

```bash
npm install
```

Cette commande installe `express` et le pilote `mongodb` et génère `node_modules/`
ainsi que `package-lock.json`.

---

## 4. Démarrer MongoDB

Le service MongoDB doit écouter sur le port `27017`.

**Windows (service installé) :**

```powershell
Get-Service MongoDB
Start-Service MongoDB
```

**Avec mongod lancé à la main :**

```bash
mongod --dbpath "C:\data\db"
```

Vérifiez ensuite la connexion, par exemple avec MongoDB Compass sur
`mongodb://127.0.0.1:27017`.

---

## 5. Importer les lettres (si nécessaire)

La base doit contenir la collection `lettres` du premier TP. Si elle est absente,
utilisez le dépôt source `dataset-mongodb-liste-noel` et son script d'import :

```powershell
cd dataset-mongodb-liste-noel
./import-noel.ps1
```

Le script importe les 407 fichiers JSON dans `noel_solidaire.lettres`.
Contrôle rapide :

```bash
mongosh --quiet --eval "db.getSiblingDB('noel_solidaire').lettres.countDocuments()"
# 407
```

Les 407 lettres contiennent **1 221 souhaits** au total (un enfant peut formuler
plusieurs souhaits).

---

## 6. Créer la collection `dons` et appliquer la validation

La règle de validation est conservée dans **`schema-dons.json`**.
En voici un extrait (la liste complète des 15 catégories se trouve dans le fichier) :

```json
{
  "$jsonSchema": {
    "bsonType": "object",
    "required": ["donneur", "produit", "categorie", "quantite", "dateReception"],
    "properties": {
      "donneur":       { "bsonType": "string", "minLength": 2, "maxLength": 80 },
      "produit":       { "bsonType": "string", "minLength": 2, "maxLength": 200 },
      "categorie":     { "bsonType": "string", "enum": ["imaginaire", "construction", "figurine et collection", "..."] },
      "quantite":      { "bsonType": "int", "minimum": 1, "maximum": 1000 },
      "dateReception": { "bsonType": "date" }
    }
  }
}
```

Champs obligatoires, types BSON et contraintes :

| Champ           | Type BSON | Contrainte                                  |
|-----------------|-----------|---------------------------------------------|
| `donneur`       | string    | obligatoire, 2 à 80 caractères              |
| `produit`       | string    | obligatoire, 2 à 200 caractères             |
| `categorie`     | string    | obligatoire, valeur de la taxonomie des jouets |
| `quantite`      | int       | obligatoire, entier entre 1 et 1000         |
| `dateReception` | date      | obligatoire, générée par le serveur         |

### Initialisation automatique (recommandé)

```bash
npm run init-db
```

Le script :

1. crée la collection `dons` si elle n'existe pas ;
2. applique `schema-dons.json` avec `validationLevel: "strict"` et
   **`validationAction: "error"`** (les documents invalides sont refusés) ;
3. crée les index `idx_dons_categorie` et `idx_dons_date`.

Le script peut être relancé sans risque : la validation est réappliquée.
Le serveur réapplique également la règle à son démarrage, ce qui garantit que la
collection n'est jamais utilisée sans validation.

### Application manuelle dans MongoDB Compass

1. Ouvrir la base `noel_solidaire`.
2. **Create Collection** → nom `dons` → **Create Collection**.
3. Sélectionner `dons` → onglet **Validation** → **Add rule**.
4. Coller le contenu de `schema-dons.json` (l'objet `$jsonSchema`) et choisir
   le comportement **Error**.
5. Enregistrer.

### Vérifier le refus d'un document invalide

```bash
mongosh --quiet --eval "db.getSiblingDB('noel_solidaire').dons.insertOne({donneur:'A', produit:'Test', categorie:'imaginaire', quantite:0, dateReception:new Date()})"
```

MongoDB doit répondre par une erreur de validation (`Document failed validation`).

---

## 7. Lancer l'application

```bash
npm start
```

Puis ouvrir **http://localhost:3000**.

Variables d'environnement facultatives :

| Variable      | Valeur par défaut              |
|---------------|--------------------------------|
| `PORT`        | `3000`                         |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017`    |
| `MONGODB_DB`  | `noel_solidaire`               |

---

## 8. Routes API

| Méthode | Route                        | Rôle                                                        |
|---------|------------------------------|-------------------------------------------------------------|
| GET     | `/api/test`                  | Vérifier que le serveur répond                             |
| GET     | `/api/lettres/nombre`        | Nombre de lettres (`totalLettres`)                          |
| GET     | `/api/tableau-de-bord`       | `{ totalSouhaits, quantiteCollectee }`                      |
| GET     | `/api/besoins/produits`      | Top 10 des produits les plus demandés (`produit`, `total`)  |
| GET     | `/api/besoins/categories`    | Classement des catégories (`categorie`, `total`)            |
| GET     | `/api/dons`                  | Liste des dons, filtre facultatif `?categorie=...`          |
| POST    | `/api/dons`                  | Enregistrer un don (validation + `dateReception` serveur)   |
| PATCH   | `/api/dons/:id`              | Modifier un don (donneur, produit, catégorie, quantité)     |
| DELETE  | `/api/dons/:id`              | Supprimer un don                                            |

Codes d'erreur gérés : `400` (données ou identifiant invalides), `404` (don
introuvable), `500` (erreur serveur / MongoDB).

Exemple de création :

```bash
curl -X POST http://localhost:3000/api/dons \
  -H "Content-Type: application/json" \
  -d "{\"donneur\":\"Association Soleil\",\"produit\":\"LEGO fleurs\",\"categorie\":\"construction\",\"quantite\":2}"
```

---

## 9. Fonctionnement de l'interface

- **Indicateurs** : souhaits exprimés, lettres reçues, jouets collectés / souhaits
  et barre de progression. Les totaux sont recalculés par MongoDB.
- **Classements** : top 10 des produits et répartition par catégorie, issus
  d'agrégations (`$unwind`, `$group`, `$sort`, `$limit`, `$project`).
- **Formulaire de don** : donneur, produit, catégorie (alimentée par l'API),
  quantité. Les champs sont contrôlés côté navigateur **et** côté serveur, puis
  la date de réception est ajoutée par le serveur.
- **Journal des dons** : liste triée par date décroissante, filtre par catégorie.
- **Modification** : bouton *Modifier* → fenêtre pré-remplie → `PATCH`.
- **Suppression** : bouton *Supprimer* → confirmation → `DELETE`.
- Après chaque opération, la liste et les indicateurs sont rafraîchis sans
  recharger la page.

### Cycle de test complet

1. Créer un don fictif depuis le formulaire (il apparaît dans le journal).
2. Le modifier (donneur et quantité) : la ligne et le total collecté changent.
3. Le supprimer après confirmation : la ligne disparaît et le total revient à
   sa valeur précédente.

---

## 10. Correspondance avec la grille d'évaluation

| Critère de la grille | Où il est traité |
|---|---|
| Collection `dons` + validation JSON Schema | `schema-dons.json`, `db/schema.js`, `npm run init-db` |
| Routes API demandées (méthodes et chemins) | `server.js` (section 8 du README) |
| Organisation Express / HTML / JS / MongoDB | `server.js`, `public/`, `db/`, connexion partagée |
| Calcul des souhaits et quantités de dons | `GET /api/tableau-de-bord` (`$unwind`, `$count`, `$group`, `$sum`) |
| Classements produits et catégories | `GET /api/besoins/produits`, `GET /api/besoins/categories` |
| Insertion d'un don valide + date serveur | `POST /api/dons` + formulaire |
| Modification depuis l'interface | fenêtre d'édition + `PATCH /api/dons/:id` |
| Suppression avec confirmation et cas invalides | `confirm()` + `DELETE /api/dons/:id` (`400`, `404`) |
| Liste, filtre par catégorie, actualisation | `GET /api/dons?categorie=`, `public/script.js` |
| Dépôt propre et documenté | ce `README.md`, `.gitignore`, dépôt Git |

---

## 11. Remarques

- Les lettres existantes ne sont jamais modifiées : le CRUD ne porte que sur `dons`.
- La validation est appliquée par MongoDB lui-même (`validationAction: "error"`),
  en plus des contrôles du serveur.
- L'authentification et la gestion de comptes sont hors périmètre.
