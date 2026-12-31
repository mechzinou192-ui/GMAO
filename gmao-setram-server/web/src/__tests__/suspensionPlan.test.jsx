import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { datesPlanDansPlage, planAbsorbant } from '../lib/preventif.js';
import { changementsPlan, ajouterHistorique, joindreAHistorique } from '../lib/historiquePlan.js';
import HistoriquePlan, { JustifPlan } from '../pages/HistoriquePlan.jsx';

const plan = { code: 'PREV-1', unit: 'Alger', eq: 'E1', nom: 'x', periode: 'Mensuel', date: '2026-03-10', taches: ['a', 'b', 'b'] };

describe('plans préventifs : désactivation et historique', () => {
  it('un plan désactivé n’a plus d’échéances et ne bloque pas les autres visites', () => {
    const off = { ...plan, suspendu: { le: '2026-01-01' } };
    expect(datesPlanDansPlage(off, '2026-01-01', '2026-12-31')).toEqual([]);
    expect(planAbsorbant({ ...plan, code: 'PREV-2', periode: 'Hebdomadaire' }, [{ ...off, periode: 'Annuel' }])).toBeNull();
  });
  it('repère les tâches supprimées, même en double', () => {
    const r = changementsPlan(plan, { ...plan, taches: ['a', 'b'], periode: 'Annuel' });
    expect(r.supprimees).toEqual(['b']);
    expect(r.details).toContain('Périodicité : Mensuel → Annuel');
  });
  it('exige le justificatif et le rapport', () => {
    const ok = vi.fn();
    render(<JustifPlan titre="t" fichierObligatoire onValider={ok} onFermer={() => {}} />);
    fireEvent.click(screen.getByText('Confirmer'));
    expect(screen.getByText('Le justificatif écrit est obligatoire.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Justificatif'), { target: { value: 'réparé' } });
    fireEvent.click(screen.getByText('Confirmer'));
    expect(screen.getByText(/Joignez le rapport/)).toBeTruthy();
    expect(ok).not.toHaveBeenCalled();
    cleanup();
  });
  it('rapport joint plus tard, sans remplacer un rapport existant', () => {
    const h = ajouterHistorique(plan, { action: 'Désactivation', motif: 'urgence', par: 'A' }, 'T1');
    const apres = joindreAHistorique({ historique: h }, 'T1', { id: 'f2', name: 'r.pdf' }, 'B');
    expect(apres[0].fichier.name).toBe('r.pdf');
    expect(joindreAHistorique({ historique: apres }, 'T1', { id: 'f3', name: 'autre.pdf' }, 'C')[0].fichier.id).toBe('f2');
  });
  it('seul le super administrateur voit le réglage du rapport obligatoire', () => {
    const save = vi.fn();
    render(<HistoriquePlan planning={[]} onRegles={save} />);
    fireEvent.click(screen.getByLabelText('Désactivation'));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ 'Désactivation': true, 'Réactivation': true }));
    cleanup();
    render(<HistoriquePlan planning={[]} />);
    expect(screen.queryByText(/Rapport obligatoire/)).toBeNull();
    cleanup();
  });
  it('trois volets séparés, avec filtres dans les en-têtes', () => {
    const h = (action, motif, le) => ({ le, action, motif, par: 'A', detail: [] });
    render(<HistoriquePlan volets planning={[{ ...plan, historique: [h('Désactivation', 'panne', '2026-01-01T10:00:00Z'), h('Suppression de tâche', 'doublon', '2026-01-02T10:00:00Z')] }]} />);
    expect(screen.getByText('panne')).toBeTruthy();
    expect(screen.queryByText('doublon')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /Suppressions de tâches/ }));
    expect(screen.getByText('doublon')).toBeTruthy();
    expect(screen.queryByText('panne')).toBeNull();
    expect(screen.getByLabelText('Filtrer Justificatif')).toBeTruthy();
    cleanup();
  });
  it('affiche l’historique dans le suivi', () => {
    const p = { ...plan, historique: ajouterHistorique(plan, { action: 'Désactivation', motif: 'panne réseau', par: 'A', fichier: { id: 'f1', name: 'rapport.pdf' } }) };
    render(<HistoriquePlan planning={[p]} />);
    expect(screen.getByText('panne réseau')).toBeTruthy();
    expect(screen.getByText('rapport.pdf')).toBeTruthy();
  });
});
