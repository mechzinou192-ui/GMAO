import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { BTFillForm } from '../pages/OrdresTravail.jsx';
import { btImprimableHtml } from '../lib/impression.js';
import * as K from '../lib/kpi.js';

const PER = K.kpiPeriode('2026-01-01', '2026-01-31');
const DI = { eq: 'EQ1', dateEvt: '2026-01-10 08:00' };

describe('disponibilité de l\'équipement — calcul de l\'indisponibilité', () => {
  it('disponible durant les travaux : rien ne se calcule', () => {
    const x = K.kpiPanneHeures({ di: DI, bt: { dispoEq: 'dispo', dureeIntervention: 5, tempsLogistique: 2, dateCloture: '2026-01-12 10:00' } }, PER, PER.hours);
    expect(x.dh).toBe(0); expect(x.skip).toBe(false);
  });
  it('indisponible durant les travaux : durée d\'intervention seulement (sans logistique ni clôture)', () => {
    const x = K.kpiPanneHeures({ di: DI, bt: { dispoEq: 'indispo_durant', dureeIntervention: 2.5, tempsLogistique: 4, dateCloture: '2026-01-20 10:00' } }, PER, PER.hours);
    expect(x.dh).toBe(2.5);
  });
  it('indisponible avant travaux : de l\'événement (date + heure) à la fin d\'intervention (date + heure)', () => {
    const x = K.kpiPanneHeures({ di: DI, bt: { dispoEq: 'indispo_avant', finIntervention: '2026-01-10 20:30', dureeIntervention: 1, dateCloture: '2026-01-15 09:00' } }, PER, PER.hours);
    expect(x.dh).toBe(12.5);
  });
  it('indisponible avant travaux, événement avant la période : début ramené au début de période', () => {
    const x = K.kpiPanneHeures({ di: { eq: 'EQ1', dateEvt: '2025-12-31 12:00' }, bt: { dispoEq: 'indispo_avant', finIntervention: '2026-01-02 00:00' } }, PER, PER.hours);
    expect(x.dh).toBeCloseTo(24 - 1 / 60, 6);   // du 1er janvier 00:01 au 2 janvier 00:00
  });
  it('indisponible avant travaux sans fin exploitable : méthode d\'origine (clôture de l\'OT)', () => {
    const x = K.kpiPanneHeures({ di: DI, bt: { dispoEq: 'indispo_avant', finIntervention: '', dateCloture: '2026-01-10 12:00' } }, PER, PER.hours);
    expect(x.dh).toBe(4);
  });
  it('OT sans choix (ancien OT) : méthode d\'origine, signalé', () => {
    const x = K.kpiPanneHeures({ di: DI, bt: { dateCloture: '2026-01-10 12:00' } }, PER, PER.hours);
    expect(x.dh).toBe(4); expect(x.sansChoix).toBe(true);
  });
  it('kpiCalc : l\'indisponibilité cumulée suit le choix ; disponibilité du parc', () => {
    const di = (n, etat = 'Traité') => ({ code: 'DI-' + n, eq: 'EQ' + n, dateEvt: '2026-01-10 08:00', dateCreation: '2026-01-10', etat });
    const corr = [
      { di: di(1), bt: { dispoEq: 'dispo', dureeIntervention: 3, tempsLogistique: 1 } },
      { di: di(2), bt: { dispoEq: 'indispo_durant', dureeIntervention: 2, tempsLogistique: 1 } },
      { di: di(3), bt: { dispoEq: 'indispo_avant', finIntervention: '2026-01-10 14:00', dureeIntervention: 1 } },
    ];
    const k = K.kpiCalc(corr, [], PER, 3);
    expect(k.indispoH).toBe(8);                       // 0 + 2 + 6
    expect(k.nbSansChoixDispo).toBe(0);
    expect(k.dispo).toBeCloseTo((744 * 3 - 8) / (744 * 3), 10);
  });
});

