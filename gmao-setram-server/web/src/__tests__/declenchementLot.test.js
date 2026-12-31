import { describe, it, expect } from 'vitest';
import { datesADeclencher, echeanceApresCloture } from '../lib/preventif.js';

const plan = { code: 'PP1', unit: 'Alger', eq: 'E1', periode: 'Mensuel', date: '2027-01-15' };
const ot = (mois, etat = 'En cours') => ({ code: 'OT' + mois, plan: 'PP1', echeance: `2027-${mois}-15`, etat });

describe('déclenchement d’une plage', () => {
  it('une année mensuelle donne 12 OT, puis les 11 manquants si janvier existe', () => {
    expect(datesADeclencher(plan, [plan], [], '2027-01-01', '2027-12-31')).toHaveLength(12);
    expect(datesADeclencher(plan, [plan], [ot('01')], '2027-01-01', '2027-12-31')).toHaveLength(11);
  });
  it('à la clôture, le plan suit la plus ancienne visite ouverte', () => {
    const bts = [ot('01'), ot('02'), ot('03')];
    expect(echeanceApresCloture(plan, bts, 'OT01')).toEqual({ date: '2027-02-15' });
    expect(echeanceApresCloture(plan, bts, 'OT03')).toEqual({ date: '2027-01-15' });
    expect(echeanceApresCloture(plan, [ot('01')], 'OT01')).toBeNull();
  });
});
