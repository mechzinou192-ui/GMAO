import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { createElement } from 'react';
import { listeUnitesStock, UNITES_STOCK_BASE } from '../lib/unitesStock.js';
import { ArticleForm } from '../pages/Stock.jsx';

describe('unités de stock', () => {
  it('complète la liste de base sans doublon', () => {
    expect(listeUnitesStock({ unites: ['Litre', 'pcs', ' '] })).toEqual([...UNITES_STOCK_BASE, 'Litre']);
  });
  it('une unité de base retirée ne revient pas', () => {
    expect(listeUnitesStock({ complete: true, unites: ['Pcs', 'Litre'] })).toEqual(['Pcs', 'Litre']);
  });
  it('ajout et retrait sous le champ, pour le super administrateur seulement', () => {
    const save = vi.fn();
    render(createElement(ArticleForm, { mode: 'add', categorie: 'Pièce', onSubmit: () => {}, unitesStock: ['Pcs', 'Sac'], onSaveUnites: save }));
    fireEvent.click(screen.getByText('Ajouter / retirer des unités'));
    fireEvent.click(screen.getByLabelText('Retirer l’unité Sac'));
    expect(save).toHaveBeenLastCalledWith(['Pcs']);
    fireEvent.change(screen.getByLabelText('Nouvelle unité de stock'), { target: { value: 'Litre' } });
    fireEvent.click(screen.getByText('+ Ajouter'));
    expect(save).toHaveBeenLastCalledWith(['Pcs', 'Sac', 'Litre']);
    cleanup();
    render(createElement(ArticleForm, { mode: 'add', categorie: 'Pièce', onSubmit: () => {} }));
    expect(screen.queryByText('Ajouter / retirer des unités')).toBeNull();
  });
});
