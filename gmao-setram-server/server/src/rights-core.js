// Droits d'accès : logique PURE (sans accès à la configuration ni à la base), partagée avec la démonstration en navigateur.
/*
 * Volets (identiques à l'interface) :
 * 0 Arborescence · 1 DI · 2 OT · 3 Planning préventif · 4 Gestion de stock
 * 5 Gestion du personnel · 6 Indicateurs de performance · 7 Rapports d'activité
 * 8 Gestion et suivi des matériaux (séparé de l'arborescence depuis la v1.20)
 * 9 Sûreté de fonctionnement · 10 Suivi des contrats · 11 Suivi des cahiers des charges · 12 Pénalités
 */
export const VOLET_INDICATEURS = 6;

// Chaque collection est rattachée à un volet d'écriture (volet).
//  - shared  : donnée commune à toutes les unités (unit = '') ; accessible si l'utilisateur
//              a le volet dans AU MOINS une unité (intervenants, appareils de mesure… ; le magasin est par unité depuis la v1.21)
//  - readVolets : volets supplémentaires autorisés en LECTURE (ex. Indicateurs, ou DI qui lisent les équipements)
//  - readAll : lisible par tout utilisateur connecté (référentiels : systèmes, arborescence, jours fériés)
//  - writeVolets : volets autorisés en ÉCRITURE quand il y en a plusieurs (sinon : volet)
export const COLLECTIONS = {
  equipements:  { volet: 0, readVolets: [0, 1, 2, 3, 6] },
  dis:          { volet: 1, readVolets: [1, 6] },
  bts:          { volet: 2, readVolets: [2, 6] },
  planning:     { volet: 3, readVolets: [3, 6] },
  // compteurs d'équipement (km, heures…) : relevés saisis par le préventif ou par le technicien à la clôture d'un OT
  compteurs_eq: { volet: 3, writeVolets: [2, 3], readVolets: [0, 2, 3, 6] },
  // magasin PAR UNITÉ (v1.21) : articles, DS, BS, BR et décharges sont rattachés à une unité ; le gestionnaire de stock
  // d'une unité ne voit que le magasin de son unité. Pas de filtre par système (enregistrés avec system = null).
  // articles lisibles depuis les OT et le préventif (pièces utilisées) ; DS créées depuis un OT
  pieces:       { volet: 4, readVolets: [2, 3, 4, 6] },
  dss:          { volet: 4, readVolets: [2, 4, 6], writeVolets: [2, 4] },
  bs:           { volet: 4 },
  brs:          { volet: 4 },
  decharges:    { volet: 4 },
  intervenants: { volet: 5, shared: true, readVolets: [2, 3, 5, 6] },
  prestataires: { volet: 5, shared: true, readVolets: [2, 3, 5, 6] },
  // gestion et suivi des matériaux (volet 8) : appareils de mesure, contrôles réglementaires, organismes
  mesures:      { volet: 8, shared: true, readVolets: [8, 6] },
  controles:    { volet: 8, shared: true, readVolets: [8, 6] },
  organismes:   { volet: 8, shared: true, readVolets: [8, 6] },
  // rapports d'activité maintenance des UO (volet 7) : préparés par l'UO, revus et validés par la DG
  rapports:     { volet: 7, readVolets: [7], writeVolets: [7] },
  // pénalités (volet 12) : une fiche par unité
  penalites:    { volet: 12, readVolets: [12], writeVolets: [12] },
  // suivi des contrats et cahiers des charges (volet 10) : contrats par unité, pièce jointe Word / PDF obligatoire
  contrats:     { volet: 10, readVolets: [10], writeVolets: [10] },
  // cahiers des charges (volet 11) : suivi des réserves, versions du cahier, destinataires
  cahiers:      { volet: 11, readVolets: [11], writeVolets: [11] },
  // sûreté de fonctionnement (volet 9) : actions de maintenance issues des rapports de l'ingénieur SDF de l'unité
  sdf:          { volet: 9, readVolets: [9], writeVolets: [9] },
  // charge mensuelle du rapport d'activité (RAM) saisie par unité et par mois : sert au taux d'efficience (Indicateurs → Ressources humaines)
  charge_ram:   { volet: 6, readVolets: [6] },
  // seuils des indicateurs et échelles AMDEC : lus par tous, modifiables par le super administrateur seul (contrôle dans profils-core.js)
  parametres_kpi: { volet: 6, shared: true, readAll: true },
  // liste des familles de causes : lue par tous, modifiable par le super administrateur seul (profils-core.js)
  familles_causes: { volet: 2, shared: true, readAll: true },
  // suivi du traitement des recommandations de la Maintenance prédictive et de l'Optimisation de la maintenance (Indicateurs)
  suivi_maintenance: { volet: 6, readVolets: [6] },
  // demandes d'expertise / d'assistance (onglet Validation) : chargé / responsable maintenance → expert DG
  demandes:     { volet: 2, readVolets: [2] },
  // profils créés par le super administrateur (organigramme) : lisibles par tous, modifiables par le super admin seul
  profils:      { volet: 0, shared: true, readAll: true },
  systemes:     { volet: 0, shared: true, readAll: true },
  arborescence: { volet: 0, shared: true, readAll: true },
  feries:       { volet: 5, shared: true, readAll: true },
};

const arr = (v) => (Array.isArray(v) ? v : []);

export function unitGrant(user, unit) {
  if (user.super_admin) return { all: true };
  const g = user.droits?.[unit];
  return g ? { systems: arr(g.systems), volets: arr(g.volets), kpi: g.kpi } : null;
}

function voletOk(user, unit, volet) {
  if (user.super_admin) return true;
  const g = unitGrant(user, unit);
  return !!g && g.volets.includes(volet);
}

function systemOk(user, unit, system) {
  if (user.super_admin) return true;
  const g = unitGrant(user, unit);
  if (!g) return false;
  return !system || g.systems.includes('*') || g.systems.includes(system);   // « * » : tous les systèmes (administrateur UO)
}

function voletAny(user, volet) {
  if (user.super_admin) return true;
  return Object.values(user.droits || {}).some(g => arr(g?.volets).includes(volet));
}

export function canRead(user, collection, unit, system) {
  const def = COLLECTIONS[collection];
  if (!def) return false;
  if (def.readAll) return true;
  const volets = def.readVolets || [def.volet];
  if (def.shared) return volets.some(v => voletAny(user, v));
  return volets.some(v => voletOk(user, unit, v)) && systemOk(user, unit, system);
}

export function canWrite(user, collection, unit, system) {
  const def = COLLECTIONS[collection];
  if (!def) return false;
  const volets = def.writeVolets || [def.volet];
  if (def.shared) return volets.some((v) => voletAny(user, v));
  return volets.some((v) => voletOk(user, unit, v)) && systemOk(user, unit, system);
}
