import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { ValidationDG } from '../pages/ValidationDG.jsx';

afterEach(cleanup);

test('le rapport joint à une désactivation est ouvrable à la validation', () => {
  const plan = { code: 'PM1', eq: 'E1', taches: [], validationDG: { etat: 'À valider', depuis: '2026-05-01T10:00:00Z' },
    historique: [{ le: '2026-05-01T10:00:00Z', par: 'x', action: 'Désactivation', motif: 'm', fichier: { id: 'f1', name: 'rapport.pdf' } }] };
  render(<ValidationDG user="u" bts={[]} equipements={[]} planning={[plan]} treeStruct={{}} uniteDe={() => ''} systemeDe={() => ''} />);
  expect(screen.getByText(/rapport\.pdf/).getAttribute('href')).toContain('f1');
});

test('modification de plan : la colonne indique ce qui a été modifié, tâche supprimée comprise', () => {
  const plan = { code: 'PM2', eq: 'E1', taches: [], validationDG: { etat: 'À valider', depuis: '2026-05-01T10:00:00Z' },
    historique: [{ le: '2026-05-01T10:00:00Z', par: 'x', action: 'Suppression de tâche', motif: 'm',
      detail: ['Périodicité : Mensuel → Annuel', 'Échéance : a → b', 'Tâche supprimée : Graisser', 'Tâche ajoutée : Serrer', 'Pièces modifiés'] }] };
  render(<ValidationDG user="u" bts={[]} equipements={[]} planning={[plan]} treeStruct={{}} uniteDe={() => ''} systemeDe={() => ''} />);
  for (const t of ['Changement : périodicité', 'Changement : échéance', 'Suppression de tâche', 'Ajout de tâche', 'Changement : pièces']) {
    expect(screen.getByText(t, { selector: 'div' })).toBeTruthy();
  }
});

test('un clic sur le code ouvre la fiche du plan modifié', () => {
  const plan = { code: 'PM3', eq: 'E1', taches: ['Serrer les vis'], validationDG: { etat: 'À valider', depuis: '2026-05-01T10:00:00Z' } };
  render(<ValidationDG user="u" bts={[]} equipements={[]} planning={[plan]} treeStruct={{}} uniteDe={() => ''} systemeDe={() => ''} />);
  fireEvent.click(screen.getByRole('button', { name: 'PM3' }));
  expect(screen.getByText('Serrer les vis')).toBeTruthy();
});
