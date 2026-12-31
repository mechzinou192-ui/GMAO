import test from 'node:test';
import assert from 'node:assert/strict';
import { controleProfil, ajusterValidation } from '../src/profils-core.js';

const charge = { id: 'c', role: 'Chargé système' };
const expert = { id: 'e', role: 'Expert DG' };
const plan = { code: 'PM1', pas: 15000, taches: ['a'], validationDG: { etat: 'Validé' } };
const demande = { ...plan, demandeSuppression: { par: 'x', parId: 'c' } };
const cpt = { code: 'R1-KM', releves: [{ date: '2026-01-01', valeur: 10 }], validationDG: { etat: 'Validé' } };

test('suppression : refusée à l’unité, exécutée par l’expert sur demande seulement', () => {
  assert.match(controleProfil(charge, 'planning', plan, null), /soumise à validation/);
  assert.match(controleProfil(charge, 'planning', demande, null), /soumise à validation/);
  assert.ok(controleProfil(expert, 'planning', plan, null));
  assert.equal(controleProfil(expert, 'planning', demande, null), null);
  assert.equal(controleProfil(expert, 'compteurs_eq', { ...cpt, demandeSuppression: {} }, null), null);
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

test('compteur : création et remplacement à valider, relevé courant non', () => {
  assert.equal(ajusterValidation(charge, 'compteurs_eq', null, { code: 'N', releves: [] }).validationDG.etat, 'À valider');
  const releve = { ...cpt, releves: [...cpt.releves, { date: '2026-02-01', valeur: 20 }] };
  assert.equal(ajusterValidation(charge, 'compteurs_eq', cpt, releve).validationDG.etat, 'Validé');
  const reset = { ...cpt, releves: [...cpt.releves, { date: '2026-02-01', valeur: 0, reset: true }] };
  assert.equal(ajusterValidation(charge, 'compteurs_eq', cpt, reset).validationDG.etat, 'À valider');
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
