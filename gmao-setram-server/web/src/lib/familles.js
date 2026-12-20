// Familles de causes proposées dans le compte-rendu : liste de départ, puis complétée par le super administrateur.
export const FAMILLES_DEFAUT = ['Électrique', 'Mécanique', 'Électronique / automatisme', 'Usure normale', 'Erreur humaine', 'Environnement (humidité, poussière, chaleur)', 'Cause externe', 'Autre'];

export const listeFamilles = (enregistrements) =>
  (enregistrements || []).find((x) => x.code === 'FAM')?.liste || FAMILLES_DEFAUT;
