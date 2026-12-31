// Export Excel des volets Rapports d'activité, SDF et Validation : le bouton produit les bonnes feuilles.
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import ExcelJS from 'exceljs';

vi.mock('../excel.js', async (orig) => ({ ...(await orig()), exporterXlsx: vi.fn() }));
const { exporterXlsx, xlConstruire } = await import('../excel.js');
const { RapportsPage } = await import('../pages/Rapports.jsx');
const { SdfPage } = await import('../pages/Sdf.jsx');
const { ValidationDG } = await import('../pages/ValidationDG.jsx');

afterEach(() => { cleanup(); exporterXlsx.mockClear(); });

async function exporter() {
  fireEvent.click(screen.getByText(/Exporter Excel/));
  const cfg = exporterXlsx.mock.calls[0][0];
  for (const f of cfg.feuilles) for (const l of f.lignes) expect(l).toHaveLength(f.colonnes.length);
  await xlConstruire(cfg, ExcelJS).xlsx.writeBuffer();
  return cfg.feuilles;
}

describe('Export Excel des volets', () => {
  it('Rapports d’activité : rapports filtrés et revues', async () => {
    const r = (code, unit) => ({ code, unit, titre: 'T', periode: '2026-11', etat: 'Envoyé', tour: 1, attendus: ['e1'],
      revues: { 1: { e1: { nom: 'Expert', erreurs: 2, commentaire: 'x', terminee: true, le: '2026-12-01 10:00' } } } });
    render(<RapportsPage rapports={[r('R1', 'U1'), r('R2', 'U2')]} role="lecture" userId="u" unitesUO={[]} />);
    fireEvent.change(screen.getByLabelText('Filtrer par unité'), { target: { value: 'U1' } });
    const [rapports, revues] = await exporter();
    expect(rapports.lignes.map((l) => l[0])).toEqual(['R1']);
    expect(revues.lignes).toHaveLength(1);
  });

  it('SDF : actions et indicateurs', async () => {
    const a = { code: 'S1', unit: 'U1', dateRapport: '2026-11-01', probleme: 'Panne', actionProposee: 'Changer', responsable: 'Ali',
      dateAction: '2026-11-02', echeance: '2026-11-11', dateCloture: '2026-11-06', etat: 'Clôturée' };
    render(<SdfPage actions={[a]} role="lecture" userId="u" unitesSdf={[]} aujourdhui="2026-12-21" />);
    const [actions, indicateurs] = await exporter();
    expect(actions.lignes[0].slice(10, 14)).toEqual([10, 5, 100, 200]);
    expect(indicateurs.lignes[0]).toEqual(['Actions totales', 1]);
  });

  it('Validation : une feuille par liste visible', async () => {
    const bts = [{ code: 'OT1', eq: 'E1', etat: 'Clôturé', validationDG: { etat: 'À valider' }, dateCloture: '2026-12-01' }];
    render(<ValidationDG user="u" bts={bts} equipements={[]} planning={[]} treeStruct={{}} uniteDe={() => 'U1'} systemeDe={() => 'S'} />);
    const feuilles = await exporter();
    expect(feuilles.map((f) => f.nom)).toEqual(['OT clôturés', 'Arborescence', 'Plans préventifs', 'Compteurs']);
    expect(feuilles[0].lignes[0][0]).toBe('OT1');
  });
});