describe('disponibilité de l\'équipement — saisie sur l\'OT correctif', () => {
  afterEach(cleanup);
  const INTER = [{ mat: '1', nom: 'Karim B.', poste: 'Technicien', taux: 500, systemes: [] }];
  const base = { code: 'OT-1', di: 'DI-1', eq: 'EQ1', nom: 'Equip', etat: 'En cours', horaire: 'Jour', consignation: 'Non', assignes: [], type: 'Corrective', panne: 'Fuite', taches: [], intervenants: [{ nom: 'Karim B.', fonction: 'Technicien', temps: 1, taux: 500 }] };
  const monter = (bt, props = {}) => {
    const onTerminer = vi.fn();
    render(<BTFillForm bt={bt} pieces={[]} inter={INTER} equipements={[]} onSave={vi.fn()} onCloturer={vi.fn()} onTerminer={onTerminer} peutCloturer={false} onCreateDS={vi.fn()} dateEvtDI={() => '2026-01-10 08:00'} {...props} />);
    return { onTerminer };
  };
  it('le choix est obligatoire ; la fin d\'intervention n\'apparaît que pour « indisponible avant travaux »', () => {
    const { onTerminer } = monter(base);
    expect(screen.queryByTestId('bt-fin-interv')).toBeNull();
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(screen.getByText(/Indiquez la disponibilité de l'équipement/)).toBeTruthy();
    expect(onTerminer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('bt-dispo-dispo'));
    expect(screen.queryByTestId('bt-fin-interv')).toBeNull();
    fireEvent.click(screen.getByTestId('bt-dispo-indispo_durant'));
    expect(screen.queryByTestId('bt-fin-interv')).toBeNull();
    fireEvent.click(screen.getByTestId('bt-dispo-indispo_avant'));
    expect(screen.getByTestId('bt-fin-interv')).toBeTruthy();
  });
  it('indisponible avant travaux : fin d\'intervention obligatoire et postérieure à l\'événement', () => {
    const { onTerminer } = monter(base);
    fireEvent.click(screen.getByTestId('bt-dispo-indispo_avant'));
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(screen.getByText(/saisissez la date et l'heure de fin d'intervention/)).toBeTruthy();
    fireEvent.change(screen.getByTestId('bt-fin-interv'), { target: { value: '2026-01-10T07:00' } });
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(screen.getByText(/doit être postérieure à la date et l'heure de l'événement/)).toBeTruthy();
    fireEvent.change(screen.getByTestId('bt-fin-interv'), { target: { value: '2026-01-10T16:30' } });
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(onTerminer).toHaveBeenCalledTimes(1);
    expect(onTerminer.mock.calls[0][0]).toMatchObject({ dispoEq: 'indispo_avant', finIntervention: '2026-01-10 16:30' });
  });
  it('si l\'équipement est disponible, aucune fin d\'intervention n\'est enregistrée', () => {
    const { onTerminer } = monter({ ...base, dispoEq: 'indispo_avant', finIntervention: '2026-01-10 16:30' });
    fireEvent.click(screen.getByTestId('bt-dispo-dispo'));
    fireEvent.click(screen.getByText('Terminer la saisie'));
    expect(onTerminer.mock.calls[0][0]).toMatchObject({ dispoEq: 'dispo', finIntervention: '' });
  });
  it('OT préventif : aucun champ de disponibilité', () => {
    monter({ ...base, type: 'Préventive', plan: 'PP-1', taches: [{ lib: 'Serrage' }] });
    expect(screen.queryByTestId('bt-dispo-eq')).toBeNull();
  });
});

describe('disponibilité de l\'équipement — fiche de travail imprimée', () => {
  const corr = { code: 'OT-1', eq: 'EQ1', nom: 'Equip', type: 'Corrective', etat: 'En cours', taches: [], intervenants: [] };
  it('OT correctif : cases de disponibilité et ligne « Fin d\'intervention » à remplir à la main', () => {
    const h = btImprimableHtml(corr);
    expect(h).toContain('Disponibilité de l\'équipement');
    for (const [, l] of K.DISPO_EQ) expect(h).toContain(l);
    expect(h).toContain('Fin d\'intervention (date et heure)');
    expect(h).toContain('laisser vide s\'il est resté disponible');
  });
  it('valeurs déjà saisies reprises sur la fiche', () => {
    const h = btImprimableHtml({ ...corr, dispoEq: 'indispo_avant', finIntervention: '2026-01-10 16:30' });
    expect(h).toContain('10/01/2026 à 16 h 30');
  });
  it('OT préventif : pas de rubrique disponibilité', () => {
    expect(btImprimableHtml({ ...corr, type: 'Préventive', plan: 'PP-1' })).not.toContain('Disponibilité de l\'équipement');
  });
});
