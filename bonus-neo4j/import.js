const { MongoClient } = require("mongodb");
const neo4j = require("neo4j-driver");

const MONGO_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const MONGO_DB = process.env.MONGODB_DB || "noel_solidaire";
const NEO4J_URI = process.env.NEO4J_URI || "bolt://127.0.0.1:7687";
const NEO4J_USER = process.env.NEO4J_USER || "neo4j";
const NEO4J_PASSWORD = process.env.NEO4J_PASSWORD || "noel2026";

const CONTRAINTES = [
  "CREATE CONSTRAINT enfant_id IF NOT EXISTS FOR (e:Enfant) REQUIRE e.id IS UNIQUE",
  "CREATE CONSTRAINT ecole_nom IF NOT EXISTS FOR (e:Ecole) REQUIRE e.nom IS UNIQUE",
  "CREATE CONSTRAINT arrondissement_nom IF NOT EXISTS FOR (a:Arrondissement) REQUIRE a.nom IS UNIQUE",
  "CREATE CONSTRAINT produit_nom IF NOT EXISTS FOR (p:Produit) REQUIRE p.nom IS UNIQUE",
  "CREATE CONSTRAINT categorie_nom IF NOT EXISTS FOR (c:Categorie) REQUIRE c.nom IS UNIQUE",
  "CREATE CONSTRAINT souhait_id IF NOT EXISTS FOR (s:Souhait) REQUIRE s.id IS UNIQUE",
  "CREATE CONSTRAINT don_id IF NOT EXISTS FOR (d:Don) REQUIRE d.id IS UNIQUE"
];

const CYPHER_LETTRES = `
UNWIND $lettres AS l
MERGE (e:Enfant {id: l.id})
SET e.prenom = l.prenom,
    e.age = l.age,
    e.sexe = l.sexe,
    e.codePostal = l.codePostal,
    e.ecole = l.ecole,
    e.arrondissement = l.arrondissement
MERGE (ec:Ecole {nom: coalesce(l.ecole, "Non renseignée")})
MERGE (e)-[:FREQUENTE]->(ec)
MERGE (a:Arrondissement {nom: coalesce(l.arrondissement, "Non renseigné")})
MERGE (ec)-[:SITUEE_DANS]->(a)
WITH e, l
UNWIND l.souhaits AS s
MERGE (p:Produit {nom: s.produit})
MERGE (c:Categorie {nom: s.categorie})
MERGE (sh:Souhait {id: s.id})
SET sh.prix = s.prix,
    sh.devise = s.devise
MERGE (e)-[:A_SOUHAITE]->(sh)
MERGE (sh)-[:CONCERNE]->(p)
MERGE (sh)-[:DE_CATEGORIE]->(c)
`;

const CYPHER_DONS = `
UNWIND $dons AS d
MERGE (don:Don {id: d.id})
SET don.donneur = d.donneur,
    don.produit = d.produit,
    don.categorie = d.categorie,
    don.quantite = d.quantite,
    don.dateReception = CASE WHEN d.dateReception IS NULL THEN null ELSE datetime(d.dateReception) END
MERGE (p:Produit {nom: d.produit})
MERGE (don)-[:CONCERNE]->(p)
MERGE (c:Categorie {nom: d.categorie})
MERGE (don)-[:DE_CATEGORIE]->(c)
`;

function versParametresLettre(lettre) {
  const id = lettre._id.toString();
  const souhaits = (lettre.souhaits || [])
    .filter((souhait) => souhait && souhait.produit && souhait.categorie)
    .map((souhait, index) => ({
      id: `${id}-${index}`,
      produit: souhait.produit,
      categorie: souhait.categorie,
      prix: souhait.prix ?? null,
      devise: souhait.devise ?? null
    }));

  return {
    id,
    prenom: lettre.prenom ?? null,
    age: lettre.age ?? null,
    sexe: lettre.sexe ?? null,
    codePostal: lettre.codePostal ?? null,
    ecole: lettre.ecole ?? null,
    arrondissement: lettre.arrondissement ?? null,
    souhaits
  };
}

function versParametresDon(don) {
  return {
    id: don._id.toString(),
    donneur: don.donneur ?? null,
    produit: don.produit ?? null,
    categorie: don.categorie ?? null,
    quantite: don.quantite ?? 0,
    dateReception: don.dateReception ? new Date(don.dateReception).toISOString() : null
  };
}

async function main() {
  const mongo = new MongoClient(MONGO_URI);
  const driver = neo4j.driver(
    NEO4J_URI,
    neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD),
    { disableLosslessIntegers: true }
  );

  try {
    await mongo.connect();
    const db = mongo.db(MONGO_DB);
    const lettres = await db.collection("lettres").find({}).toArray();
    const dons = await db.collection("dons").find({}).toArray();

    const parametresLettres = lettres.map(versParametresLettre);
    const parametresDons = dons.map(versParametresDon);
    const totalSouhaits = parametresLettres.reduce((total, lettre) => total + lettre.souhaits.length, 0);

    const session = driver.session();
    try {
      await session.run("MATCH (n) DETACH DELETE n");

      for (const contrainte of CONTRAINTES) {
        await session.run(contrainte);
      }

      await session.run(CYPHER_LETTRES, { lettres: parametresLettres });
      await session.run(CYPHER_DONS, { dons: parametresDons });

      const noeuds = await session.run(
        "MATCH (n) RETURN labels(n)[0] AS label, count(*) AS total ORDER BY label"
      );
      const relations = await session.run(
        "MATCH ()-[r]->() RETURN type(r) AS relation, count(*) AS total ORDER BY relation"
      );

      console.log(`Import terminé : ${lettres.length} lettres, ${totalSouhaits} souhaits, ${dons.length} dons.`);
      console.log("\nNoeuds :");
      console.table(noeuds.records.map((record) => record.toObject()));
      console.log("Relations :");
      console.table(relations.records.map((record) => record.toObject()));
    } finally {
      await session.close();
    }
  } finally {
    await driver.close();
    await mongo.close();
  }
}

main().catch((err) => {
  console.error("Échec de l'import :", err.message);
  process.exitCode = 1;
});
