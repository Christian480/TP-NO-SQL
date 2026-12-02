const fs = require("fs");
const path = require("path");

const cheminSchema = path.join(__dirname, "..", "schema-dons.json");

function chargerSchemaDons() {
  const contenu = fs.readFileSync(cheminSchema, "utf8");
  return JSON.parse(contenu);
}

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
