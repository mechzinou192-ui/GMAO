import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { BTPage } from '../pages/OrdresTravail.jsx';

afterEach(cleanup);

test('OT préventif : la DI créée depuis une tâche est affichée et cliquable sans ouvrir l’OT', () => {
  const onOpenDI = vi.fn(), onOpenBT = vi.fn();
  const bt = { code: 'OT1', plan: 'P1', eq: 'E1', type: 'Préventive', etat: 'En cours', taches: [{ lib: 't', res: 'NOK', di: 'DI-7' }] };
  render(<BTPage bts={[bt]} pieces={[]} onOpenBT={onOpenBT} onOpenDI={onOpenDI} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'DI-7' })[0]);
  expect(onOpenDI).toHaveBeenCalledWith('DI-7');
  expect(onOpenBT).not.toHaveBeenCalled();
});
