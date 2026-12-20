import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { erreurCodeArt, doublonCodeArt, normaliserCodeArt } from '../lib/articlesCommuns.js';
import { ArticleForm } from '../pages/Stock.jsx';

afterEach(cleanup);
test('code ART : facultatif, format ART-0001, normalisé', () => {
  expect(erreurCodeArt('')).toBe('');
  expect(erreurCodeArt(' art-0042 ')).toBe('');
  expect(erreurCodeArt('XYZ-1')).toMatch(/ART-0001/);
  expect(normaliserCodeArt(' art-0042 ')).toBe('ART-0042');
  expect(doublonCodeArt('art-0001', [{ code: 'P-ALG-001', codeArt: 'ART-0001' }], 'P-ALG-002').code).toBe('P-ALG-001');
  expect(doublonCodeArt('ART-0001', [{ code: 'P-ALG-001', codeArt: 'ART-0001' }], 'P-ALG-001')).toBeUndefined();
});
test('fiche article : le code ART est facultatif, vérifié et unique dans l’unité', () => {
  const onSubmit = vi.fn();
  render(<ArticleForm actifCommun mode="add" categorie="Pièce" piecesUnite={[{ code: 'P-ALG-001', nom: 'Fusible', codeArt: 'ART-0001' }]} onSubmit={onSubmit} />);
  fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Fusible 10 A' } });
  fireEvent.change(screen.getByTestId('code-art'), { target: { value: 'art-0001' } });
  fireEvent.click(screen.getByText(/Enregistrer|Ajouter|Valider/));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText(/déjà utilisé dans cette unité par P-ALG-001/)).toBeTruthy();
  fireEvent.change(screen.getByTestId('code-art'), { target: { value: '' } });
  fireEvent.click(screen.getByText(/Enregistrer|Ajouter|Valider/));
  expect(onSubmit).toHaveBeenCalled();
  expect(onSubmit.mock.calls[0][0].data.codeArt).toBe('');
});
test('interrupteur éteint : aucun champ Code ART dans la fiche', () => {
  render(<ArticleForm actifCommun={false} mode="add" categorie="Pièce" onSubmit={() => {}} />);
  expect(screen.queryByTestId('code-art')).toBeNull();
});
