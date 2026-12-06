import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { BTReadOnly } from '../pages/OrdresTravail.jsx';

afterEach(cleanup);

const bt = {
  code: 'OT1', etat: 'Clôturé', type: 'Préventive', plan: 'P1', dureeIntervention: 1, tempsLogistique: 0, intervenants: [], pieces: [], outillage: [], consommables: [],
  taches: [{ lib: 'Graisser', res: 'OK' }, { lib: 'Serrer la vis', res: 'NOK', com: 'vis cassée', di: 'DI-1' }],
};

describe('OT clôturé : régularisation d\'une tâche Non OK', () => {
  it('tant que la DI liée n\'est pas traitée : pas de bouton, message d\'attente', () => {
    render(<BTReadOnly bt={bt} pieces={[]} etatDI={() => 'Transmis'} peutRegulariser onRegulariser={() => {}} />);
    expect(screen.getByTestId('regul-attente-1').textContent).toMatch(/DI DI-1 traitée/);
    expect(screen.queryByTestId('regul-ouvrir-1')).toBeNull();
  });

  it('DI traitée : justification obligatoire puis la tâche repasse en OK', () => {
    const onRegulariser = vi.fn();
    render(<BTReadOnly bt={bt} pieces={[]} etatDI={() => 'Traité'} peutRegulariser onRegulariser={onRegulariser} />);
    fireEvent.click(screen.getByTestId('regul-ouvrir-1'));
    const valider = screen.getByTestId('regul-valider-1');
    expect(valider.disabled).toBe(true);                                             // pas de justification : bouton bloqué
    fireEvent.change(screen.getByLabelText('Justification de la régularisation'), { target: { value: 'vis remplacée' } });
    fireEvent.click(valider);
    expect(onRegulariser).toHaveBeenCalledWith(1, 'vis remplacée');
  });

  it('profil sans droit de clôture : aucun bouton', () => {
    render(<BTReadOnly bt={bt} pieces={[]} etatDI={() => 'Traité'} peutRegulariser={false} onRegulariser={() => {}} />);
    expect(screen.queryByTestId('regul-ouvrir-1')).toBeNull();
  });

  it('tâche régularisée : affichée OK en vert avec les deux justifications', () => {
    const regule = { ...bt, taches: [bt.taches[0], { ...bt.taches[1], regul: { com: 'vis remplacée', par: 'Karim', le: '2026-12-04T10:00' } }] };
    render(<BTReadOnly bt={regule} pieces={[]} etatDI={() => 'Traité'} peutRegulariser onRegulariser={() => {}} />);
    const bloc = screen.getByTestId('regul-1');
    expect(bloc.textContent).toMatch(/Justification initiale \(Non OK\) : vis cassée/);
    expect(bloc.textContent).toMatch(/Régularisation : vis remplacée — Karim/);
    expect(bloc.className).toMatch(/emerald/);
    expect(screen.getByText('✓ OK (régularisé)').className).toMatch(/emerald/);      // vert, plus rouge
    expect(screen.queryByText('✗ Non OK')).toBeNull();
    expect(screen.getByText(/0 Non OK/)).toBeTruthy();                                // le compteur de Non OK baisse
    expect(screen.queryByTestId('regul-ouvrir-1')).toBeNull();
  });
});

import { BTFillForm } from '../pages/OrdresTravail.jsx';

describe('OT en cours : une tâche Non OK bloque la clôture et se régularise avant', () => {
  const ot = {
    code: 'OT2', etat: 'À clôturer', type: 'Préventive', plan: 'P1', eq: 'E1', nom: 'Pompe', dureeIntervention: 1, tempsLogistique: 0,
    intervenants: [{ nom: 'Karim', fonction: 'Tech', temps: 1, taux: 100 }], pieces: [], outillage: [], consommables: [], panne: '-', cause: '-', effet: '-',
    taches: [{ lib: 'Graisser', res: 'OK', duree: 0.5 }, { lib: 'Serrer la vis', res: 'NOK', com: 'vis cassée', creerDI: false }],   // durée exigée par tâche OK ; pas pour la tâche régularisée
  };
  const rendre = (props) => render(<BTFillForm bt={ot} pieces={[]} inter={[]} equipements={[]} onSave={() => {}} onTerminer={() => {}} peutCloturer {...props} />);

  it('la clôture est refusée avec un message, et la tâche Non OK enregistrée ne peut plus être basculée en OK', () => {
    const onCloturer = vi.fn();
    rendre({ onCloturer, etatDI: () => null, peutRegulariser: true, onRegulariser: () => ({}) });
    expect(screen.getByTestId('nok-bloque-cloture')).toBeTruthy();
    fireEvent.click(screen.getByText(/Clôturer/));
    expect(onCloturer).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Clôture impossible : 1 tâche\(s\)/).length).toBeGreaterThan(0);
    const boutonsOK = screen.getAllByText('✓ OK');
    expect(boutonsOK[1].disabled).toBe(true);                                        // plus de bascule silencieuse en OK
  });

  it('régularisée (même sans DI) : tâche verte avec les deux justifications, la clôture n\'est plus bloquée', () => {
    const onCloturer = vi.fn();
    const onRegulariser = vi.fn(() => ({ com: 'vis remplacée', par: 'Karim', le: '2026-12-04 10:00' }));
    rendre({ onCloturer, etatDI: () => null, peutRegulariser: true, onRegulariser });
    fireEvent.click(screen.getByTestId('regul-ouvrir-1'));
    fireEvent.change(screen.getByLabelText('Justification de la régularisation'), { target: { value: 'vis remplacée' } });
    fireEvent.click(screen.getByTestId('regul-valider-1'));
    expect(onRegulariser).toHaveBeenCalledWith(1, 'vis remplacée');
    expect(screen.getByTestId('regul-1').textContent).toMatch(/Justification initiale \(Non OK\) : vis cassée/);
    expect(screen.getByTestId('regul-1').textContent).toMatch(/Régularisation : vis remplacée — Karim/);
    expect(screen.queryByTestId('nok-bloque-cloture')).toBeNull();
    fireEvent.click(screen.getByText(/Clôturer/));
    expect(onCloturer).toHaveBeenCalled();
  });

  it('un profil sans droit de clôture ne voit pas le bouton Régulariser', () => {
    rendre({ onCloturer: () => {}, etatDI: () => null, peutRegulariser: false, onRegulariser: () => ({}) });
    expect(screen.queryByTestId('regul-ouvrir-1')).toBeNull();
  });
});
