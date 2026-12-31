// Journal des plans préventifs : toute modification, désactivation ou réactivation est justifiée et conservée sur le plan.
const txt = (v) => String(v ?? '');
const liste = (v) => JSON.stringify(v || []);
const CHAMPS = [['nom', 'Équipement'], ['eq', 'Code équipement'], ['noeud', 'Nœud'], ['periode', 'Périodicité'], ['date', 'Échéance'],
  ['horaire', 'Durée de travail'], ['consignation', 'Consignation'], ['compteur', 'Compteur'], ['pas', 'Pas'], ['seuil', 'Seuil d’alerte'], ['valeurDernier', 'Valeur au dernier passage']];
const LISTES = [['assignes', 'Intervenants'], ['piecesPrevues', 'Pièces'], ['outillage', 'Outillage'], ['consommables', 'Consommables']];

export function changementsPlan(avant, apres) {
  const details = [];
  CHAMPS.forEach(([k, l]) => { if (txt(avant[k]) !== txt(apres[k])) details.push(`${l} : ${txt(avant[k]) || '—'} → ${txt(apres[k]) || '—'}`); });
  LISTES.forEach(([k, l]) => { if (liste(avant[k]) !== liste(apres[k])) details.push(`${l} modifiés`); });
  // tâches : comparaison avec les répétitions (deux tâches au même libellé comptent deux fois)
  const reste = [...(apres.taches || [])];
  const supprimees = (avant.taches || []).filter((t) => { const i = reste.indexOf(t); if (i < 0) return true; reste.splice(i, 1); return false; });
  supprimees.forEach((t) => details.push(`Tâche supprimée : ${t}`));
  reste.forEach((t) => details.push(`Tâche ajoutée : ${t}`));
  return { details, supprimees };
}

export function ajouterHistorique(plan, { action, motif, par, detail = [], fichier = null }, le = new Date().toISOString()) {
  return [...(plan.historique || []), { le, par, action, motif: motif.trim(), detail, ...(fichier ? { fichier: { id: fichier.id, name: fichier.name } } : {}) }];
}

// rapport obligatoire selon l'action : valeurs de départ, que le super administrateur peut changer
export const RAPPORTS_CODE = 'RAPPORTS_PLAN';
export const RAPPORT_DEFAUT = { Ajout: true, 'Désactivation': false, 'Désactivation définitive': true, 'Réactivation': true, 'Suppression de tâche': true, Modification: false };

// rapport joint après coup à une ligne de l'historique (jamais en remplacement d'un rapport existant)
export const joindreAHistorique = (plan, le, fichier, par, quand = new Date().toISOString()) => (plan.historique || []).map((h) => (
  h.le === le && !h.fichier ? { ...h, fichier: { id: fichier.id, name: fichier.name }, joint: { le: quand, par } } : h));

// lignes du suivi : tout l'historique, le plus récent d'abord
export const lignesHistorique = (planning) => (planning || []).flatMap((p) => (p.historique || []).map((h) => ({ ...h, plan: p.code, nom: p.nom, eq: p.eq })))
  .sort((a, b) => String(b.le).localeCompare(String(a.le)));

// étiquette d'une ligne de détail : ce qui a été modifié
export const libModif = (d) => (d.startsWith('Tâche supprimée') ? 'Suppression de tâche' : d.startsWith('Tâche ajoutée') ? 'Ajout de tâche'
  : 'Changement : ' + d.split(' : ')[0].replace(/ modifié(e)?s?$/, '').toLowerCase());
export const typesModif = (lignes) => [...new Set(lignes.filter((h) => h.action === 'Modification' || h.action === 'Suppression de tâche').flatMap((h) => (h.detail || []).map(libModif)))];
