import { describe, it, expect } from 'vitest';
import { filtrerUtilisateurs, profilsPresents, unitesPresentes } from '../lib/filtreUtilisateurs.js';

const U = [
  { id: 'admin', nom: 'Administrateur', role: 'Super Admin', superAdmin: true, actif: true, droits: {} },
  { id: 'a.benali', nom: 'Amine Benali', role: 'Technicien', actif: true, email: 'amine@setram.dz', droits: { Alger: { systems: ['CFO'], volets: [1] } } },
  { id: 'k.said', nom: 'Karim Saïd', role: 'Technicien', actif: false, droits: { Oran: { systems: ['*'], volets: [1] } } },
  { id: 'y.hamidi', nom: 'Yasmine Hamidi', role: 'Responsable système', actif: true, droits: { Alger: { systems: ['CFO'], volets: [1] }, Oran: { systems: ['CFO'], volets: [1] } } },
];
const ids = (f) => filtrerUtilisateurs(U, f).map((u) => u.id);

describe('Recherche et filtres des utilisateurs', () => {
  it('sans critère : tout le monde', () => expect(ids({})).toHaveLength(4));
  it('recherche sans accents ni majuscules, sur nom, identifiant et e-mail', () => {
    expect(ids({ q: 'said' })).toEqual(['k.said']);
    expect(ids({ q: 'SAÏD' })).toEqual(['k.said']);
    expect(ids({ q: 'benali' })).toEqual(['a.benali']);
    expect(ids({ q: 'setram.dz' })).toEqual(['a.benali']);
  });
  it('plusieurs mots : tous doivent être trouvés, dans n’importe quel ordre', () => {
    expect(ids({ q: 'benali amine' })).toEqual(['a.benali']);
    expect(ids({ q: 'amine hamidi' })).toEqual([]);
  });
  it('filtres profil, unité (le super admin a toutes les unités) et état', () => {
    expect(ids({ profil: 'Technicien' })).toEqual(['a.benali', 'k.said']);
    expect(ids({ unite: 'Oran' })).toEqual(['admin', 'k.said', 'y.hamidi']);
    expect(ids({ etat: 'desactives' })).toEqual(['k.said']);
    expect(ids({ etat: 'actifs', profil: 'Technicien' })).toEqual(['a.benali']);
  });
  it('listes des profils et unités présents', () => {
    expect(profilsPresents(U)).toEqual(['Responsable système', 'Super admin', 'Technicien']);
    expect(unitesPresentes(U)).toEqual(['Alger', 'Oran']);
  });
});
