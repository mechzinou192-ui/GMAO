import { test } from 'node:test';
import assert from 'node:assert/strict';
import { controleCahier, peutCloturer, etatCahier } from '../src/cahiers-core.js';

const base = { code: 'CDC-ALG-2026-001', unit: 'ALG', nom: 'Rames', type: 'Matériel roulant', createurId: 'u1', createur: 'A. B.', dateRedaction: '2026-01-10',
  dateTransmissionAchats: '2026-01-20', destinataires: [{ id: 'u2', nom: 'C. D.' }, { nom: 'Externe X' }], fichiers: [{ id: 'f0', version: 0 }], reserves: [], etat: 'En cours' };
test('cahier des charges : cycle réserves → clôture', () => {
  assert.equal(controleCahier(null, base), null);
  assert.match(controleCahier(null, { ...base, dateTransmissionAchats: '2026-01-05' }), /précéder/);
  const r1 = { numero: 1, dateRemise: '2026-02-01' };
  assert.equal(controleCahier(null, { ...base, reserves: [r1] }), null);
  assert.equal(peutCloturer({ ...base, reserves: [r1] }), false);
  assert.match(controleCahier(null, { ...base, reserves: [r1], etat: 'Clôturé', dateSortieFinale: '2026-03-01' }), /réserve est encore en cours/);
  const traitee = { ...r1, dateFinTraitement: '2026-02-15' };
  assert.match(controleCahier(null, { ...base, reserves: [r1, { numero: 2, dateRemise: '2026-03-01' }] }), /avant d'ouvrir la suivante/);
  assert.equal(controleCahier(null, { ...base, reserves: [traitee, { numero: 2, dateRemise: '2026-03-01' }], fichiers: [{ id: 'f0', version: 0 }, { id: 'f1', version: 1 }] }), null);
  const clos = { ...base, reserves: [traitee], etat: 'Clôturé', dateSortieFinale: '2026-03-01' };
  assert.match(controleCahier(null, clos), /pièces à joindre/);
  const complet = [{ id: 'f0', version: 0 }, { id: 'f1', version: 1, nature: 'reserve' }, { id: 'f2', version: 1 }, { id: 'f3', version: 1, nature: 'final' }];
  assert.equal(controleCahier(null, { ...clos, fichiers: complet }), null);
  assert.match(controleCahier(null, { ...clos, fichiers: complet, dateSortieFinale: '2026-02-01' }), /précéder/);
  assert.match(controleCahier(null, { ...base, reserves: [{ ...r1, numero: 2 }] }), /dans l'ordre/);
  assert.match(controleCahier(null, { ...base, createurId: '' }), /créateur/);
  assert.match(controleCahier(null, { ...base, dateSortieFinale: '2026-03-01' }), /pas de date de sortie/);
});

test('cahier des charges : état calculé automatiquement', () => {
  const r1 = { numero: 1, dateRemise: '2026-02-01' };
  const ao = { ...base, procedure: 'Appel d\'offres' };
  assert.equal(etatCahier(base), 'Envoyé aux achats');
  assert.equal(etatCahier(ao), 'Envoyé à la cellule des marchés');
  assert.equal(etatCahier({ ...base, reserves: [r1] }), 'Retour des achats');
  assert.equal(etatCahier({ ...ao, reserves: [r1] }), 'Retour de la cellule des marchés');
  assert.equal(etatCahier({ ...ao, reserves: [{ ...r1, dateFinTraitement: '2026-02-10' }] }), 'Envoyé à la cellule des marchés');
  assert.equal(etatCahier({ ...ao, etat: 'Clôturé' }), 'Clôturé');
});

test('profils : les volets contrats (10) et cahiers (11) sont conservés sur un profil personnalisé ou de base', async () => {
  const p = await import('../src/profils-core.js');
  p.definirProfilsPersonnalises([{ nom: 'Agent CDC', volets: [1, 10, 11] }, { nom: 'Exploitation', volets: [11], surcharge: true }]);
  assert.deepEqual(p.catalogue()['Agent CDC'].volets, [1, 10, 11]);
  assert.deepEqual(p.catalogue().Exploitation.volets, [1, 11]);
  p.definirProfilsPersonnalises([]);
});

test('alertes des contrats : préavis 12 mois (roulant) ou 6 mois, puis expiration ; destinataires du volet 10 de l\'unité', async () => {
  const { alerteContrat } = await import('../src/contrats-core.js');
  const { estDestinataire } = await import('../src/notifications-core.js');
  const c = { type: 'Matériel roulant', dateDebut: '2025-06-01', dureeMois: 24 };   // fin 01/06/2027
  assert.equal(alerteContrat(c, '2026-05-31'), null);
  assert.equal(alerteContrat(c, '2026-06-01').niveau, 'preavis');
  assert.equal(alerteContrat(c, '2027-06-02').niveau, 'expire');
  assert.equal(alerteContrat({ ...c, type: 'Hors matériel roulant' }, '2026-06-01'), null);
  const evt = { voletUnite: 10, superAdmins: true };
  const u = (droits, plus) => ({ id: 'u', actif: true, droits, ...plus });
  assert.ok(estDestinataire(u({ Alger: { volets: [10] } }), evt, 'Alger', null));
  assert.ok(!estDestinataire(u({ Oran: { volets: [10] } }), evt, 'Alger', null));
  assert.ok(estDestinataire(u({}, { super_admin: true }), evt, 'Alger', null));
});
