// Traçabilité du compte-rendu d'un OT : qui a rédigé, qui a validé (clôture), et quand.
// Fixé par le serveur à partir du compte connecté : l'application ne peut ni l'inventer ni le modifier.
export function tracerCompteRendu(user, avant, data, maintenant = new Date()) {
  const d = { ...data };
  const signature = () => ({ par: user.nom || user.id, le: maintenant.toISOString().slice(0, 16).replace('T', ' ') });

  // rédaction : au passage « À clôturer », ou à la clôture directe
  if (avant?.saisieTerminee) d.saisieTerminee = avant.saisieTerminee;
  else delete d.saisieTerminee;
  if (d.etat === 'À clôturer' && avant?.etat !== 'À clôturer') d.saisieTerminee = signature();
  if (d.etat === 'Clôturé' && avant?.etat !== 'Clôturé' && !d.saisieTerminee) d.saisieTerminee = signature();

  // validation : à la clôture ; effacée si l'OT est rouvert
  delete d.validationCR;
  if (d.etat === 'Clôturé') {
    if (avant?.etat !== 'Clôturé') d.validationCR = signature();
    else if (avant.validationCR) d.validationCR = avant.validationCR;
  }
  return d;
}
