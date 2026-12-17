import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tracerCompteRendu } from '../src/validation-cr.js';
import { controleProfil } from '../src/profils-core.js';

const tech = { id: 't', nom: 'Technicien A' };
const chef = { id: 'c', nom: 'Chargé B' };

test('rédaction puis validation signées par le compte connecté', () => {
  const faux = { par: 'Intrus', le: '2000-01-01 00:00' };
  const a = tracerCompteRendu(tech, { etat: 'En cours' }, { etat: 'À clôturer', saisieTerminee: faux, validationCR: faux });
  assert.equal(a.saisieTerminee.par, 'Technicien A');
  assert.equal(a.validationCR, undefined);
  const b = tracerCompteRendu(chef, a, { ...a, etat: 'Clôturé', validationCR: faux });
  assert.equal(b.saisieTerminee.par, 'Technicien A');
  assert.equal(b.validationCR.par, 'Chargé B');
  assert.deepEqual(tracerCompteRendu(tech, b, { ...b, validationCR: faux }).validationCR, b.validationCR);
  assert.equal(tracerCompteRendu(chef, b, { ...b, etat: 'En cours' }).validationCR, undefined);
});

test('familles de causes : super administrateur seul', () => {
  assert.ok(controleProfil({ role: 'Technicien' }, 'familles_causes', null, { code: 'FAM' }));
  assert.equal(controleProfil({ super_admin: true }, 'familles_causes', null, { code: 'FAM' }), null);
});
