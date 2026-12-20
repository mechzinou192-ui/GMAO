import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { conformite, critereTexte } from '../lib/mesures.js';
import { btImprimableHtml } from '../lib/impression.js';
import { AnnexeMesures } from '../pages/AnnexeMesures.jsx';

afterEach(cleanup);
test('conformité d’une mesure', () => {
  expect(conformite({ valeur: '395', min: '380', max: '420' })).toBe('Conforme');
  expect(conformite({ valeur: '99,5', min: '120' })).toBe('Non conforme');
  expect(conformite({ valeur: '10' })).toBe('');
  expect(conformite({ critere: 'fixe', attendue: '400', tolerance: '5', valeur: '403' })).toBe('Conforme');
  expect(conformite({ critere: 'fixe', attendue: '400', valeur: '401' })).toBe('Non conforme');
  expect(conformite({ critere: 'releve', valeur: '57' })).toBe('');
  expect(critereTexte({ critere: 'fixe', attendue: '400', tolerance: '5', unite: 'V' })).toBe('400 V ± 5');
  expect(critereTexte({ critere: 'releve', valeur: '57' })).toBe('Relevé seul');
});
test('appareil utilisé : liste des appareils de l’unité, avertissement si étalonnage expiré', () => {
  const appareils = [{ code: 'M-01', nom: 'Multimètre', statut: 'Conforme' }, { code: 'M-02', nom: 'Pince', statut: 'Expiré' }];
  const onChange = vi.fn();
  render(<AnnexeMesures appareils={appareils} mesures={[{ critere: 'releve' }]} onChange={onChange} />);
  fireEvent.change(screen.getByLabelText('Appareil utilisé 1'), { target: { value: 'M-01 — Multimètre' } });
  expect(onChange).toHaveBeenCalledWith([{ critere: 'releve', appareil: 'M-01 — Multimètre' }]);
});
test('annexe : ajout d’une ligne, et impression réservée au préventif', () => {
  const onChange = vi.fn();
  render(<AnnexeMesures mesures={[]} onChange={onChange} />);
  fireEvent.click(screen.getByText('+ Ajouter une mesure'));
  expect(onChange).toHaveBeenCalledWith([{ critere: 'intervalle' }]);
  const ot = { code: 'OT-1', eq: 'E', nom: 'N', taches: [] };
  expect(btImprimableHtml({ ...ot, type: 'Préventive' }, {})).toContain('relevé de mesures');
  expect(btImprimableHtml({ ...ot, type: 'Corrective' }, {})).not.toContain('relevé de mesures');
});
