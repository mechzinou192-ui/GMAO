import { describe, it, expect } from 'vitest';
import { heuresVersMin, minVersHeures, minEnHM, fmtDuree, fmtDureeCourt } from '../lib/duree.js';

describe('durées saisies en minutes, stockées en heures', () => {
  it('minutes -> heures et retour sans dérive', () => {
    expect(minVersHeures('90')).toBe(1.5);
    expect(minVersHeures('')).toBeUndefined();
    expect(minVersHeures('-5')).toBeUndefined();
    expect(heuresVersMin(minVersHeures('20'))).toBe(20);
    expect(heuresVersMin(minVersHeures('45'))).toBe(45);
    expect(heuresVersMin(undefined)).toBe('');
  });
  it('affichage : minutes saisies et heures converties', () => {
    expect(fmtDuree(1.5)).toBe('90 min = 1,5 h');
    expect(fmtDuree(0)).toBe('0 min');
    expect(fmtDureeCourt(0.75)).toBe('45 min (0,75 h)');
    expect(minEnHM(90)).toBe('1 h 30'); expect(minEnHM(120)).toBe('2 h'); expect(minEnHM(45)).toBe('45 min');
  });
});
