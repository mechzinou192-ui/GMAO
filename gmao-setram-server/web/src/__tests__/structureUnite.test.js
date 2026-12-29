import { describe, it, expect } from 'vitest';
import { structureUnite, autresUnites } from '../lib/structureUnite.js';

const sys = [['CFA', 'a'], ['CFO', 'b']];
const tree = { CFA: [{ code: 'SLT' }, { code: 'RAD', unites: ['Oran'] }], CFO: [{ code: 'HTA' }] };
const eqs = [{ unit: 'Alger', system: 'CFA', subCode: 'SLT' }];
const codes = (r) => r.systemes.map(([c]) => c);

describe('structure par unité', () => {
  it('ne montre que ce que l\'unité utilise', () => {
    const r = structureUnite(sys, tree, eqs, 'Alger');
    expect(codes(r)).toEqual(['CFA']);
    expect(r.arbre.CFA.map((s) => s.code)).toEqual(['SLT']);
  });
  it('reste vide sans équipement ni création', () => {
    expect(codes(structureUnite(sys, tree, eqs, 'Oran'))).toEqual([]);
  });
  it('un système créé pour une unité n\'apparaît que là', () => {
    const tags = { CFA: ['Oran'], CFO: ['Alger'] };
    expect(structureUnite(sys, tree, [], 'Oran', tags).arbre.CFA.map((s) => s.code)).toEqual(['RAD']);
    expect(codes(structureUnite(sys, tree, [], 'Oran', tags))).toEqual(['CFA']);
    expect(codes(structureUnite(sys, tree, [], 'Sétif', tags))).toEqual([]);
  });
  it('indique les autres unités concernées', () => {
    expect(autresUnites(eqs, 'Oran', 'CFA', undefined, ['Oran'])).toEqual(['Alger']);
    expect(autresUnites(eqs, 'Alger', 'CFA', 'SLT', ['Alger'])).toEqual([]);
  });
});
