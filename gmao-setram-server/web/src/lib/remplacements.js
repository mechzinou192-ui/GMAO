// OT préventifs ouverts dont un intervenant est en congé, et remplaçants possibles (le moins chargé d'abord).
import { congeAt } from './jours.js';
import { interDuSysteme, interPourSys } from './equipes.js';
import { estOTPreventif } from './preventif.js';

export const otOuvert = (b) => b.etat !== 'Clôturé' && !String(b.etat || '').startsWith('Annul');
const noms = (b) => [...new Set([...(b.assignes || []), ...(b.intervenants || []).map((i) => i.nom)])];

export function remplacements({ bts, tous = bts, inter, sysDe, aujourdhui }) {
  const charge = {};
  tous.filter(otOuvert).forEach((b) => noms(b).forEach((n) => { charge[n] = (charge[n] || 0) + 1; }));
  return bts.filter((b) => estOTPreventif(b) && otOuvert(b)).flatMap((b) => noms(b).flatMap((nom) => {
    const p = inter.find((i) => i.nom === nom);
    // date à laquelle le travail reste à faire : l'échéance, ou aujourd'hui si elle est passée
    const date = b.echeance && b.echeance > aujourdhui ? b.echeance : aujourdhui;
    const conge = congeAt(p, date);
    if (!conge) return [];
    const sys = sysDe(b.eq);
    const candidats = interDuSysteme(interPourSys(inter, sys), sys)
      .filter((i) => !noms(b).includes(i.nom) && !congeAt(i, date))
      .map((i) => ({ nom: i.nom, poste: i.poste || '', charge: charge[i.nom] || 0 }))
      .sort((x, y) => x.charge - y.charge || x.nom.localeCompare(y.nom, 'fr'));
    return [{ cle: b.code + '|' + nom, ot: b.code, eq: b.eq, nom: b.nom, echeance: b.echeance, absent: nom, conge, candidats }];
  }));
}

// Remplace un intervenant dans un OT ; le temps déjà saisi par la personne absente est conservé
export function remplacerDansOT(bt, ancien, nouveau) {
  const assignes = [...new Set((bt.assignes || []).map((n) => (n === ancien ? nouveau.nom : n)))];
  if (!assignes.includes(nouveau.nom)) assignes.push(nouveau.nom);
  const fiche = { nom: nouveau.nom, fonction: nouveau.poste || '', taux: nouveau.taux || 0, temps: 0 };
  const intervenants = (bt.intervenants || []).flatMap((i) => {
    if (i.nom !== ancien) return [i];
    return Number(i.temps) || Number(i.logistique) ? [i, fiche] : [fiche];
  });
  return { ...bt, assignes, assigne: assignes.join(', '), intervenants };
}
