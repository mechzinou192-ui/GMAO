// Unités de stock des articles du magasin : liste de base, que le super administrateur complète ou réduit.
export const UNITES_STOCK_BASE = ['Pcs', 'Rouleau', 'Boite', 'Sac', 'Jeu', 'Kit', 'Ensemble', 'ML'];
export const UNITES_STOCK_CODE = 'UNITES_STOCK';   // enregistrement dans les paramètres (écrit par le super administrateur seul)

// sans doublon (majuscules ignorées) ; `rec.complete` : la liste enregistrée remplace la liste de base (unités retirées comprises)
export function listeUnitesStock(rec) {
  const vues = new Set();
  return (rec?.complete ? rec.unites : [...UNITES_STOCK_BASE, ...(rec?.unites || [])]).map((u) => String(u || '').trim())
    .filter((u) => u && !vues.has(u.toLowerCase()) && vues.add(u.toLowerCase()));
}
