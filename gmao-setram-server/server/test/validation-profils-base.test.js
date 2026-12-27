import test from 'node:test';
import assert from 'node:assert/strict';
import { definirProfilsPersonnalises, catalogue, peutValiderOT, controleProfil } from '../src/profils-core.js';

const justif = { categorie: 'autre', cause: 'Manque d\'effectif', com: 'x', par: 'a', le: '2026-12-01T00:00:00Z' };
const avant = { etat: 'En cours', justif };
const apres = { etat: 'En cours', justif: { ...justif, validation: { statut: 'acceptée', par: 'b' } } };
const user = (role) => ({ id: 'u', role });

test('profil de base : la validation se retire et se donne', () => {
  definirProfilsPersonnalises([]);
  assert.equal(peutValiderOT(user('Responsable système')), true);
  assert.equal(peutValiderOT(user('Chargé système')), false);
  definirProfilsPersonnalises([{ nom: 'Responsable système', valideOT: false }, { nom: 'Chargé système', valideOT: true }]);
  assert.equal(peutValiderOT(user('Responsable système')), false);
  assert.match(controleProfil(user('Responsable système'), 'bts', avant, apres), /réservée aux responsables/);
  assert.equal(peutValiderOT(user('Chargé système')), true);
  assert.equal(controleProfil(user('Chargé système'), 'bts', avant, apres), null);
  definirProfilsPersonnalises([]);
});

test('consultation seulement : impossible de donner la validation', () => {
  definirProfilsPersonnalises([{ nom: 'Directeur UO', valideOT: true }]);
  assert.equal(peutValiderOT(user('Directeur UO')), false);
  assert.equal(catalogue()['Directeur UO'].valideOT, undefined);
  definirProfilsPersonnalises([]);
});
