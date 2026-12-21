import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { DIPage } from '../pages/DemandesIntervention.jsx';

afterEach(cleanup);
const di = (code, demandeur) => ({ code, demandeur, designation: 'Panne', etat: 'À Transmettre', eq: 'E' });

describe('Recherche et filtres d’en-tête des DI', () => {
  it('la recherche puis le filtre de colonne réduisent la liste, et s’effacent', () => {
    render(<DIPage dis={[di('DI-1', 'Ali'), di('DI-2', 'Omar')]} bts={[]} />);
    const lignes = () => within(screen.getByRole('table')).getAllByRole('row').length - 1;
    fireEvent.change(screen.getByLabelText('Rechercher une DI'), { target: { value: 'omar' } });
    expect(lignes()).toBe(1);
    fireEvent.change(screen.getByLabelText('Rechercher une DI'), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('Filtrer Demandeur'));
    fireEvent.click(within(screen.getByRole('dialog')).getByLabelText('Ali'));
    expect(lignes()).toBe(1);
    fireEvent.click(screen.getByText('Effacer les filtres et le tri'));
    expect(lignes()).toBe(2);
  });
});
