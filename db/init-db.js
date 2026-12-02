/**
 * Script d'initialisation de la base.
 *
 * Usage : npm run init-db
 *
 * - crée la collection dons si elle n'existe pas ;
 * - applique la règle $jsonSchema de schema-dons.json avec validationAction "error" ;
 * - ajoute les index utiles au filtrage et au tri.
 *
 * Le script peut être relancé : la validation est simplement réappliquée.
 */
const { connectDB, closeDB } = require("./connection");
const { appliquerSchemaDons } = require("./schema");

async function initialiser() {
  const db = await connectDB();

  await appliquerSchemaDons(db);

  await db.collection("dons").createIndex({ categorie: 1 }, { name: "idx_dons_categorie" });
  await db.collection("dons").createIndex({ dateReception: -1 }, { name: "idx_dons_date" });

  console.log("Index créés : idx_dons_categorie, idx_dons_date.");
  console.log("Initialisation terminée. La collection dons refuse désormais les documents invalides.");
}

initialiser()
  .catch((err) => {
    console.error("Échec de l'initialisation :", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDB();
  });
