import { describe, it, expect } from 'vitest';
import { listeUnitesStock, UNITES_STOCK_BASE } from '../lib/unitesStock.js';

describe('unités de stock', () => {
  it('complète la liste de base sans doublon', () => {
    expect(listeUnitesStock(['Litre', 'pcs', ' '])).toEqual([...UNITES_STOCK_BASE, 'Litre']);
  });
});
