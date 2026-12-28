// La liste des systèmes / sous-systèmes est commune à toutes les unités : pour l'affichage, une unité ne voit que
// ceux où elle a au moins un équipement (aucune donnée n'est supprimée).
export function structureUnite(systemsList, treeStruct, equipements, unit) {
  const eqs = equipements.filter((e) => e.unit === unit);
  const systemes = systemsList.filter(([c]) => c === 'MESURE' || c === 'CTRL' || eqs.some((e) => e.system === c));
  const arbre = Object.fromEntries(systemes.map(([c]) => [c, (treeStruct[c] || []).filter((s) => eqs.some((e) => e.system === c && e.subCode === s.code))]));
  return { systemes, arbre };
}
