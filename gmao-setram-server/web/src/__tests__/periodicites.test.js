import { describe, it, expect } from 'vitest';
import { PERIODES_LISTE, occurrence, parseD, fmtD } from '../lib/dates.js';
import { PERIODES, datesFuturesPlan } from '../lib/preventif.js';
import { periodeFmp } from '../lib/fmp.js';
import { optiPeriodeVoisine, optiOccParAn } from '../lib/optimisation.js';

const occ = (per, k, base = '2026-01-31') => fmtD(occurrence(parseD(base), per, k));

describe('nouvelles périodicités du préventif', () => {
  it('la liste proposée contient les 17 périodicités, de la plus courte à la plus longue', () => {
    expect(PERIODES).toEqual(['Quotidien', 'Hebdomadaire', 'Bimensuel', 'Mensuel', 'Bimestriel', 'Trimestriel', 'Quadrimestriel', 'Semestriel', 'Octomestriel', 'Annuel', 'Bisannuel', 'Trisannuel', 'Quadriennal', 'Quinquennal', 'Sexennal', 'Décennal', 'Duodécennal']);
    expect(PERIODES_LISTE).toBe(PERIODES);
  });
  it('calcule les échéances', () => {
    expect(occ('Quotidien', 1, '2026-12-31')).toBe('2027-01-01');
    expect(occ('Bimensuel', 1, '2026-12-20')).toBe('2027-01-04');      // +15 jours
    expect(occ('Bimestriel', 1)).toBe('2026-03-31');
    expect(occ('Quadrimestriel', 1)).toBe('2026-05-31');
    expect(occ('Octomestriel', 1)).toBe('2026-09-30');                  // 31 janv. + 8 mois -> fin de mois
    expect(occ('Bisannuel', 1)).toBe('2028-01-31');
    expect(occ('Trisannuel', 1)).toBe('2029-01-31');
    expect(occ('Quadriennal', 1)).toBe('2030-01-31');
    expect(occ('Quinquennal', 1)).toBe('2031-01-31');
    expect(occ('Sexennal', 1)).toBe('2032-01-31');
    expect(occ('Décennal', 1)).toBe('2036-01-31');
    expect(occ('Duodécennal', 1)).toBe('2038-01-31');
    expect(occ('Bisannuel', 1, '2028-02-29')).toBe('2030-02-28');       // 29 févr. -> 28 févr.
  });
  it('anciennes périodicités inchangées', () => {
    expect(occ('Hebdomadaire', 2)).toBe('2026-02-14');
    expect(occ('Mensuel', 1)).toBe('2026-02-28');
    expect(occ('Annuel', 1)).toBe('2027-01-31');
  });
  it('un plan quotidien est prévu sur 12 mois', () => {
    expect(datesFuturesPlan({ date: '2026-01-01', periode: 'Quotidien' }).length).toBe(366);
  });
  it('reconnaît les libellés FMP / Excel (masculin ou féminin)', () => {
    expect(periodeFmp('Quotidienne')).toBe('Quotidien');
    expect(periodeFmp('Bimensuelle')).toBe('Bimensuel');
    expect(periodeFmp('Mensuelle')).toBe('Mensuel');
    expect(periodeFmp('Bimestrielle')).toBe('Bimestriel');
    expect(periodeFmp('Quadrimestrielle')).toBe('Quadrimestriel');
    expect(periodeFmp('Octomestrielle')).toBe('Octomestriel');
    expect(periodeFmp('Bisannuelle')).toBe('Bisannuel');
    expect(periodeFmp('Trisannuelle')).toBe('Trisannuel');
    expect(periodeFmp('Quadriennale')).toBe('Quadriennal');
    expect(periodeFmp('Quinquennale')).toBe('Quinquennal');
    expect(periodeFmp('Sexennale')).toBe('Sexennal');
    expect(periodeFmp('Décennale')).toBe('Décennal');
    expect(periodeFmp('Duodécennale')).toBe('Duodécennal');
    expect(periodeFmp('Annuelle')).toBe('Annuel');
  });
  it('optimisation : occurrences par an et cran voisin des périodicités hors échelle', () => {
    expect(optiOccParAn({ periode: 'Quotidien' })).toBe(365);
    expect(optiOccParAn({ periode: 'Bimestriel' })).toBe(6);
    expect(optiOccParAn({ periode: 'Mensuel' })).toBe(12);
    expect(optiPeriodeVoisine({ periode: 'Bimestriel' }, 1).lib).toBe('Trimestriel');
    expect(optiPeriodeVoisine({ periode: 'Bimestriel' }, -1).lib).toBe('Mensuel');
    expect(optiPeriodeVoisine({ periode: 'Quotidien' }, -1)).toBeNull();
    expect(optiPeriodeVoisine({ periode: 'Bisannuel' }, 1)).toBeNull();
    expect(optiPeriodeVoisine({ periode: 'Hebdomadaire' }, 1).lib).toBe('Mensuel');
  });
});
