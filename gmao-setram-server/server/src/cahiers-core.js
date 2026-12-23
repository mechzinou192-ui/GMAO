/*
 * Suivi des cahiers des charges (volet 11) — logique PURE partagée par le serveur et l'interface.
 * Un cahier : code (CDC-ALG-2026-001), unit, nom (« Nom / référence du contrat »), type, createurId / createur (choisi dans la liste des
 * utilisateurs), dateRedaction, dateTransmissionAchats, destinataires[] ({ id?, nom } : compte existant ou personne saisie à la main),
 * fichiers[] (versions du cahier : version 0 = initiale, k = nouveau cahier joint après la réserve k),
 * reserves[] ({ numero, dateRemise, dateFinTraitement }), etat « En cours » → « Clôturé » avec dateSortieFinale.
 * Cycle : transmission aux achats → réserve n°1 (remise, fin de traitement) → nouveau cahier → clôture (date de sortie finale)
 * ou réserve suivante, autant de fois que nécessaire.
 */
import { TYPES_CONTRAT, dateValide } from './contrats-core.js';
export const ETAT_EN_COURS = 'En cours';
export const ETAT_CLOTURE = 'Clôturé';
const texte = (t, min, max) => typeof t === 'string' && t.trim().length >= min && t.length <= max;

// la réserve en cours de traitement (dernière, sans date de fin de traitement), sinon null
export const reserveOuverte = (c) => (c?.reserves || []).find((r) => !r.dateFinTraitement) || null;
export const peutCloturer = (c) => c?.etat === ETAT_EN_COURS && !reserveOuverte(c);

export function controleCahier(cur, next) {
  if (!next) return null;                                                          // suppression
  if (!texte(next.nom, 2, 200)) return 'Indiquez le nom / la référence du contrat.';
  if (!TYPES_CONTRAT.includes(next.type)) return 'Choisissez le type (matériel roulant ou hors matériel roulant).';
  if (!texte(next.createurId, 1, 60) || !texte(next.createur, 1, 120)) return 'Choisissez le créateur du cahier des charges.';
  if (!dateValide(next.dateRedaction)) return 'Choisissez la date de rédaction.';
  if (!dateValide(next.dateTransmissionAchats)) return 'Choisissez la date de transmission aux achats.';
  if (next.dateTransmissionAchats < next.dateRedaction) return 'La transmission aux achats ne peut pas précéder la rédaction.';
  const dest = Array.isArray(next.destinataires) ? next.destinataires : null;
  if (!dest || dest.length > 30 || dest.some((d) => !d || !texte(d.nom, 2, 120) || (d.id !== undefined && !texte(d.id, 1, 60)))) return 'Destinataires invalides (30 au plus, nom de 2 caractères au moins).';
  const f = Array.isArray(next.fichiers) ? next.fichiers : null;
  if (!f || f.length > 30 || f.some((x) => !x || typeof x.id !== 'string' || !Number.isInteger(x.version) || x.version < 0)) return 'Pièces jointes invalides.';
  const res = Array.isArray(next.reserves) ? next.reserves : null;
  if (!res || res.length > 50) return 'Réserves invalides.';
  for (let i = 0; i < res.length; i++) {
    const r = res[i];
    if (!r || r.numero !== i + 1) return 'Les réserves se numérotent dans l\'ordre (n°1, n°2…).';
    if (!dateValide(r.dateRemise)) return `Réserve n°${r.numero} : choisissez la date de remise de la réserve.`;
    if (r.dateRemise < next.dateTransmissionAchats) return `Réserve n°${r.numero} : la remise ne peut pas précéder la transmission aux achats.`;
    if (i && res[i - 1].dateFinTraitement && r.dateRemise < res[i - 1].dateFinTraitement) return `Réserve n°${r.numero} : la remise ne peut pas précéder la fin de traitement de la réserve précédente.`;
    if (r.dateFinTraitement !== undefined && r.dateFinTraitement !== '') {
      if (!dateValide(r.dateFinTraitement)) return `Réserve n°${r.numero} : date de fin de traitement invalide.`;
      if (r.dateFinTraitement < r.dateRemise) return `Réserve n°${r.numero} : la fin de traitement ne peut pas précéder la remise.`;
    } else if (i < res.length - 1) return `Réserve n°${r.numero} : indiquez sa date de fin de traitement avant d'ouvrir la suivante.`;
    if (f.some((x) => x.version > res.length)) return 'Une pièce jointe se rapporte à une réserve inexistante.';
  }
  if (next.etat !== ETAT_EN_COURS && next.etat !== ETAT_CLOTURE) return 'État invalide (En cours ou Clôturé).';
  if (next.etat === ETAT_CLOTURE) {
    if (reserveOuverte(next)) return 'Une réserve est encore en cours de traitement : impossible de clôturer.';
    if (!dateValide(next.dateSortieFinale)) return 'Choisissez la date de sortie finale du cahier des charges.';
    const dernier = res.length ? res[res.length - 1].dateFinTraitement : next.dateTransmissionAchats;
    if (next.dateSortieFinale < dernier) return 'La sortie finale ne peut pas précéder la dernière étape du cahier.';
  } else if (next.dateSortieFinale) return 'Un cahier en cours n\'a pas de date de sortie finale.';
  if (cur) for (const k of ['code', 'unit']) if (cur[k] !== next[k]) return `Le champ « ${k} » d'un cahier des charges ne se modifie pas.`;
  return null;
}
