// Droits d'écriture sur les contrôles réglementaires et étalonnages : logique PURE, partagée avec la démonstration.
//   - ajout d'un certificat : le responsable maintenance et le technicien HABILITÉ (profil auquel le super administrateur a
//     donné le module « Gestion et suivi des matériaux », volet 8) ; les profils de consultation (Direction) ne modifient rien ;
//   - consultation : tout profil qui voit le module Matériaux ou les Indicateurs (rights-core.js : volets 8 et 6).
import { canRead, canWrite } from './rights-core.js';
import { controleProfil } from './profils-core.js';
import { estCollectionControle } from './controles-core.js';

// -> message de refus, ou null si l'utilisateur peut ajouter un certificat / modifier la fiche de cet équipement
export function refusEcritureControle(user, collection, data = {}) {
  if (!estCollectionControle(collection)) return 'Collection inconnue.';
  if (!canWrite(user, collection, '', null)) return "Vous n'avez pas le droit d'enregistrer un certificat (module « Gestion et suivi des matériaux » requis).";
  return controleProfil(user, collection, data, data);     // profil : consultation seule, validation seule, actions réglées par le super administrateur
}
export const peutConsulterControles = (user, collection) => estCollectionControle(collection) && canRead(user, collection, '', null);
