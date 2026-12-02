"use strict";

/* ------------------------------------------------------------------ */
/* État et utilitaires                                                 */
/* ------------------------------------------------------------------ */

const nombreFR = new Intl.NumberFormat("fr-FR");
let categories = [];
let donsParId = new Map();

const $ = (id) => document.getElementById(id);

function formaterNombre(valeur) {
  return nombreFR.format(Number(valeur) || 0);
}

function formaterDate(valeur) {
  const date = new Date(valeur);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function afficherMessage(element, texte, type) {
  element.textContent = texte;
  element.className = "msg " + type;
}

/** Appelle l'API et transforme une réponse HTTP en erreur exploitable. */
async function api(url, options) {
  const reponse = await fetch(url, options);
  let donnees = null;
  try {
    donnees = await reponse.json();
  } catch (_) {
    // Réponse sans corps JSON : on garde donnees à null.
  }
  if (!reponse.ok) {
    throw new Error(
      (donnees && (donnees.erreur || donnees.error)) ||
        "Erreur HTTP " + reponse.status
    );
  }
  return donnees;
}

function rafraichirCollecte() {
  return Promise.allSettled([chargerTableauDeBord(), chargerDons()]);
}

/* ------------------------------------------------------------------ */
/* Démarrage                                                           */
/* ------------------------------------------------------------------ */

document.addEventListener("DOMContentLoaded", () => {
  $("form-don").addEventListener("submit", envoyerDon);
  $("filtre-categorie").addEventListener("change", () => chargerDons());
  $("form-edition").addEventListener("submit", enregistrerModification);
  $("btn-annuler-edition").addEventListener("click", () => $("dialog-edition").close());
  $("table-dons").addEventListener("click", gererActionsDons);

  chargerTout();
});

async function chargerTout() {
  await Promise.allSettled([
    chargerTableauDeBord(),
    chargerLettres(),
    chargerProduits(),
    chargerCategories(),
    chargerDons()
  ]);
}

/* ------------------------------------------------------------------ */
/* Indicateurs                                                         */
/* ------------------------------------------------------------------ */

async function chargerTableauDeBord() {
  try {
    const donnees = await api("/api/tableau-de-bord");
    const souhaits = Number(donnees.totalSouhaits) || 0;
    const collectes = Number(donnees.quantiteCollectee) || 0;

    $("quantite-collectee").textContent = formaterNombre(collectes);
    $("total-souhaits").textContent = formaterNombre(souhaits);
    $("kpi-souhaits").textContent = formaterNombre(souhaits);

    const pourcentage = souhaits > 0 ? Math.min(100, (collectes / souhaits) * 100) : 0;
    $("progress-fill").style.width = pourcentage.toFixed(1) + "%";
    $("progress-pct").textContent =
      pourcentage.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) +
      " % des souhaits couverts";
    $("progress-track").setAttribute("aria-valuenow", String(Math.round(pourcentage)));
  } catch (err) {
    const badge = $("etat-connexion");
    badge.textContent = "Base indisponible";
    badge.classList.add("erreur");
    console.error("Tableau de bord :", err.message);
  }
}

async function chargerLettres() {
  try {
    const donnees = await api("/api/lettres/nombre");
    $("total-lettres").textContent = formaterNombre(donnees.totalLettres);
  } catch (err) {
    console.error("Lettres :", err.message);
  }
}

/* ------------------------------------------------------------------ */
/* Classements                                                         */
/* ------------------------------------------------------------------ */

async function chargerProduits() {
  try {
    const produits = await api("/api/besoins/produits");
    const tbody = $("table-produits");
    tbody.replaceChildren();

    if (!produits.length) {
      tbody.appendChild(ligneVide(3, "Aucun souhait enregistré."));
      return;
    }

    produits.forEach((item, index) => {
      const tr = document.createElement("tr");

      const tdRang = document.createElement("td");
      const rang = document.createElement("span");
      rang.className = "rank" + (index < 3 ? " top" : "");
      rang.textContent = String(index + 1);
      tdRang.appendChild(rang);

      const tdProduit = document.createElement("td");
      tdProduit.textContent = item.produit;

      const tdTotal = document.createElement("td");
      tdTotal.className = "right";
      const strong = document.createElement("strong");
      strong.textContent = formaterNombre(item.total);
      tdTotal.appendChild(strong);

      tr.append(tdRang, tdProduit, tdTotal);
      tbody.appendChild(tr);
    });
  } catch (err) {
    const tbody = $("table-produits");
    tbody.replaceChildren(ligneVide(3, "Impossible de charger les produits."));
    console.error("Produits :", err.message);
  }
}

