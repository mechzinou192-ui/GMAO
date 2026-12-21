/*
 * Sûreté de fonctionnement (SDF) — suivi des actions de maintenance issues des rapports de l'ingénieur SDF de chaque unité.
 * Module partagé par le serveur (contrôle des écritures) et l'interface (affichage, indicateurs).
 *
 * Une fiche = UNE action de maintenance issue d'un rapport SDF (le rapport lui-même est joint à la fiche) :
 *   code, unit, dateRapport (date de mise du rapport), ingenieur / ingenieurId (chargés automatiquement),
 *   probleme (problème détecté), actionProposee, responsable (qui fait l'action), echeance,
 *   dateAction (date de mise en œuvre de l'action), dateCloture, etat ('En cours' → 'Clôturée'), fichiers[].
 *
 * Durées en jours calendaires, jour de départ COMPTÉ : action et clôture le même jour = 1 jour (pas de division par zéro).
 *   durée de traitement = dateAction → dateCloture (actions clôturées)
 *   durée d'échéance    = dateAction → échéance
 * Indicateurs :
 *   1. taux de clôture            = actions clôturées / actions totales
 *   2. part de chaque action      = durée de traitement de l'action / durée de traitement totale (actions clôturées)
 *   3. réactivité de chaque action = durée d'échéance / durée de traitement (≥ 100 % : clôturée dans les délais)
 */
export const ETAT_EN_COURS = 'En cours';
export const ETAT_CLOTUREE = 'Clôturée';
export const ETATS_SDF = [ETAT_EN_COURS, ETAT_CLOTUREE];

const FORMAT = /^\d{4}-\d{2}-\d{2}$/;
export function dateValide(s) {
  if (typeof s !== 'string' || !FORMAT.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const numJour = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;
// nombre de jours de debut à fin, les deux jours compris ; null si une date manque ou si fin < debut
export function joursInclus(debut, fin) {
  if (!dateValide(debut) || !dateValide(fin)) return null;
  const n = Math.round(numJour(fin) - numJour(debut)) + 1;
  return n >= 1 ? n : null;
}

export const estCloturee = (a) => a?.etat === ETAT_CLOTUREE;
export const dureeTraitement = (a) => (estCloturee(a) ? joursInclus(a.dateAction, a.dateCloture) : null);
export const dureeEcheance = (a) => joursInclus(a?.dateAction, a?.echeance);
// réactivité : durée d'échéance / durée de traitement (actions clôturées seulement)
export function reactivite(a) {
  const t = dureeTraitement(a), e = dureeEcheance(a);
  return t && e ? e / t : null;
}
// action en cours dont l'échéance est dépassée (aujourd'hui = AAAA-MM-JJ)
export const enRetard = (a, aujourdhui) => !estCloturee(a) && dateValide(a?.echeance) && dateValide(aujourdhui) && a.echeance < aujourdhui;

export function indicateursSdf(actions, aujourdhui = '') {
  const liste = Array.isArray(actions) ? actions : [];
  const cloturees = liste.filter((a) => dureeTraitement(a) !== null);
  const totalTraitement = cloturees.reduce((s, a) => s + dureeTraitement(a), 0);
  const totalEcheance = cloturees.reduce((s, a) => s + (dureeEcheance(a) || 0), 0);
  const parAction = {};
  for (const a of liste) {
    const t = dureeTraitement(a);
    parAction[a.code] = {
      traitement: t,
      echeance: dureeEcheance(a),
      part: t !== null && totalTraitement ? t / totalTraitement : null,
      reactivite: reactivite(a),
    };
  }
  return {
    total: liste.length,
    cloturees: liste.filter(estCloturee).length,
    enCours: liste.filter((a) => !estCloturee(a)).length,
    enRetard: liste.filter((a) => enRetard(a, aujourdhui)).length,
    tauxCloture: liste.length ? liste.filter(estCloturee).length / liste.length : null,
    totalTraitement,
    dureeMoyenne: cloturees.length ? totalTraitement / cloturees.length : null,
    reactiviteGlobale: totalTraitement ? totalEcheance / totalTraitement : null,    // Σ durées d'échéance / Σ durées de traitement
    parAction,
  };
}
export const pourcent = (x, d = 0) => (x === null || x === undefined ? '—' : (x * 100).toFixed(d).replace('.', ',') + ' %');

const texte = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max;

/*
 * Contrôle d'une fiche SDF à l'écriture (le droit « ingénieur SDF » est vérifié à part, dans profils-core.js).
 * cur / next = données avant / après (null = création / suppression). Renvoie un message (refus) ou null.
 */
export function controleSdf(user, cur, next) {
  if (!next) return null;                                                          // suppression : autorisée à l'ingénieur de l'unité
  if (!texte(next.probleme, 3, 2000)) return 'Décrivez le problème détecté (3 caractères au moins).';
  if (!texte(next.actionProposee, 3, 2000)) return 'Décrivez l\'action proposée (3 caractères au moins).';
  if (!texte(next.responsable, 2, 120)) return 'Indiquez le responsable de l\'action.';
  for (const [k, lib] of [['dateRapport', 'la date du rapport'], ['dateAction', 'la date de l\'action'], ['echeance', 'l\'échéance']])
    if (!dateValide(next[k])) return `Choisissez ${lib} (AAAA-MM-JJ).`;
  if (next.echeance < next.dateAction) return 'L\'échéance ne peut pas précéder la date de l\'action.';
  if (!ETATS_SDF.includes(next.etat)) return 'État invalide (En cours ou Clôturée).';
  if (next.etat === ETAT_CLOTUREE) {
    if (!dateValide(next.dateCloture)) return 'Choisissez la date de clôture de l\'action.';
    if (next.dateCloture < next.dateAction) return 'La date de clôture ne peut pas précéder la date de l\'action.';
  } else if (next.dateCloture) return 'Une action en cours n\'a pas de date de clôture.';
  if (!cur) {
    if (next.etat !== ETAT_EN_COURS) return 'Une nouvelle action démarre « En cours ».';
    if (next.ingenieurId !== user.id) return 'L\'ingénieur SDF de la fiche est l\'utilisateur connecté.';
  } else {
    for (const k of ['code', 'unit', 'ingenieurId', 'ingenieur']) if (cur[k] !== next[k]) return `Le champ « ${k} » d'une fiche SDF ne se modifie pas.`;
  }
  return null;
}
