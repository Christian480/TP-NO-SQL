# Noël solidaire

Application web Node.js / Express / MongoDB pour consulter les souhaits et gérer les dons.

## Prérequis

- Node.js 18 ou supérieur
- MongoDB démarré sur `mongodb://127.0.0.1:27017`
- Base `noel_solidaire` avec la collection `lettres` (407 documents)

## Installation

```bash
npm install
```

## Initialisation de la base

```bash
npm run init-db
```

Cette commande crée la collection `dons`, applique la validation `schema-dons.json` avec `validationAction: "error"` et crée les index.

Dans Compass : créer la collection `dons`, puis onglet Validation → coller `schema-dons.json` → comportement `Error`.

Pour réimporter les lettres : `dataset-mongodb-liste-noel/import-noel.ps1`.

## Lancement

```bash
npm start
```

Ouvrir http://localhost:3000.

## Routes

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/lettres/nombre` | Nombre de lettres |
| GET | `/api/tableau-de-bord` | Souhaits et quantité collectée |
| GET | `/api/besoins/produits` | Top 10 des produits |
| GET | `/api/besoins/categories` | Classement des catégories |
| GET | `/api/dons` | Liste des dons (`?categorie=...`) |
| POST | `/api/dons` | Créer un don |
| PATCH | `/api/dons/:id` | Modifier un don |
| DELETE | `/api/dons/:id` | Supprimer un don |

## Bonus Neo4j

Un mini projet graphe est disponible dans `bonus-neo4j/`.
Il recharge les lettres et les dons dans Neo4j, puis exécute des requêtes Cypher
(couverture des souhaits, produits demandés par plusieurs enfants, etc.).

```bash
cd bonus-neo4j
docker compose up -d
npm install
npm run import
npm run queries
```

Voir `bonus-neo4j/README.md`.

## Structure

```
tp-noel-mongodb/
├── bonus-neo4j/
│   ├── docker-compose.yml
│   ├── import.js
│   ├── queries.js
│   └── README.md
├── db/
│   ├── connection.js
│   ├── schema.js
│   └── init-db.js
├── public/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── schema-dons.json
├── server.js
└── package.json
```