async function chargerCategories() {
  const tbody = $("table-categories");

  try {
    categories = await api("/api/besoins/categories");
  } catch (err) {
    tbody.replaceChildren(ligneVide(2, "Impossible de charger les catégories."));
    console.error("Catégories :", err.message);
    return;
  }

  const maximum = Math.max(...categories.map((c) => Number(c.total) || 0), 1);
  tbody.replaceChildren();

  categories.forEach((item) => {
    const tr = document.createElement("tr");

    const tdNom = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = "pill";
    pill.textContent = item.categorie;
    tdNom.appendChild(pill);

    const tdTotal = document.createElement("td");
    tdTotal.className = "right barre-cell";

    const valeur = document.createElement("div");
    valeur.textContent = formaterNombre(item.total);

    const piste = document.createElement("div");
    piste.className = "barre-track";
    const barre = document.createElement("div");
    barre.className = "barre-fill";
    barre.style.width = Math.max(2, (Number(item.total) / maximum) * 100).toFixed(1) + "%";
    piste.appendChild(barre);

    tdTotal.append(valeur, piste);
    tr.append(tdNom, tdTotal);
    tbody.appendChild(tr);
  });

  remplirSelect($("categorie"), categories, "Sélectionner une catégorie", $("categorie").value);
  remplirSelect($("filtre-categorie"), categories, "Toutes les catégories", $("filtre-categorie").value);
  remplirSelect($("edit-categorie"), categories, null, $("edit-categorie").value);
}

function remplirSelect(select, valeurs, optionVide, valeurConservee) {
  select.replaceChildren();

  if (optionVide !== null) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = optionVide;
    select.appendChild(option);
  }

  valeurs.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.categorie;
    option.textContent = item.categorie;
    select.appendChild(option);
  });

  if (valeurConservee) {
    select.value = valeurConservee;
  }
}

/* ------------------------------------------------------------------ */
/* Journal des dons                                                    */
/* ------------------------------------------------------------------ */

async function chargerDons() {
  const message = $("dons-message");
  const tbody = $("table-dons");
  const categorie = $("filtre-categorie").value;
  const url = categorie
    ? "/api/dons?categorie=" + encodeURIComponent(categorie)
    : "/api/dons";

  try {
    const dons = await api(url);
    donsParId = new Map(dons.map((don) => [String(don._id), don]));
    tbody.replaceChildren();

    if (!dons.length) {
      tbody.appendChild(
        ligneVide(
          6,
          categorie
            ? "Aucun don enregistré pour cette catégorie."
            : "Aucun don enregistré pour le moment."
        )
      );
      afficherMessage(message, "", "succes");
      return;
    }

    dons.forEach((don) => tbody.appendChild(ligneDon(don)));
  } catch (err) {
    tbody.replaceChildren(ligneVide(6, "Impossible de charger les dons."));
    afficherMessage(message, err.message, "erreur");
  }
}

function ligneDon(don) {
  const tr = document.createElement("tr");
  tr.dataset.id = String(don._id);

  const tdDate = document.createElement("td");
  tdDate.textContent = formaterDate(don.dateReception);
  tdDate.title = new Date(don.dateReception).toLocaleString("fr-FR");

  const tdDonneur = document.createElement("td");
  const strong = document.createElement("strong");
  strong.textContent = don.donneur;
  tdDonneur.appendChild(strong);

  const tdProduit = document.createElement("td");
  tdProduit.textContent = don.produit;

  const tdCategorie = document.createElement("td");
  const pill = document.createElement("span");
  pill.className = "pill";
  pill.textContent = don.categorie;
  tdCategorie.appendChild(pill);

  const tdQuantite = document.createElement("td");
  tdQuantite.className = "right";
  tdQuantite.textContent = formaterNombre(don.quantite);

  const tdActions = document.createElement("td");
  tdActions.className = "right";
  const actions = document.createElement("div");
  actions.className = "btn-actions";

  const boutonModifier = document.createElement("button");
  boutonModifier.type = "button";
  boutonModifier.className = "btn-sm";
  boutonModifier.dataset.action = "modifier";
  boutonModifier.textContent = "Modifier";

  const boutonSupprimer = document.createElement("button");
  boutonSupprimer.type = "button";
  boutonSupprimer.className = "btn-sm btn-del";
  boutonSupprimer.dataset.action = "supprimer";
  boutonSupprimer.textContent = "Supprimer";

  actions.append(boutonModifier, boutonSupprimer);
  tdActions.appendChild(actions);

  tr.append(tdDate, tdDonneur, tdProduit, tdCategorie, tdQuantite, tdActions);
  return tr;
}

