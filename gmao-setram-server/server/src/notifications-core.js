// Notifications : logique PURE (sans base de données), partagée avec la démonstration en navigateur.
// Qui prévenir quand un élément change d'état ; le texte ne contient que le numéro et l'équipement (aucun détail sensible,
// il peut partir par e-mail).
import { nomProfil, TOUS_SYSTEMES, catalogue } from './profils-core.js';
import { evenementsRapport } from './rapports-core.js';

const CHARGES = ['Chargé système', 'Responsable système'];
// Contrôles réglementaires et étalonnages : le responsable maintenance (volet 8 « Gestion et suivi des matériaux » requis)
export const RESPONSABLES_MAINTENANCE = ['Responsable système', 'Administrateur UO'];
const NOMS_CONTROLE = { controles: 'Contrôle réglementaire', mesures: 'Étalonnage' };
const objetControle = (collection, d) => `${NOMS_CONTROLE[collection] || 'Contrôle'} ${d.code}${d.nom ? ' — ' + d.nom : ''}`;

// Alertes des contrôles : type 'controle_echeance' (30 / 15 / 7 jours avant), 'controle_a_controler', 'controle_expire', 'controle_non_conforme'
export function evenementControle(type, collection, d, extra = {}) {
  const o = objetControle(collection, d);
  const texte = {
    controle_echeance: `${o} : échéance dans ${extra.jours} jour(s), le ${extra.date}`,
    controle_a_controler: `${o} : passé à l'état « À contrôler » (date de contrôle atteinte : ${extra.date})`,
    controle_expire: `${o} : passé à l'état « Contrôle expiré »${extra.cause ? ' — ' + extra.cause : ''}`,
    controle_non_conforme: `${o} : certificat n° ${extra.numero} enregistré avec le résultat NON CONFORME`,
  }[type];
  return { type, cibles: RESPONSABLES_MAINTENANCE, volet: 8, texte };
}

// -> [{ type, cibles: [profils], texte }]
export function evenements(collection, cur, next, auteur) {
  if (!next) return [];
  if (collection === 'rapports') return evenementsRapport(cur, next, auteur);
  const qui = auteur?.nom || auteur?.id || 'quelqu\'un';
  const objet = (d) => `${d.code}${d.eq ? ' — ' + d.eq : ''}`;
  const out = [];
  if (collection === 'bts') {
    const reprise = next.validationDG?.etat === 'À reprendre' && cur?.validationDG?.etat !== 'À reprendre';
    if (reprise) {
      out.push({ type: 'ot_a_reprendre', cibles: CHARGES, texte: `OT ${objet(next)} à reprendre (validation : ${qui}) : ${next.validationDG.motif || ''}`.trim() });
    } else if (next.etat === 'À clôturer' && cur?.etat !== 'À clôturer') {
      out.push({ type: 'ot_a_cloturer', cibles: CHARGES, texte: `OT ${objet(next)} à clôturer : saisie terminée par ${qui}` });
    }
    if (next.etat === 'Clôturé' && cur?.etat !== 'Clôturé' && nomProfil(auteur?.role) === 'Chargé système') {
      out.push({ type: 'ot_cloture', cibles: ['Responsable système'], texte: `OT ${objet(next)} clôturé par ${qui} (chargé système) : à valider` });
    }
  } else if (collection === 'demandes') {
    const lib = `Demande d'${String(next.type || '').toLowerCase()} ${next.code}${next.eq ? ' — ' + next.eq : ''}`;
    if (!cur && next.etat === 'Envoyée') out.push({ type: 'demande_envoyee', capaciteValide: true, texte: `${lib} envoyée par ${qui}` });
    else if (cur && cur.etat !== next.etat && ['En cours', 'Traitée'].includes(next.etat)) {
      out.push({ type: 'demande_' + (next.etat === 'Traitée' ? 'traitee' : 'en_cours'), cibles: CHARGES, texte: `${lib} ${next.etat === 'Traitée' ? 'traitée' : 'prise en charge'} par ${qui} (Expert DG)` });
    }
  } else if (['equipements', 'planning', 'arborescence', 'compteurs_eq'].includes(collection)) {
    if (next.validationDG?.etat === 'À reprendre' && cur?.validationDG?.etat !== 'À reprendre') {
      const lib = { equipements: 'Équipement', planning: 'Plan préventif', arborescence: 'Sous-système', compteurs_eq: 'Compteur' }[collection];
      out.push({ type: 'referentiel_a_reprendre', cibles: CHARGES, texte: `${lib} ${next.code || next.system || ''} à reprendre (Expert DG ${qui}) : ${next.validationDG.motif || ''}`.trim() });
    }
  }
  return out;
}

// Le compte `u` (forme base : role, actif, droits, super_admin) doit-il recevoir l'événement sur (unit, system) ?
export function estDestinataire(u, evt, unit, system, auteurId) {
  if (!u || !u.actif || u.id === auteurId) return false;
  if (u.super_admin) return !!evt.superAdmins;
  if (evt.voletUnite !== undefined) return !!u.droits?.[unit]?.volets?.includes(evt.voletUnite);   // qui suit ce volet dans cette unité
  if (evt.ids) return evt.ids.includes(u.id);                        // destinataires désignés (experts attendus d'un rapport)
  const nom = nomProfil(u.role), p = catalogue()[nom];
  if (evt.volet !== undefined && !Object.values(u.droits || {}).some((g) => Array.isArray(g?.volets) && g.volets.includes(evt.volet))) return false;
  const parProfil = (evt.cibles || []).includes(nom)
    || (evt.capaciteValide && p?.valide)
    || (evt.capaciteRapports && p?.rapports === evt.capaciteRapports)
    // profils créés par le super admin : prévenus des OT à clôturer s'ils clôturent (hors périmètre « tous systèmes »)
    || ((evt.cibles || []).includes('Chargé système') && p?.personnalise && p.cloture && !p.tousSystemes && !p.lectureSeule);
  if (!parProfil) return false;
  // élément sans unité (arborescence) : toute unité où la personne suit ce système
  const grants = unit ? [(u.droits || {})[unit]].filter(Boolean) : Object.values(u.droits || {});
  return grants.some((g) => {
    const sys = Array.isArray(g.systems) ? g.systems : [];
    return !system || sys.includes(TOUS_SYSTEMES) || sys.includes(system);
  });
}
