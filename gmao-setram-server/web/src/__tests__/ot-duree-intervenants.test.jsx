import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { BTFillForm } from '../pages/OrdresTravail.jsx';

const INTER = [
  { mat: '1', nom: 'Karim B.', poste: 'Technicien', taux: 500, systemes: [] },
  { mat: '2', nom: 'Sami T.', poste: 'Technicien', taux: 500, systemes: [] },
];
const base = { code: 'OT-1', eq: 'EQ1', nom: 'Equip', etat: 'En cours', horaire: 'Jour', consignation: 'Non', assignes: [] };
const monter = (bt, props = {}) => {
  const onTerminer = vi.fn(); const onSave = vi.fn();
  render(<BTFillForm bt={bt} pieces={[]} inter={INTER} equipements={[]} onSave={onSave} onCloturer={vi.fn()} onTerminer={onTerminer} peutCloturer={false} onCreateDS={vi.fn()} {...props} />);
  return { onTerminer, onSave };
};
afterEach(cleanup);

describe('OT préventif — durée d\'intervention par tâche', () => {
  const prev = { ...base, type: 'Préventive', plan: 'PP-1', taches: [{ lib: 'Serrage' }, { lib: 'Graissage' }], intervenants: [{ nom: 'Karim B.', fonction: 'Technicien', temps: 1, taux: 500 }] };

  it('chaque tâche a son champ durée, la durée de l\'OT est la somme', () => {
    monter(prev);
    fireEvent.change(screen.getByTestId('tache-duree-0'), { target: { value: '90' } });
    fireEvent.change(screen.getByTestId('tache-duree-1'), { target: { value: '30' } });
    expect(screen.getByTestId('duree-totale-taches').textContent).toContain('2 h');
  });

  it('refuse de terminer si une tâche contrôlée n\'a pas de durée, puis accepte et enregistre la somme', () => {
    const { onTerminer } = monter(prev);
    fireEvent.click(screen.getAllByText('✓ OK')[0]); fireEvent.click(screen.getAllByText('✓ OK')[1]);
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(screen.getByText(/Durée d'intervention obligatoire/)).toBeTruthy();
    expect(onTerminer).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('tache-duree-0'), { target: { value: '60' } });
    fireEvent.change(screen.getByTestId('tache-duree-1'), { target: { value: '30' } });
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(onTerminer).toHaveBeenCalledTimes(1);
    const d = onTerminer.mock.calls[0][0];
    expect(d.dureeIntervention).toBe(1.5);
    expect(d.taches.map((t) => t.duree)).toEqual([1, 0.5]);
  });
  it('une tâche Non OK peut avoir une durée de 0 (non réalisée) ; une tâche OK sans durée reste refusée', () => {
    const { onTerminer } = monter(prev);
    fireEvent.click(screen.getAllByText('✓ OK')[0]);
    fireEvent.click(screen.getAllByText('✗ Non OK')[1]);
    fireEvent.change(screen.getByPlaceholderText(/Commentaire obligatoire/), { target: { value: 'Pièce manquante' } });
    fireEvent.click(screen.getByText('Ne pas créer de DI'));
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(screen.getByText(/Durée d'intervention obligatoire/)).toBeTruthy();   // tâche 1 (OK) sans durée
    expect(onTerminer).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('tache-duree-0'), { target: { value: '45' } });   // tâche 2 (Non OK) reste à 0
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(onTerminer).toHaveBeenCalledTimes(1);
    expect(onTerminer.mock.calls[0][0].dureeIntervention).toBe(0.75);
  });
});

describe('OT correctif — intervenants', () => {
  const corr = { ...base, type: 'Corrective', panne: 'Fuite', dispoEq: 'dispo', taches: [], intervenants: [
    { nom: 'Karim B.', fonction: 'Technicien', temps: 1, taux: 500 },
    { nom: 'Sami T.', fonction: 'Technicien', temps: 1, taux: 500 }] };

  it('exige une justification pour chaque intervenant en plus du premier', () => {
    const { onTerminer } = monter(corr);
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(screen.getByText(/Justification obligatoire.*Sami T\./)).toBeTruthy();
    expect(onTerminer).not.toHaveBeenCalled();
    fireEvent.change(screen.getByTestId('justif-interv-1'), { target: { value: 'Levage lourd' } });
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(onTerminer).toHaveBeenCalledTimes(1);
    expect(onTerminer.mock.calls[0][0].intervenants[1].justif).toBe('Levage lourd');
  });

  it('un seul intervenant : aucune justification demandée', () => {
    const { onTerminer } = monter({ ...corr, intervenants: [corr.intervenants[0]] });
    expect(screen.queryByTestId('justif-interv-1')).toBeNull();
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(onTerminer).toHaveBeenCalledTimes(1);
  });

  it('interdit d\'ajouter deux fois le même intervenant', () => {
    monter({ ...corr, intervenants: [corr.intervenants[0]] });
    fireEvent.click(screen.getByText('+ Ajouter / modifier un intervenant'));
    const opt = screen.getByRole('option', { name: /Karim B\./ });
    expect(opt.disabled).toBe(true);
    expect(opt.textContent).toContain('déjà dans l\'OT');
  });

  it('refuse de terminer si l\'OT contient déjà un doublon', () => {
    const dbl = { ...corr, intervenants: [corr.intervenants[0], { ...corr.intervenants[0], justif: 'x' }] };
    const { onTerminer } = monter(dbl);
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(screen.getByText(/figure deux fois/)).toBeTruthy();
    expect(onTerminer).not.toHaveBeenCalled();
  });
});
