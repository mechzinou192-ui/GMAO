// Annexe « relevé de mesures » d'un OT préventif : indépendante de la liste des tâches.
// Trois types de mesure : intervalle (min à max), valeur fixe (± tolérance facultative), relevé simple (aucun critère).
export const UNITES = ['V', 'kV', 'A', 'mA', 'Ω', 'MΩ', 'Hz', '°C', 'mm', 'cm', 'm', 'bar', 'N·m', 'kW', 'dB', 'lux'];
export const CRITERES = [['intervalle', 'Intervalle (min à max)'], ['fixe', 'Valeur fixe'], ['releve', 'Relevé simple (sans critère)']];

const nombre = (v) => { const t = String(v ?? '').trim().replace(',', '.'); return t === '' || Number.isNaN(Number(t)) ? null : Number(t); };
const plein = (v) => String(v ?? '').trim() !== '';

// Les anciennes lignes sans type : intervalle si une limite est saisie, sinon relevé simple
export const critereDe = (m) => m?.critere || (plein(m?.min) || plein(m?.max) ? 'intervalle' : 'releve');

// « Conforme » / « Non conforme », ou vide pour un relevé simple ou tant que la valeur manque
export function conformite(m) {
  const v = nombre(m?.valeur), type = critereDe(m);
  if (v === null || type === 'releve') return '';
  if (type === 'fixe') {
    const cible = nombre(m?.attendue), tol = nombre(m?.tolerance) ?? 0;
    if (cible === null) return '';
    return Math.abs(v - cible) <= Math.abs(tol) + 1e-9 ? 'Conforme' : 'Non conforme';
  }
  const min = nombre(m?.min), max = nombre(m?.max);
  if (min === null && max === null) return '';
  return (min !== null && v < min) || (max !== null && v > max) ? 'Non conforme' : 'Conforme';
}

// Texte du critère, pour l'écran, l'impression et l'export
export function critereTexte(m) {
  const u = plein(m?.unite) ? ' ' + String(m.unite).trim() : '', type = critereDe(m);
  if (type === 'releve') return plein(m?.valeur) || plein(m?.point) ? 'Relevé seul' : '';
  if (type === 'fixe') return plein(m?.attendue) ? `${String(m.attendue).trim()}${u}${plein(m?.tolerance) ? ' ± ' + String(m.tolerance).trim() : ''}` : '';
  const a = plein(m?.min), b = plein(m?.max);
  return a && b ? `${m.min} à ${m.max}${u}` : a ? `≥ ${m.min}${u}` : b ? `≤ ${m.max}${u}` : '';
}

export const mesuresRemplies = (liste) => (liste || []).filter((m) => [m.point, m.valeur, m.unite, m.min, m.max, m.attendue, m.appareil].some(plein));
