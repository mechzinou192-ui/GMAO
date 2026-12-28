import { describe, it, expect } from 'vitest';
import { structureUnite } from '../lib/structureUnite.js';

describe('structure par unité', () => {
  const sys = [['CFA', 'a'], ['CFO', 'b']];
  const tree = { CFA: [{ code: 'SLT' }, { code: 'RAD' }], CFO: [{ code: 'HTA' }] };
  const eqs = [{ unit: 'Alger', system: 'CFA', subCode: 'SLT' }];
  it('ne montre que ce que l\'unité utilise', () => {
    const r = structureUnite(sys, tree, eqs, 'Alger');
    expect(r.systemes.map(([c]) => c)).toEqual(['CFA']);
    expect(r.arbre.CFA.map((s) => s.code)).toEqual(['SLT']);
  });
  it('reste vide sans équipement', () => {
    expect(structureUnite(sys, tree, eqs, 'Oran').systemes).toEqual([]);
  });
});
