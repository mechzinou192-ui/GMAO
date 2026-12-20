// Contrôles réglementaires et étalonnages — côté interface. Les RÈGLES (états, délais, taux, périodicité) viennent du
// même fichier que le serveur et la démonstration : l'écran ne peut pas diverger du comportement réel.
export * from '../../../server/src/controles-core.js';
import { ETAT_CONFORME, ETAT_A_CONTROLER, ETAT_EXPIRE, ETAT_NON_CONFORME, normaliserControle } from '../../../server/src/controles-core.js';

// Pastille d'état (libellé + couleurs)
const COULEURS_ETAT = {
  [ETAT_CONFORME]: 'bg-emerald-600 text-emerald-50',
  [ETAT_A_CONTROLER]: 'bg-amber-600 text-amber-50',
  [ETAT_EXPIRE]: 'bg-rose-600 text-rose-50',
  [ETAT_NON_CONFORME]: 'bg-rose-800 text-rose-50',
};
export const infoEtat = (statut) => ({ c: statut || 'À renseigner', cl: COULEURS_ETAT[statut] || 'bg-slate-600 text-slate-100' });

// Pastille de suivi des délais d'une périodicité
export const COULEURS_SUIVI = {
  dans_les_delais: 'bg-emerald-700 text-emerald-50', sans_echeance: 'bg-emerald-700 text-emerald-50',
  en_retard: 'bg-amber-600 text-amber-50', non_realise: 'bg-rose-600 text-rose-50', a_venir: 'bg-slate-600 text-slate-100',
};

// Fiche d'un équipement telle que l'affiche l'écran : anciens libellés migrés, date du prochain contrôle toujours présente si connue
export const ficheControle = (collection, d) => normaliserControle(collection, d);

// Date « AAAA-MM-JJ » -> « JJ/MM/AAAA »
export const dateFr = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? s.slice(8) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : (s || '—'));
export const tailleFr = (o) => (o >= 1048576 ? (o / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(o / 1024)) + ' Ko');

// Identifiant de certificat (UUID v4) : fonctionne aussi hors contexte sécurisé (http interne), où crypto.randomUUID est absent
export function nouvelUuid() {
  const c = globalThis.crypto;
  if (c && c.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c && c.getRandomValues) c.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
