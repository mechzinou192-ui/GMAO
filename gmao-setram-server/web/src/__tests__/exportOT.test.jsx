import ExcelJS from 'exceljs';
import { expect, test } from 'vitest';
import { xlConstruire } from '../excel.js';
import { classeurOT } from '../pages/OrdresTravail.jsx';

test('export OT : aucune case vide, « / » grisé pour la fin d’intervention sans objet', () => {
  const base = { code: 'OT-1', eq: 'E', nom: 'N', type: 'Corrective', etat: 'En cours' };
  const cfg = classeurOT([
    { ...base, dispoEq: 'dispo' },
    { ...base, code: 'OT-2', dispoEq: 'indispo_avant', finIntervention: '2026-12-01 10:30' },
    { ...base, code: 'OT-3', type: 'Préventive', taches: [{ lib: 'Serrage', res: 'OK' }] },
  ], [], 'OT');
  const ws = xlConstruire(cfg, ExcelJS).getWorksheet('OT');
  const col = cfg.feuilles[0].colonnes.findIndex((c) => c.h === "Fin d'intervention") + 1;
  expect(ws.getCell(15, col).value).toBe('/');
  expect(ws.getCell(15, col).fill.fgColor.argb).toBe('FFD9D9D9');
  expect(ws.getCell(16, col).value).toBeInstanceOf(Date);
  cfg.feuilles[0].lignes.forEach((l, r) => {
    expect(l.length).toBe(cfg.feuilles[0].colonnes.length);
    l.forEach((_, c) => expect(ws.getCell(15 + r, c + 1).value).not.toBe(''));
  });
});
