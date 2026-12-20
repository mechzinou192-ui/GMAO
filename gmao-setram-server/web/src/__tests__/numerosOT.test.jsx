import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { BTFillForm } from '../pages/OrdresTravail.jsx';

afterEach(cleanup);
const bt = { code: 'OT-1', eq: 'E', nom: 'N', type: 'Préventive', etat: 'En cours', consignation: 'Oui', taches: [], intervenants: [] };

test('consignation « Oui » : attestation obligatoire ; permis et DA saisissables', () => {
  const onTerminer = vi.fn();
  render(<BTFillForm bt={{ ...bt, etat: 'En attente pièce' }} pieces={[]} inter={[]} equipements={[]} peutCloturer={false} onTerminer={onTerminer} />);
  expect(screen.getByTestId('bt-num-permis')).toBeTruthy();
  expect(screen.getByTestId('bt-ref-da')).toBeTruthy();
  fireEvent.click(screen.getByText('Terminer la saisie'));
  expect(screen.getByText(/saisissez le numéro d'attestation/)).toBeTruthy();
  expect(onTerminer).not.toHaveBeenCalled();
});
