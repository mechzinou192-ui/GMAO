import { describe, it, expect } from 'vitest';
import { preparerUtilisateurs } from '../importUtilisateurs.js';
import { catalogue } from '../../../server/src/profils-core.js';

describe('import des utilisateurs sur une base vide', () => {
  const ligne = (systemes) => ({ feuilles: { utilisateurs: { vide: false, manquantes: [], lignes: [{ ligne: 2, brut: { nom: 'Karim Belaid', id: 'karim.belaid', profil: 'Chargé système', unite: 'Alger', systemes } }] } } });
  const ctx = { units: ['Alger'], systemsList: [], profils: catalogue(), existants: [] };
  it('garde les codes de systèmes pas encore créés', () => {
    const r = preparerUtilisateurs(ligne('cfo; LAC'), ctx);
    expect(r.erreurs).toEqual([]);
    expect(r.comptes[0].droits.Alger.systems).toEqual(['CFO', 'LAC']);
  });
  it('refuse toujours un code inconnu quand des systèmes existent', () => {
    expect(preparerUtilisateurs(ligne('XXX'), { ...ctx, systemsList: [['CFO', 'x']] }).erreurs).toHaveLength(1);
  });
});
