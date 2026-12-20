// Recherche et filtres de la liste des utilisateurs (Administration) — sans accents ni majuscules, tous les mots doivent être trouvés.
import { nomProfil } from '../../../server/src/profils-core.js';

export const sansAccent = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const libelleProfil = (u) => (u.superAdmin ? 'Super admin' : nomProfil(u.role));
export const unitesDe = (u) => Object.keys(u.droits || {});

export function filtrerUtilisateurs(users, { q = '', profil = '', unite = '', etat = '' } = {}) {
  const mots = sansAccent(q).split(/\s+/).filter(Boolean);
  return (users || []).filter((u) => {
    if (profil && libelleProfil(u) !== profil) return false;
    if (unite && !(u.superAdmin || unitesDe(u).includes(unite))) return false;
    if (etat === 'actifs' && u.actif === false) return false;
    if (etat === 'desactives' && u.actif !== false) return false;
    if (!mots.length) return true;
    const texte = sansAccent([u.nom, u.id, u.email, libelleProfil(u), ...unitesDe(u)].join(' '));
    return mots.every((m) => texte.includes(m));
  });
}
export const profilsPresents = (users) => [...new Set((users || []).map(libelleProfil))].sort((a, b) => a.localeCompare(b, 'fr'));
export const unitesPresentes = (users) => [...new Set((users || []).flatMap(unitesDe))].sort((a, b) => a.localeCompare(b, 'fr'));
