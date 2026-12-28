import test from 'node:test';
import assert from 'node:assert/strict';
import { definirProfilsPersonnalises as regler, controleProfil, ajusterValidation, catalogue, peutValider } from '../src/profils-core.js';
import { estDestinataire } from '../src/notifications-core.js';

const u = (role) => ({ id: 'u1', nom: 'A', role });
const plan = { code: 'P1', lib: 'x', validationDG: { etat: 'À valider' } };
const valide = { ...plan, validationDG: { etat: 'Validé' } };

test('validation DG retirée à l\'expert : consultation, plus de validation', () => {
  regler([{ nom: 'Expert DG', valide: false }]);
  assert.equal(peutValider(u('Expert DG')), false);
  assert.ok(controleProfil(u('Expert DG'), 'planning', plan, valide));
  assert.ok(controleProfil(u('Expert DG'), 'planning', plan, { ...plan, lib: 'y' }));
  regler([]);
});
test('validation DG donnée à un autre profil : s\'ajoute à ses droits', () => {
  regler([{ nom: 'Directeur DG', valide: true }, { nom: 'Chargé système', valide: true }]);
  assert.equal(controleProfil(u('Directeur DG'), 'planning', plan, valide), null);
  assert.ok(controleProfil(u('Directeur DG'), 'planning', plan, { ...plan, lib: 'y' }));
  const c = u('Chargé système');
  assert.equal(controleProfil(c, 'planning', plan, { ...plan, lib: 'y' }), null);
  assert.equal(ajusterValidation(c, 'planning', valide, { ...valide, lib: 'y' }).validationDG.etat, 'À valider');
  assert.equal(ajusterValidation(c, 'planning', plan, valide).validationDG.etat, 'Validé');
  assert.ok(estDestinataire({ id: 'u2', actif: true, role: 'Chargé système', droits: { ALG: { systems: ['X'] } } }, { capaciteValide: true }, 'ALG', 'X', 'u1'));
  regler([]);
});
test('rôles des rapports d\'activité modifiables', () => {
  regler([{ nom: 'Expert DG', rapports: 'aucun' }, { nom: 'Directeur DG', rapports: 'responsable' }]);
  assert.equal(catalogue()['Expert DG'].rapports, undefined);
  assert.equal(catalogue()['Directeur DG'].rapports, 'responsable');
  regler([]);
  assert.equal(catalogue()['Expert DG'].rapports, 'expert');
});
