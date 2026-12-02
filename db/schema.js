const fs = require("fs");
const path = require("path");

const cheminSchema = path.join(__dirname, "..", "schema-dons.json");

/**
 * Charge la règle JSON Schema conservée dans le dépôt (schema-dons.json).
 * Le fichier contient directement l'objet validateur : { "$jsonSchema": { ... } }.
 */
function chargerSchemaDons() {
  const contenu = fs.readFileSync(cheminSchema, "utf8");
  return JSON.parse(contenu);
}

/**
 * Crée la collection dons avec sa validation, ou met à jour la validation
 * si la collection existe déjà. validationAction "error" refuse tout document
 * non conforme (insertions et modifications).
 */
async function appliquerSchemaDons(db) {
  const schema = chargerSchemaDons();
  const options = {
    validator: schema,
    validationLevel: "strict",
    validationAction: "error"
  };

  const collections = await db.listCollections({ name: "dons" }).toArray();

  if (collections.length === 0) {
    await db.createCollection("dons", options);
    console.log('Collection "dons" créée avec sa validation JSON Schema.');
  } else {
    await db.command({
      collMod: "dons",
      validator: schema,
      validationLevel: "strict",
      validationAction: "error"
    });
    console.log('Validation JSON Schema appliquée à la collection "dons".');
  }

  return schema;
}

module.exports = { chargerSchemaDons, appliquerSchemaDons };
