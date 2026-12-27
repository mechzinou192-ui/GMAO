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

test('consultation seulement : la validation donnée permet de valider, et rien d\'autre', () => {
  const dir = user('Directeur UO');
  definirProfilsPersonnalises([]);
  assert.equal(peutValiderOT(dir), false);
  definirProfilsPersonnalises(['Directeur UO', 'Technicien', 'Exploitation', 'Expert DG'].map((nom) => ({ nom, valideOT: true })).filter((d) => catalogue()[d.nom]));
  assert.equal(catalogue()['Directeur UO'].valideOT, true);
  assert.equal(peutValiderOT(dir), true);
  assert.equal(controleProfil(dir, 'bts', avant, apres), null);
  const plan = { justifs: { '2026-12-01': justif } };
  assert.equal(controleProfil(dir, 'planning', plan, { justifs: { '2026-12-01': apres.justif } }), null);
  const clos = { etat: 'Clôturé' };
  assert.equal(controleProfil(dir, 'bts', clos, { etat: 'Clôturé', validationDG: { etat: 'Validé' } }), null);
  assert.equal(controleProfil(dir, 'bts', clos, { etat: 'À clôturer', validationDG: { etat: 'À reprendre', motif: 'x' } }), null);
  assert.match(controleProfil(dir, 'bts', avant, { ...apres, etat: 'Clôturé' }), /consultation/);
  assert.match(controleProfil(dir, 'bts', clos, { etat: 'Clôturé', com: 'modifié', validationDG: { etat: 'Validé' } }), /consultation/);
  assert.match(controleProfil(dir, 'bts', avant, { ...avant, justif: { ...justif, com: 'autre' } }), /réservé|chargé|validée/);
  definirProfilsPersonnalises([]);
});
