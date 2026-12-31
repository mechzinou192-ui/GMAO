import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SuiviOT } from '../pages/SuiviOT.jsx';
import { remplacerDansOT } from '../lib/remplacements.js';

afterEach(cleanup);

const inter = [{ nom: 'Ali', conges: [{ du: '2000-01-01', au: '2999-12-31' }] }, { nom: 'Badr' }, { nom: 'Chafik' }];
const bts = [{ code: 'OT1', plan: 'P1', eq: 'E1', nom: 'n', etat: 'En cours', echeance: '2026-01-01', assignes: ['Ali'] },
  { code: 'OT2', eq: 'E2', etat: 'En cours', assignes: ['Badr'] }];

test('intervenant en congé : le moins chargé est proposé et le remplacement est direct', () => {
  const onRemplacer = vi.fn();
  render(<SuiviOT nature="preventif" unit="Alger" bts={bts} planning={[]} dis={[]} equipements={[]} pieces={[]} treeStruct={{}} inter={inter} onRemplacer={onRemplacer} onOpenBT={() => {}} />);
  fireEvent.click(screen.getByText('Intervenants en congé (1)'));
  expect(screen.getByLabelText('Remplaçant de Ali sur OT1').value).toBe('Chafik');
  fireEvent.click(screen.getByText('Remplacer'));
  expect(onRemplacer).toHaveBeenCalledWith('OT1', 'Ali', 'Chafik');
});

test('le temps déjà saisi par la personne absente est conservé', () => {
  const r = remplacerDansOT({ assignes: ['Ali'], intervenants: [{ nom: 'Ali', temps: 2 }] }, 'Ali', { nom: 'Badr' });
  expect(r.assignes).toEqual(['Badr']);
  expect(r.intervenants.map((i) => i.nom)).toEqual(['Ali', 'Badr']);
});
