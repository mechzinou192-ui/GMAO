// Unités de stock des articles du magasin : liste de base, complétée par le super administrateur.
export const UNITES_STOCK_BASE = ['Pcs', 'Rouleau', 'Boite', 'Sac', 'Jeu', 'Kit', 'Ensemble', 'ML'];
export const UNITES_STOCK_CODE = 'UNITES_STOCK';   // enregistrement dans les paramètres (écrit par le super administrateur seul)

// liste complète, sans doublon (majuscules ignorées)
export function listeUnitesStock(ajoutees = []) {
  const vues = new Set();
  return [...UNITES_STOCK_BASE, ...ajoutees].map((u) => String(u || '').trim())
    .filter((u) => u && !vues.has(u.toLowerCase()) && vues.add(u.toLowerCase()));
}
