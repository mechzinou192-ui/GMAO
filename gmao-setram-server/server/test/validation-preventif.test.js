import test from 'node:test';
import assert from 'node:assert/strict';
import { controleProfil, ajusterValidation, definirProfilsPersonnalises } from '../src/profils-core.js';

const charge = { id: 'c', role: 'Chargé système' };
const expert = { id: 'e', role: 'Expert DG' };
const plan = { code: 'PM1', pas: 15000, taches: ['a'], validationDG: { etat: 'Validé' } };
const demande = { ...plan, demandeSuppression: { par: 'x', parId: 'c' } };

test('suppression : refusée à l’unité, exécutée par l’expert sur demande seulement', () => {
  assert.match(controleProfil(charge, 'planning', plan, null), /soumise à validation/);
  assert.match(controleProfil(charge, 'planning', demande, null), /soumise à validation/);
  assert.ok(controleProfil(expert, 'planning', plan, null));
  assert.equal(controleProfil(expert, 'planning', demande, null), null);
});

test('refus d’une demande : elle est retirée, le motif reste', () => {
  const r = ajusterValidation(expert, 'planning', demande, { ...demande, validationDG: { etat: 'À reprendre', motif: 'non' } });
  assert.equal(r.demandeSuppression, undefined);
  assert.equal(r.validationDG.motif, 'non');
});

test('plan : désactivation, tâche supprimée, pas modifié → À valider', () => {
  for (const n of [{ suspendu: { motif: 'm' } }, { taches: [] }, { pas: 20000 }]) {
    assert.equal(ajusterValidation(charge, 'planning', plan, { ...plan, ...n }).validationDG.etat, 'À valider');
  }
});

test('ajout de plan : marqué comme tel tant qu’il n’est pas validé ; compteurs sans validation', () => {
  const cree = ajusterValidation(charge, 'planning', null, { code: 'N' });
  assert.equal(cree.validationDG.ajout, true);
  assert.equal(ajusterValidation(charge, 'planning', cree, { ...cree, pas: 2 }).validationDG.ajout, true);
  assert.equal(ajusterValidation(charge, 'planning', plan, { ...plan, pas: 2 }).validationDG.ajout, undefined);
  assert.equal(ajusterValidation(charge, 'compteurs_eq', null, { code: 'C' }).validationDG, undefined);
});

test('systèmes ED et MR : ni validation ni demande de suppression', () => {
  for (const sys of ['ED', 'MR']) {
    assert.equal(ajusterValidation(charge, 'planning', null, { ...plan, sys }).validationDG, undefined);
    assert.equal(controleProfil(charge, 'planning', { ...plan, sys }, null)?.includes('validation') || false, false);
  }
});

test('super administrateur : sa désactivation est à valider, sa décision est conservée', () => {
  const sa = { id: 's', super_admin: true };
  assert.equal(ajusterValidation(sa, 'planning', plan, { ...plan, suspendu: { motif: 'm' } }).validationDG.etat, 'À valider');
  const attente = { ...plan, validationDG: { etat: 'À valider' } };
  assert.equal(ajusterValidation(sa, 'planning', attente, { ...attente, validationDG: { etat: 'Validé' } }).validationDG.etat, 'Validé');
});

test('droits réglables : la validation des plans se retire à un profil et se donne à un autre', () => {
  definirProfilsPersonnalises([{ nom: 'Expert DG', validePlans: false }, { nom: 'Responsable système', validePlans: true }]);
  const resp = { id: 'r', role: 'Responsable système' };
  const attente = { ...plan, validationDG: { etat: 'À valider' } };
  const ok = { ...attente, validationDG: { etat: 'Validé' } };
  try {
    assert.match(controleProfil(expert, 'planning', attente, ok), /pas le droit de valider/);
    assert.equal(controleProfil(resp, 'planning', attente, ok), null);
    assert.equal(ajusterValidation(resp, 'planning', attente, ok).validationDG.etat, 'Validé');
    assert.equal(ajusterValidation(resp, 'planning', ok, { ...ok, pas: 1 }).validationDG.etat, 'À valider');
  } finally { definirProfilsPersonnalises([]); }
});
