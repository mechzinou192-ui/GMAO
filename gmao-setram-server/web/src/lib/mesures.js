// Annexe « relevé de mesures » d'un OT préventif : indépendante de la liste des tâches.
export const UNITES = ['V', 'kV', 'A', 'mA', 'Ω', 'MΩ', 'Hz', '°C', 'mm', 'cm', 'm', 'bar', 'N·m', 'kW', 'dB', 'lux'];

const nombre = (v) => { const t = String(v ?? '').trim().replace(',', '.'); return t === '' || Number.isNaN(Number(t)) ? null : Number(t); };

// « Conforme » / « Non conforme » quand une valeur et au moins une limite sont saisies, sinon vide
export function conformite(m) {
  const v = nombre(m?.valeur), min = nombre(m?.min), max = nombre(m?.max);
  if (v === null || (min === null && max === null)) return '';
  return (min !== null && v < min) || (max !== null && v > max) ? 'Non conforme' : 'Conforme';
}

export const mesuresRemplies = (liste) => (liste || []).filter((m) => [m.point, m.valeur, m.unite, m.min, m.max, m.appareil].some((x) => String(x ?? '').trim()));
