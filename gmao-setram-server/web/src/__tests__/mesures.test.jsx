import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { conformite } from '../lib/mesures.js';
import { btImprimableHtml } from '../lib/impression.js';
import { AnnexeMesures } from '../pages/AnnexeMesures.jsx';

afterEach(cleanup);
test('conformité d’une mesure', () => {
  expect(conformite({ valeur: '395', min: '380', max: '420' })).toBe('Conforme');
  expect(conformite({ valeur: '99,5', min: '120' })).toBe('Non conforme');
  expect(conformite({ valeur: '10' })).toBe('');
});
test('annexe : ajout d’une ligne, et impression réservée au préventif', () => {
  const onChange = vi.fn();
  render(<AnnexeMesures mesures={[]} onChange={onChange} />);
  fireEvent.click(screen.getByText('+ Ajouter une mesure'));
  expect(onChange).toHaveBeenCalledWith([{}]);
  const ot = { code: 'OT-1', eq: 'E', nom: 'N', taches: [] };
  expect(btImprimableHtml({ ...ot, type: 'Préventive' }, {})).toContain('relevé de mesures');
  expect(btImprimableHtml({ ...ot, type: 'Corrective' }, {})).not.toContain('relevé de mesures');
});
