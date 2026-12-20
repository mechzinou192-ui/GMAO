import { describe, it, expect, vi } from 'vitest';
import ExcelJS from 'exceljs';

vi.mock('../lib/fonctionnalites.js', () => ({ ARTICLES_COMMUNS: true }));
const { lireClasseur, preparerImport, completerCodes } = await import('../importExcel.js');

const ABBR = { Alger: 'ALG', Oran: 'ORN' };
const ctx = (pieces = []) => ({ units: ['Alger', 'Oran'], unitAbbr: ABBR, roles: [], cdcEtats: [], orgDom: [], systemsList: [], treeStruct: {}, today: '2027-01-05',
  equipements: [], pieces, intervenants: [], prestataires: [], organismes: [], mesures: [], controles: [] });
async function lire(lignes) {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Articles du magasin'); lignes.forEach((l) => ws.addRow(l));
  return lireClasseur(ExcelJS, await wb.xlsx.writeBuffer(), 'general');
}
const H = ['Unité *', 'Catégorie *', 'Désignation *', 'Référence', 'Code ART', 'Stock actuel'];

describe('import : colonne facultative « Code ART »', () => {
  it('la même pièce dans deux unités reçoit le même code ART ; une ligne sans code reste valable', async () => {
    const p = preparerImport(await lire([H, ['Alger', 'Pièce', 'Fusible 10A', 'FUS-10', 'art-0001', 5], ['Oran', 'Pièce', 'Fusible 10A', 'FUS-10', 'ART-0001', 3], ['Oran', 'Pièce', 'Relais', '', '', 1]]), ctx());
    expect(p.erreurs).toEqual([]);
    let n = 0;
    const body = await completerCodes(p, async (c, o) => Array.from({ length: o.count }, () => `P-${++n}`));
    expect(body.collections.pieces.map((i) => i.data.codeArt)).toEqual(['ART-0001', 'ART-0001', undefined]);
  });
  it('refuse un format incorrect et un code déjà pris dans la même unité', async () => {
    const ex = { code: 'P-ALG-001', unit: 'Alger', nom: 'Autre', categorie: 'Pièce', codeArt: 'ART-0001', stock: 0, mouvements: [] };
    const p = preparerImport(await lire([H, ['Alger', 'Pièce', 'Fusible', '', 'ART-0001', 1], ['Alger', 'Pièce', 'Relais', '', 'XYZ', 1]]), ctx([ex]));
    expect(p.erreurs.map((e) => e.message || e.msg || JSON.stringify(e))).toEqual(expect.arrayContaining([expect.stringMatching(/déjà utilisé/), expect.stringMatching(/ART-0001/)]));
  });
});
