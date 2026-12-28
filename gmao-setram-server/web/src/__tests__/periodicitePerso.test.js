import { describe, it, expect } from 'vitest';
import { defPeriode, libPersonnalisee, fmtD, occurrence, parseD } from '../lib/dates.js';
import { optiOccParAn } from '../lib/optimisation.js';

describe('périodicité personnalisée', () => {
  const suivante = (p, k = 1) => fmtD(occurrence(parseD('2026-01-31'), p, k));
  it('calcule les échéances', () => {
    expect(suivante('Tous les 2 ans')).toBe('2028-01-31');
    expect(suivante('Tous les 18 mois')).toBe('2027-07-31');
    expect(suivante('Tous les 3 semaines')).toBe('2026-02-21');
    expect(suivante('Tous les 45 jours', 2)).toBe('2026-05-01');
    expect(optiOccParAn({ periode: 'Tous les 18 mois' })).toBe(0.67);
  });
  it('garde le nom choisi et la durée', () => {
    const lib = libPersonnalisee(2, 'ans', 'Grande révision');
    expect(lib).toBe('Grande révision (tous les 2 ans)');
    expect(suivante(lib)).toBe('2028-01-31');
  });
  it('refuse une saisie invalide', () => {
    expect(defPeriode('Tous les 0 mois')).toBeNull();
    expect(defPeriode('Tous les 1.5 ans')).toBeNull();
  });
});
