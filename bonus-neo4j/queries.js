const neo4j = require("neo4j-driver");

const NEO4J_URI = process.env.NEO4J_URI || "bolt://127.0.0.1:7687";
const NEO4J_USER = process.env.NEO4J_USER || "neo4j";
const NEO4J_PASSWORD = process.env.NEO4J_PASSWORD || "noel2026";

const QUERIES = [
  {
    titre: "1. Catégories les plus demandées",
    cypher: `
      MATCH (s:Souhait)-[:DE_CATEGORIE]->(c:Categorie)
      RETURN c.nom AS categorie, count(s) AS souhaits
      ORDER BY souhaits DESC, categorie
      LIMIT 10
    `
  },
  {
    titre: "2. Couverture des souhaits par catégorie",
    cypher: `
      MATCH (c:Categorie)
      OPTIONAL MATCH (s:Souhait)-[:DE_CATEGORIE]->(c)
      WITH c, count(s) AS souhaits
      OPTIONAL MATCH (d:Don)-[:DE_CATEGORIE]->(c)
      WITH c, souhaits, coalesce(sum(d.quantite), 0) AS jouetsRecus
      RETURN c.nom AS categorie,
             souhaits,
             jouetsRecus,
             CASE WHEN souhaits = 0 THEN 0.0
                  ELSE round(100.0 * jouetsRecus / souhaits, 1)
             END AS couverturePct
      ORDER BY couverturePct ASC, souhaits DESC
    `
  },
  {
    titre: "3. Dons et demande dans leur catégorie",
    cypher: `
      MATCH (d:Don)-[:DE_CATEGORIE]->(c:Categorie)
      OPTIONAL MATCH (s:Souhait)-[:DE_CATEGORIE]->(c)
      RETURN d.donneur AS donneur,
             d.produit AS produitDonne,
             c.nom AS categorie,
             d.quantite AS quantite,
             count(s) AS souhaitsDansLaCategorie
      ORDER BY souhaitsDansLaCategorie DESC, donneur
    `
  },
  {
    titre: "4. Produits demandés par plusieurs enfants",
    cypher: `
      MATCH (e:Enfant)-[:A_SOUHAITE]->(:Souhait)-[:CONCERNE]->(p:Produit)
      WITH p, collect(DISTINCT e.prenom) AS enfants
      WHERE size(enfants) > 1
      RETURN p.nom AS produit,
             size(enfants) AS nbEnfants,
             reduce(texte = "", nom IN enfants[0..5] |
               texte + CASE WHEN texte = "" THEN nom ELSE ", " + nom END
             ) AS exemples
      ORDER BY nbEnfants DESC, produit
      LIMIT 10
    `
  },
  {
    titre: "5. Souhaits par arrondissement",
    cypher: `
      MATCH (e:Enfant)-[:FREQUENTE]->(:Ecole)-[:SITUEE_DANS]->(a:Arrondissement)
      MATCH (e)-[:A_SOUHAITE]->(s:Souhait)
      RETURN a.nom AS arrondissement,
             count(DISTINCT e) AS enfants,
             count(s) AS souhaits
      ORDER BY souhaits DESC
    `
  },
  {
    titre: "6. Catégories sans aucun don",
    cypher: `
      MATCH (c:Categorie)<-[:DE_CATEGORIE]-(s:Souhait)
      WHERE NOT EXISTS { MATCH (:Don)-[:DE_CATEGORIE]->(c) }
      RETURN c.nom AS categorie, count(s) AS souhaitsNonCouverts
      ORDER BY souhaitsNonCouverts DESC
    `
  }
];

async function main() {
  const driver = neo4j.driver(
    NEO4J_URI,
    neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD),
    { disableLosslessIntegers: true }
  );

  const session = driver.session();
  try {
    for (const query of QUERIES) {
      const resultat = await session.run(query.cypher);
      const lignes = resultat.records.map((record) => record.toObject());

      console.log(`\n=== ${query.titre} ===`);
      if (lignes.length === 0) {
        console.log("Aucun résultat.");
      } else {
        console.table(lignes);
      }
    }
  } finally {
    await session.close();
    await driver.close();
  }
}

main().catch((err) => {
  console.error("Échec des requêtes :", err.message);
  process.exitCode = 1;
});
