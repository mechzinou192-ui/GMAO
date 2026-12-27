// Justification des OT non réalisés à la date prévue : règles PURES, partagées par le serveur, l'écran et la démonstration.
export const BLOCAGES_PIECE = ['Service Achats', 'Magasin', 'Fournisseur (livraison)', 'Cellule des marchés', 'Validation / budget', 'Autre'];
export const CAUSES = {
  piece: ['Demande non encore transmise', 'Consultation / commande en cours', 'Livraison en attente', 'Pièce introuvable ou obsolète', 'Budget ou validation en attente', 'Autre'],
  autre: ['Manque d\'effectif', 'Absence ou congé', 'Équipement non disponible (exploitation)', 'Consignation non accordée', 'Priorité à une intervention corrective', 'Outillage non disponible', 'Sous-traitant', 'Conditions météo', 'Oubli de planification', 'Autre'],
};
// La personne qui justifie a ce nombre de jours « dans sa main » : la justification est demandée à partir de ce retard.
export const DELAI_JUSTIF_JOURS = 7;           // préventif : affiché en rattrapé et justifié à partir de 7 jours
export const DELAI_AFFICHAGE_CORRECTIF_JOURS = 2; // correctif : affiché à partir de 48 h
export const DELAI_JUSTIF_CORRECTIF_JOURS = 3;    // correctif : justifié à partir de 72 h
// « Autre » doit toujours être précisé (cause, ou lieu du blocage).
const avecPrecision = (v, p) => (v === 'Autre' && String(p || '').trim() ? 'Autre : ' + String(p).trim() : v || '');
export const libelleCause = (j) => avecPrecision(j?.cause, j?.causeAutre);
export const libelleBlocage = (j) => avecPrecision(j?.blocage, j?.blocageAutre);
// Attente pièce : justifiée par l'administrateur UO. Autres causes : par le chargé ou le responsable du système.
// `def` = définition du profil (profils-core) ; le super administrateur peut tout justifier.
export function droitJustifier(def, superAdmin, categorie) {
  if (superAdmin) return true;
  if (!def || !def.cloture || def.lectureSeule) return false;
  return categorie === 'piece' ? !!def.tousSystemes : !def.tousSystemes;
}
const trie = (v) => (Array.isArray(v) ? v.map(trie) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, trie(v[k])])) : v);
const memes = (a, b) => JSON.stringify(trie(a)) === JSON.stringify(trie(b));
const controleUne = (def, avant, j, attentePiece) => {
  if (memes(avant ?? null, j ?? null)) return null;
  if (!j) return 'Une justification enregistrée ne se supprime pas.';
  // validation par un responsable : seul le champ « validation » change
  const sans = ({ validation, ...r }) => r;
  if (avant && memes(sans(avant), sans(j))) {
    if (!def || !def.valideOT || def.lectureSeule) return 'La validation des justifications est réservée aux responsables.';
    if (j.validation?.statut === 'renvoyée' && !String(j.validation.motif || '').trim()) return 'Indiquez le motif du renvoi.';
    return null;
  }
  if (j.validation) return 'Une justification modifiée doit être validée de nouveau.';
  if (!CAUSES[j.categorie]) return 'Catégorie de justification invalide.';
  if (attentePiece && j.categorie !== 'piece') return 'OT en attente de pièce : la justification est celle de l\'administrateur UO.';
  if (!droitJustifier(def, false, j.categorie)) return j.categorie === 'piece'
    ? 'Attente de pièce : seul l\'administrateur UO justifie.'
    : 'Cette justification est faite par le chargé ou le responsable du système.';
  if (avant && avant.categorie !== j.categorie && !droitJustifier(def, false, avant.categorie) && !attentePiece) return 'Vous ne pouvez pas remplacer la justification d\'un autre rôle.';
  if (!String(j.cause || '').trim() || !String(j.com || '').trim()) return 'Cause et commentaire obligatoires.';
  if (j.categorie === 'piece' && !String(j.blocage || '').trim()) return 'Indiquez où se trouve le blocage.';
  if (j.cause === 'Autre' && !String(j.causeAutre || '').trim()) return 'Précisez la cause « Autre ».';
  if (j.categorie === 'piece' && j.blocage === 'Autre' && !String(j.blocageAutre || '').trim()) return 'Précisez le lieu du blocage « Autre ».';
  return null;
};
// Écriture d'un OT (justif) ou d'un plan (justifs par date de visite manquée ou non déclenchée).
export function controleJustif(def, collection, cur, next) {
  if (!next) return null;
  if (collection === 'bts') return controleUne(def, cur?.justif, next.justif, cur?.etat === 'En attente pièce');
  if (collection === 'planning') {
    const a = cur?.justifs || {}, b = next.justifs || {};
    for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) { const e = controleUne(def, a[d], b[d], false); if (e) return e; }
  }
  return null;
}
