const express = require("express");
const path = require("path");
const { ObjectId } = require("mongodb");

const { connectDB } = require("./db/connection");
const { appliquerSchemaDons } = require("./db/schema");

const app = express();
const PORT = process.env.PORT || 3000;

// Lire le JSON envoyé par le navigateur (formulaires en fetch).
app.use(express.json());

// Servir les fichiers de public/ (index.html, style.css, script.js).
app.use(express.static(path.join(__dirname, "public")));

/* ------------------------------------------------------------------ */
/* Utilitaires de validation                                           */
/* ------------------------------------------------------------------ */

function nettoyerChaine(valeur) {
  return typeof valeur === "string" ? valeur.trim() : "";
}

/**
 * Valide et normalise les champs d'un don.
 * En mode partiel (PATCH), seuls les champs présents sont contrôlés.
 */
function extraireChampsDon(body, { partiel = false } = {}) {
  const erreurs = [];
  const champs = {};
  const corps = body && typeof body === "object" ? body : {};

  const champsTexte = [
    ["donneur", 2, 80, "Le donneur"],
    ["produit", 2, 200, "Le produit"],
    ["categorie", 2, 50, "La catégorie"]
  ];

  for (const [nom, min, max, libelle] of champsTexte) {
    if (corps[nom] === undefined) {
      if (!partiel) erreurs.push(`${libelle} est obligatoire.`);
      continue;
    }
    const valeur = nettoyerChaine(corps[nom]);
    if (valeur.length < min || valeur.length > max) {
      erreurs.push(`${libelle} doit contenir entre ${min} et ${max} caractères.`);
    } else {
      champs[nom] = valeur;
    }
  }

  if (corps.quantite === undefined) {
    if (!partiel) erreurs.push("La quantité est obligatoire.");
  } else {
    const quantite = Number(corps.quantite);
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > 1000) {
      erreurs.push("La quantité doit être un entier compris entre 1 et 1000.");
    } else {
      champs.quantite = quantite;
    }
  }

  return { erreurs, champs };
}

/** Traduit une erreur MongoDB en réponse JSON lisible. */
function repondreErreurMongo(res, err, contexte) {
  if (err && err.code === 121) {
    return res.status(400).json({
      erreur: "Document refusé par la règle de validation JSON Schema.",
      details: err.errInfo || null
    });
  }
  console.error(`${contexte} :`, err);
  return res.status(500).json({ erreur: `${contexte}.` });
}

/* ------------------------------------------------------------------ */
/* Démarrage : connexion, schéma, routes puis écoute                   */
/* ------------------------------------------------------------------ */

