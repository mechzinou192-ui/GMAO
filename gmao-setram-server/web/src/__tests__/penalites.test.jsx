import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Penalites from '../pages/Penalites.jsx';
import { synthese } from '../lib/penalites.js';

describe('volet Pénalités', () => {
  it('même total que le modèle Excel', () => {
    const r = synthese({ params: { arrete: '2026-09-30' }, tmp: { '2024-01': { p: 100, r: 97.5 } },
      pas: [{ rame: '1', type: 'Calendaire', visite: 6, declenchement: '2024-01-10' }, { rame: '2', type: 'Kilométrique', visite: 10000, km: { '2024-03': 11800 } }],
      indispo: [{ date: '2024-02-05', besoin: 10, reserve: 2, dispo: 10, debut: '06:00', fin: '06:45' }] });
    expect(r.total).toBe(9269000);
  });
  it('durée du suivi réglable', () => {
    expect(synthese({ params: { arrete: '2040-12-31' } }).lignes.length).toBe(60);
    expect(synthese({ params: { arrete: '2040-12-31', duree: 7 } }).lignes.at(-1).m).toBe('2030-12');
  });
  it('s’affiche', () => {
    render(<Penalites unites={['Alger']} docs={[]} onSave={() => {}} />);
    expect(screen.getByText('Total pénalités')).toBeTruthy();
    expect(screen.getByLabelText('Filtrer Mois')).toBeTruthy();
    expect(screen.getByLabelText('Filtrer Année')).toBeTruthy();
  });
});
