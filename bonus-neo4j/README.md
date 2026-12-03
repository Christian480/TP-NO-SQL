# Bonus Neo4j — Noël solidaire

Mini projet graphe qui recharge les lettres et les dons de MongoDB dans Neo4j,
puis répond à des questions que le modèle documentaire gère mal.

## Modèle du graphe

```text
(Enfant)-[:FREQUENTE]->(Ecole)-[:SITUEE_DANS]->(Arrondissement)
(Enfant)-[:A_SOUHAITE]->(Souhait)-[:CONCERNE]->(Produit)
(Souhait)-[:DE_CATEGORIE]->(Categorie)
(Don)-[:CONCERNE]->(Produit)
(Don)-[:DE_CATEGORIE]->(Categorie)
```

Chaque souhait est un nœud : il relie un enfant, un produit et une catégorie.
Un don relie un donneur à un produit et à une catégorie.

## Pourquoi un graphe ?

MongoDB stocke bien les lettres et les dons séparément. Neo4j permet de suivre
les liens entre enfants, produits, catégories et dons en une seule requête :
couverture des souhaits par catégorie, produits demandés par plusieurs enfants,
dons qui correspondent à des souhaits, etc.

## Prérequis

- Node.js 18 ou supérieur
- MongoDB démarré avec la base `noel_solidaire`
- Docker

## Lancer Neo4j

```bash
docker compose up -d
```

Neo4j Browser : http://localhost:7474

Identifiants : `neo4j` / `noel2026`

## Installer et importer

```bash
npm install
npm run import
```

L'import vide le graphe, recrée les contraintes, puis charge les lettres et les dons.

Les résultats dépendent des dons présents dans MongoDB. Ajoute des dons dans
l'application avant de relancer l'import pour voir la couverture évoluer.

## Lancer les requêtes

```bash
npm run queries
```

Les requêtes affichées :

1. Catégories les plus demandées.
2. Couverture des souhaits par catégorie (souhaits contre jouets reçus).
3. Dons et nombre de souhaits dans leur catégorie.
4. Produits demandés par plusieurs enfants.
5. Répartition des souhaits par arrondissement.
6. Catégories sans aucun don.

## Visualiser dans Neo4j Browser

Coller par exemple :

```cypher
MATCH path=(e:Enfant)-[:A_SOUHAITE]->(s:Souhait)-[:CONCERNE]->(prod:Produit)
RETURN path
LIMIT 50
```

`RETURN path` affiche aussi les relations. `RETURN e, s, p` n'affiche que les nœuds.

Pour un graphe plus lisible, cibler un seul enfant :

```cypher
MATCH (e:Enfant)
WITH e LIMIT 1
MATCH path=(e)-[:A_SOUHAITE]->(s:Souhait)-[:CONCERNE]->(prod:Produit)
RETURN path
```

## Variables d'environnement

| Variable | Valeur par défaut |
|---|---|
| `MONGODB_URI` | `mongodb://127.0.0.1:27017` |
| `MONGODB_DB` | `noel_solidaire` |
| `NEO4J_URI` | `bolt://127.0.0.1:7687` |
| `NEO4J_USER` | `neo4j` |
| `NEO4J_PASSWORD` | `noel2026` |