async function demarrer() {
  const db = await connectDB();

  // Garantit que la collection dons existe avec sa validation,
  // même si le script npm run init-db n'a pas encore été lancé.
  await appliquerSchemaDons(db);

  const lettres = db.collection("lettres");
  const dons = db.collection("dons");

  /* ---------------------------- Test ---------------------------- */

  app.get("/api/test", (req, res) => {
    res.json({ message: "Serveur disponible" });
  });

  /* ---------------------- Statistiques / KPI --------------------- */

  // Nombre de lettres enregistrées.
  app.get("/api/lettres/nombre", async (req, res) => {
    try {
      const totalLettres = await lettres.countDocuments();
      res.json({ totalLettres });
    } catch (err) {
      repondreErreurMongo(res, err, "Erreur lors du comptage des lettres");
    }
  });

  // Total des souhaits + quantité de jouets collectés.
  app.get("/api/tableau-de-bord", async (req, res) => {
    try {
      const [souhaitsAgg, donsAgg] = await Promise.all([
        lettres.aggregate([
          { $unwind: "$souhaits" },
          { $count: "totalSouhaits" }
        ]).toArray(),
        dons.aggregate([
          { $group: { _id: null, quantiteCollectee: { $sum: "$quantite" } } }
        ]).toArray()
      ]);

      const totalSouhaits = souhaitsAgg[0] ? souhaitsAgg[0].totalSouhaits : 0;
      const quantiteCollectee = donsAgg[0] ? donsAgg[0].quantiteCollectee : 0;

      res.json({ totalSouhaits, quantiteCollectee });
    } catch (err) {
      repondreErreurMongo(res, err, "Erreur lors du calcul du tableau de bord");
    }
  });

  /* -------------------------- Classements ------------------------ */

  // Les dix produits les plus demandés.
  app.get("/api/besoins/produits", async (req, res) => {
    try {
      const produits = await lettres.aggregate([
        { $unwind: "$souhaits" },
        { $group: { _id: "$souhaits.produit", total: { $sum: 1 } } },
        { $sort: { total: -1, _id: 1 } },
        { $limit: 10 },
        { $project: { _id: 0, produit: "$_id", total: 1 } }
      ]).toArray();

      res.json(produits);
    } catch (err) {
      repondreErreurMongo(res, err, "Erreur lors du classement des produits");
    }
  });

  // Classement complet des catégories.
  app.get("/api/besoins/categories", async (req, res) => {
    try {
      const categories = await lettres.aggregate([
        { $unwind: "$souhaits" },
        { $group: { _id: "$souhaits.categorie", total: { $sum: 1 } } },
        { $sort: { total: -1, _id: 1 } },
        { $project: { _id: 0, categorie: "$_id", total: 1 } }
      ]).toArray();

      res.json(categories);
    } catch (err) {
      repondreErreurMongo(res, err, "Erreur lors du classement des catégories");
    }
  });

  /* ----------------------------- Dons ---------------------------- */

  // Liste des dons, avec filtre facultatif ?categorie=...
  app.get("/api/dons", async (req, res) => {
    try {
      const filtre = {};
      const categorie = nettoyerChaine(req.query.categorie);
      if (categorie) {
        filtre.categorie = categorie;
      }

      const liste = await dons
        .find(filtre)
        .sort({ dateReception: -1 })
        .toArray();

      res.json(liste);
    } catch (err) {
      repondreErreurMongo(res, err, "Erreur lors de la récupération des dons");
    }
  });

  // Enregistrer un don. La date de réception est créée côté serveur.
  app.post("/api/dons", async (req, res) => {
    const { erreurs, champs } = extraireChampsDon(req.body);
    if (erreurs.length > 0) {
      return res.status(400).json({ erreur: erreurs.join(" ") });
    }

    const don = {
      ...champs,
      dateReception: new Date()
    };

    try {
      const resultat = await dons.insertOne(don);
      res.status(201).json({ _id: resultat.insertedId, ...don });
    } catch (err) {
      repondreErreurMongo(res, err, "Échec de l'enregistrement du don");
    }
  });

  // Modifier un don existant (donneur, produit, catégorie, quantité).
  app.patch("/api/dons/:id", async (req, res) => {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ erreur: "Identifiant de don invalide." });
    }

    const { erreurs, champs } = extraireChampsDon(req.body, { partiel: true });
    if (erreurs.length > 0) {
      return res.status(400).json({ erreur: erreurs.join(" ") });
    }
    if (Object.keys(champs).length === 0) {
      return res.status(400).json({ erreur: "Aucun champ valide à modifier." });
    }

    const objectId = new ObjectId(id);

    try {
      const resultat = await dons.updateOne(
        { _id: objectId },
        { $set: champs }
      );

      if (resultat.matchedCount === 0) {
        return res.status(404).json({ erreur: "Don introuvable." });
      }

      const donMisAJour = await dons.findOne({ _id: objectId });
      res.json(donMisAJour);
    } catch (err) {
      repondreErreurMongo(res, err, "Échec de la modification du don");
    }
  });

  // Supprimer un don.
  app.delete("/api/dons/:id", async (req, res) => {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ erreur: "Identifiant de don invalide." });
    }

    try {
      const resultat = await dons.deleteOne({ _id: new ObjectId(id) });

      if (resultat.deletedCount === 0) {
        return res.status(404).json({ erreur: "Don introuvable." });
      }

      res.json({ supprime: true, id });
    } catch (err) {
      repondreErreurMongo(res, err, "Échec de la suppression du don");
    }
  });

  app.listen(PORT, () => {
    console.log(`Serveur prêt : http://localhost:${PORT}`);
  });
}

demarrer().catch((err) => {
  console.error("Impossible de démarrer le serveur :", err.message);
  process.exitCode = 1;
});
