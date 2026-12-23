/*
 * Suivi des contrats (volet 10) — logique PURE partagée par le serveur et l'interface.
 * Un contrat : code (CTR-ALG-2026-001), unit, nom (« Nom / référence du contrat »), type, dateDebut, dureeMois, montant,
 * fichiers[] (contrat signé en Word ou PDF, OBLIGATOIRE), etat : « Incomplet » (créé, pièce pas encore déposée) → « Actif ».
 * Un contrat « Actif » a toujours sa pièce jointe : le serveur refuse l'enregistrement sinon.
 */
export const TYPE_ROULANT = 'Matériel roulant';
export const TYPE_HORS_ROULANT = 'Hors matériel roulant';
export const TYPES_CONTRAT = [TYPE_ROULANT, TYPE_HORS_ROULANT];
export const ETAT_INCOMPLET = 'Incomplet';
export const ETAT_ACTIF = 'Actif';
export const ETATS_CONTRAT = [ETAT_INCOMPLET, ETAT_ACTIF];
// Préavis de notification avant l'expiration (étape suivante : envoi des alertes) : 12 mois (roulant), 6 mois (hors roulant)
export const PREAVIS_MOIS = { [TYPE_ROULANT]: 12, [TYPE_HORS_ROULANT]: 6 };

const FORMAT = /^\d{4}-\d{2}-\d{2}$/;
export function dateValide(s) {
  if (typeof s !== 'string' || !FORMAT.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
// ajoute n mois (n < 0 : retranche) ; le 31 janvier + 1 mois = 28 ou 29 février
export function ajouterMois(s, n) {
  const t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1 + n, 1));
  const dernier = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(+s.slice(8, 10), dernier));
  return t.toISOString().slice(0, 10);
}
export const dateFinContrat = (c) => (dateValide(c?.dateDebut) && Number.isInteger(c?.dureeMois) ? ajouterMois(c.dateDebut, c.dureeMois) : null);
export const dateNotification = (c) => {
  const fin = dateFinContrat(c), m = PREAVIS_MOIS[c?.type];
  return fin && m ? ajouterMois(fin, -m) : null;
};
// Alerte à suivre : { niveau: 'expire' | 'preavis', fin, jours } ; null tant que la date de préavis n'est pas atteinte
export function alerteContrat(c, jour = new Date().toISOString().slice(0, 10)) {
  const fin = dateFinContrat(c), notif = dateNotification(c);
  if (!fin || !notif || jour < notif) return null;
  const jours = Math.round((Date.parse(fin) - Date.parse(jour)) / 86400000);
  return { niveau: jours < 0 ? 'expire' : 'preavis', fin, jours };
}
export const texteAlerte = (a) => {
  const le = a.fin.split('-').reverse().join('/');
  return a.niveau === 'expire' ? `expiré depuis le ${le}` : `expire le ${le} (dans ${a.jours} j) : préparer le cahier des charges`;
};
const texte = (t, min, max) => typeof t === 'string' && t.trim().length >= min && t.length <= max;

export function controleContrat(cur, next) {
  if (!next) return null;                                                          // suppression
  if (!texte(next.nom, 2, 200)) return 'Indiquez le nom / la référence du contrat.';
  if (!TYPES_CONTRAT.includes(next.type)) return 'Choisissez le type de contrat (matériel roulant ou hors matériel roulant).';
  if (!dateValide(next.dateDebut)) return 'Choisissez la date de début du contrat.';
  if (!Number.isInteger(next.dureeMois) || next.dureeMois < 1 || next.dureeMois > 600) return 'La durée du contrat est un nombre entier de mois (1 à 600).';
  if (typeof next.montant !== 'number' || !Number.isFinite(next.montant) || next.montant < 0 || next.montant > 1e13) return 'Indiquez le montant du contrat (nombre positif).';
  if (!ETATS_CONTRAT.includes(next.etat)) return 'État invalide (Incomplet ou Actif).';
  const f = Array.isArray(next.fichiers) ? next.fichiers : [];
  if (f.length > 10 || f.some((x) => !x || typeof x.id !== 'string')) return 'Pièces jointes invalides.';
  if (next.etat === ETAT_ACTIF && f.length < 1) return 'La pièce jointe du contrat (Word ou PDF) est obligatoire.';
  if (cur) for (const k of ['code', 'unit']) if (cur[k] !== next[k]) return `Le champ « ${k} » d'un contrat ne se modifie pas.`;
  return null;
}
