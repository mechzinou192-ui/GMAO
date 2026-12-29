// Chaque unité a sa structure : un système / sous-système y figure s'il a un équipement dans l'unité,
// ou s'il a été créé pour elle. Les codes et noms sont partagés (même code = même système dans plusieurs unités).
export const STRUCTURE_CODE = 'STRUCTURE_UNITES';   // unités des systèmes créés à la main (paramètres, super administrateur)
const FIXES = ['MESURE', 'CTRL'];

export function structureUnite(systemsList, treeStruct, equipements, unit, tags = {}) {
  const eqs = equipements.filter((e) => e.unit === unit);
  const systemes = systemsList.filter(([c]) => FIXES.includes(c) || (tags[c] || []).includes(unit) || eqs.some((e) => e.system === c));
  const arbre = Object.fromEntries(systemes.map(([c]) => [c, (treeStruct[c] || []).filter((s) => (s.unites || []).includes(unit) || eqs.some((e) => e.system === c && e.subCode === s.code))]));
  return { systemes, arbre };
}

// autres unités qui utilisent le système (ou le sous-système `sub`) : tant qu'il y en a, on ne le retire que de l'unité affichée
export function autresUnites(equipements, unit, system, sub, unites = []) {
  const u = new Set(unites);
  equipements.forEach((e) => { if (e.system === system && (sub === undefined || e.subCode === sub)) u.add(e.unit); });
  u.delete(unit);
  return [...u];
}
