import { test } from 'node:test';
import assert from 'node:assert/strict';
import { controleContrat, dateFinContrat, dateNotification, ajouterMois } from '../src/contrats-core.js';

const ok = { nom: 'Contrat rames', type: 'Matériel roulant', dateDebut: '2026-01-31', dureeMois: 36, montant: 1500000, etat: 'Actif', fichiers: [{ id: 'f1' }], code: 'CTR-ALG-2026-001', unit: 'ALG' };
test('contrat : validation et pièce jointe obligatoire', () => {
  assert.equal(controleContrat(null, ok), null);
  assert.match(controleContrat(null, { ...ok, fichiers: [] }), /obligatoire/);
  assert.equal(controleContrat(null, { ...ok, fichiers: [], etat: 'Incomplet' }), null);
  assert.match(controleContrat(null, { ...ok, type: 'Autre' }), /type/);
  assert.match(controleContrat(null, { ...ok, dureeMois: 0 }), /durée/);
  assert.match(controleContrat(null, { ...ok, montant: -1 }), /montant/);
  assert.match(controleContrat(ok, { ...ok, unit: 'ORA' }), /ne se modifie pas/);
});
test('contrat : fin et date de notification (12 mois roulant, 6 mois hors roulant)', () => {
  assert.equal(ajouterMois('2026-01-31', 1), '2026-02-28');
  assert.equal(dateFinContrat(ok), '2029-01-31');
  assert.equal(dateNotification(ok), '2028-01-31');
  assert.equal(dateNotification({ ...ok, type: 'Hors matériel roulant' }), '2028-07-31');
});