function ligneVide(colonnes, texte) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = colonnes;
  td.className = "vide";
  td.textContent = texte;
  tr.appendChild(td);
  return tr;
}

function gererActionsDons(evenement) {
  const bouton = evenement.target.closest("button[data-action]");
  if (!bouton) return;

  const ligne = bouton.closest("tr");
  const don = donsParId.get(ligne.dataset.id);
  if (!don) return;

  if (bouton.dataset.action === "modifier") {
    ouvrirEdition(don);
  } else {
    supprimerDon(don);
  }
}

/* ------------------------------------------------------------------ */
/* Création                                                            */
/* ------------------------------------------------------------------ */

async function envoyerDon(evenement) {
  evenement.preventDefault();

  const message = $("form-message");
  const bouton = $("btn-enregistrer");
  const donnees = {
    donneur: $("donneur").value,
    produit: $("produit").value,
    categorie: $("categorie").value,
    quantite: Number($("quantite").value)
  };

  if (
    !donnees.donneur.trim() ||
    !donnees.produit.trim() ||
    !donnees.categorie ||
    !Number.isInteger(donnees.quantite) ||
    donnees.quantite < 1
  ) {
    afficherMessage(message, "Merci de remplir correctement tous les champs.", "erreur");
    return;
  }

  bouton.disabled = true;
  afficherMessage(message, "Enregistrement…", "");

  try {
    await api("/api/dons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(donnees)
    });

    evenement.target.reset();
    afficherMessage(message, "Don enregistré avec succès.", "succes");
    await rafraichirCollecte();
  } catch (err) {
    afficherMessage(message, err.message, "erreur");
  } finally {
    bouton.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Modification                                                        */
/* ------------------------------------------------------------------ */

function ouvrirEdition(don) {
  $("edit-donneur").value = don.donneur;
  $("edit-produit").value = don.produit;
  $("edit-categorie").value = don.categorie;
  $("edit-quantite").value = don.quantite;
  afficherMessage($("edit-message"), "", "");

  const dialogue = $("dialog-edition");
  dialogue.dataset.id = String(don._id);
  dialogue.showModal();
}

async function enregistrerModification(evenement) {
  evenement.preventDefault();

  const dialogue = $("dialog-edition");
  const message = $("edit-message");
  const bouton = $("btn-valider-edition");
  const donnees = {
    donneur: $("edit-donneur").value,
    produit: $("edit-produit").value,
    categorie: $("edit-categorie").value,
    quantite: Number($("edit-quantite").value)
  };

  if (
    !donnees.donneur.trim() ||
    !donnees.produit.trim() ||
    !donnees.categorie ||
    !Number.isInteger(donnees.quantite) ||
    donnees.quantite < 1
  ) {
    afficherMessage(message, "Merci de remplir correctement tous les champs.", "erreur");
    return;
  }

  bouton.disabled = true;
  afficherMessage(message, "Enregistrement…", "");

  try {
    await api("/api/dons/" + encodeURIComponent(dialogue.dataset.id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(donnees)
    });

    dialogue.close();
    await rafraichirCollecte();
    afficherMessage($("dons-message"), "Don modifié avec succès.", "succes");
  } catch (err) {
    afficherMessage(message, err.message, "erreur");
  } finally {
    bouton.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Suppression                                                         */
/* ------------------------------------------------------------------ */

async function supprimerDon(don) {
  const confirmation = confirm(
    "Supprimer définitivement le don de « " +
      don.donneur +
      " » (" +
      don.produit +
      ", quantité " +
      don.quantite +
      ") ?"
  );
  if (!confirmation) return;

  try {
    await api("/api/dons/" + encodeURIComponent(don._id), { method: "DELETE" });
    await rafraichirCollecte();
    afficherMessage($("dons-message"), "Don supprimé.", "succes");
  } catch (err) {
    afficherMessage($("dons-message"), err.message, "erreur");
  }
}
