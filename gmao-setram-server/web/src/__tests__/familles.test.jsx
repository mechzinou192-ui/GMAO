import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { BTFillForm } from '../pages/OrdresTravail.jsx';

afterEach(cleanup);
const bt = { code: 'OT-1', eq: 'E', nom: 'N', type: 'Corrective', etat: 'En cours', taches: [], intervenants: [] };

test('famille de cause : seul le super administrateur voit l’ajout', () => {
  const onFamilles = vi.fn();
  const { rerender } = render(<BTFillForm bt={bt} pieces={[]} inter={[]} equipements={[]} familles={['Électrique']} />);
  expect(screen.queryByLabelText('Nouvelle famille de cause')).toBeNull();
  rerender(<BTFillForm bt={bt} pieces={[]} inter={[]} equipements={[]} familles={['Électrique']} onFamilles={onFamilles} />);
  fireEvent.change(screen.getByLabelText('Nouvelle famille de cause'), { target: { value: 'Vandalisme' } });
  fireEvent.click(screen.getByText('+ Ajouter'));
  expect(onFamilles).toHaveBeenCalledWith(['Électrique', 'Vandalisme']);
});
