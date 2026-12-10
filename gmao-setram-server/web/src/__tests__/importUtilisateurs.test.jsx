import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import ExcelJS from 'exceljs';
import { readFileSync } from 'node:fs';
import path from 'node:path';

vi.mock('../api.js', () => ({ api: { users: vi.fn(), createUser: vi.fn(), updateUser: vi.fn() } }));
import { api } from '../api.js';
import { catalogue } from '../../../server/src/profils-core.js';
import { genererModeleUtilisateurs, lireUtilisateurs, preparerUtilisateurs, motDePasseProvisoire, genererIdentifiants } from '../importUtilisateurs.js';
import ImportUtilisateurs from '../ImportUtilisateurs.jsx';

const UNITS = ['Alger', 'Oran', 'Constantine', 'Sidi Bel Abbès', 'Ouargla', 'Sétif', 'Mostaganem'];
const SYSTEMS = [['CFO', 'Courants forts'], ['LAC', 'Ligne aérienne'], ['MR', 'Matériel roulant'], ['MESURE', 'Mesure'], ['CTRL', 'Contrôles']];
const ctx = (existants = []) => ({ units: UNITS, systemsList: SYSTEMS, profils: catalogue(), existants });
const H = ['Nom complet *', 'Identifiant *', 'Profil *', 'E-mail', 'Unité opérationnelle', 'Systèmes'];
async function classeur(lignes, nom = 'Feuil1') {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(nom); lignes.forEach((l) => ws.addRow(l));
  return wb.xlsx.writeBuffer();
}
const lire = async (lignes, nom) => lireUtilisateurs(ExcelJS, await classeur(lignes, nom));

beforeEach(() => { cleanup(); vi.clearAllMocks(); });

describe('import des utilisateurs — préparation', () => {
  it('lit le modèle d\'origine (en-têtes anglais, feuille « Reference values » ignorée)', async () => {
    const chemin = path.join(__dirname, 'fixtures', 'GMAO-users-template.xlsx');
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(readFileSync(chemin));
    const ws = wb.worksheets[0];
    ws.addRow(['Karim Belaïd', 'karim.belaid', 'Technicien', 'k.belaid@setram.dz', 'Alger', 'CFO; LAC']);
    ws.addRow(['Nadia Saidi', 'nadia.saidi', 'Administrateur UO', '', 'Oran', '']);
    ws.addRow(['Yacine Expert', 'yacine', 'Expert DG', '', '', 'MR']);
    const lec = await lireUtilisateurs(ExcelJS, await wb.xlsx.writeBuffer());
    const p = preparerUtilisateurs(lec, ctx());
    expect(p.erreurs).toEqual([]);
    const [k, n, y] = p.comptes;
    expect(k).toMatchObject({ id: 'karim.belaid', role: 'Technicien', email: 'k.belaid@setram.dz', action: 'creer', droits: { Alger: { systems: ['CFO', 'LAC'], volets: [2] } } });
    expect(n.droits).toEqual({ Oran: { systems: ['*'], volets: catalogue()['Administrateur UO'].volets } });
    expect(Object.keys(y.droits)).toEqual(UNITS);                        // Expert DG : toutes les unités
    expect(y.droits.Sétif.systems).toEqual(['MR']);
  });
  it('plusieurs unités : lignes répétées ou « ; » ; « Tous » = tous les systèmes', async () => {
    const p = preparerUtilisateurs(await lire([H, ['A B', 'abc', 'Chargé système', '', 'Alger', 'CFO'], ['A B', 'abc', 'Chargé système', '', 'Oran; Sétif', 'tous'], ['A B', 'abc', 'Chargé système', '', 'Alger', 'MR']]), ctx());
    expect(p.erreurs).toEqual([]);
    expect(p.comptes).toHaveLength(1);
    expect(p.comptes[0].droits.Alger.systems).toEqual(['CFO', 'MR']);
    expect(p.comptes[0].droits.Oran.systems).toEqual(SYSTEMS.map(([c]) => c));
  });
  it('erreurs précises par ligne', async () => {
    const p = preparerUtilisateurs(await lire([H,
      ['X', 'abc', 'Inventé', '', 'Alger', ''],
      ['X', 'c', 'Technicien', '', 'Alger', ''],
      ['X', 'xy1', 'Technicien', 'pas-un-mail', 'Alger', ''],
      ['X', 'xy2', 'Technicien', '', '', ''],
      ['X', 'xy3', 'Technicien', '', 'Paris', ''],
      ['X', 'xy4', 'Technicien', '', 'Alger', 'NIMPORTE'],
      ['X', 'xy5', 'Super Admin', '', 'Alger', ''],
      ['Y', 'xy6', 'Technicien', '', 'Alger', ''], ['Z', 'xy6', 'Technicien', '', 'Oran', '']]), ctx());
    expect(p.erreurs.map((e) => e.ligne)).toEqual([2, 3, 4, 5, 6, 7, 8, 10]);
    expect(p.erreurs[0].message).toMatch(/Profil/);
    expect(p.erreurs[7].message).toMatch(/diffère de la ligne 9/);
  });
  it('comptes existants : ignorés, ou mis à jour (jamais un super admin)', async () => {
    const lec = await lire([H, ['Karim', 'karim', 'Technicien', '', 'Alger', 'CFO'], ['Admin', 'admin', 'Technicien', '', 'Alger', 'CFO']]);
    const ex = [{ id: 'karim', nom: 'Karim', role: 'Technicien' }, { id: 'admin', superAdmin: true }];
    expect(preparerUtilisateurs(lec, ctx(ex)).resume).toMatchObject({ nouveaux: 0, existants: 1 });
    const m = preparerUtilisateurs(lec, ctx(ex), { onConflict: 'update' });
    expect(m.comptes.map((c) => [c.id, c.action])).toEqual([['karim', 'modifier']]);
    expect(m.erreurs[0].message).toMatch(/super administrateur/);
  });
  it('identifiants normalisés, mot de passe provisoire conforme, modèle à 2 feuilles', async () => {
    const p = preparerUtilisateurs(await lire([H, ['É', 'Élodie Ménard', 'Technicien', '', 'Alger', 'CFO']]), ctx());
    expect(p.comptes[0].id).toBe('elodie.menard');
    for (let i = 0; i < 20; i++) { const pw = motDePasseProvisoire(); expect(pw).toMatch(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{12}$/); }
    const wb = genererModeleUtilisateurs(ExcelJS, ctx());
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Utilisateurs', 'Aide et valeurs']);
    const relu = preparerUtilisateurs(await lireUtilisateurs(ExcelJS, await wb.xlsx.writeBuffer()), ctx());
    expect(relu.erreurs[0].message).toMatch(/Aucun compte/);
    const id = genererIdentifiants(ExcelJS, [{ ok: true, action: 'creer', nom: 'A', id: 'a', password: 'x', role: 'Technicien', unites: ['Alger'] }]);
    expect(id.worksheets[0].getCell('C2').value).toBe('x');
  });
});

describe('import des utilisateurs — interface', () => {
  it('contrôle, confirmation, création compte par compte avec mot de passe provisoire', async () => {
    api.users.mockResolvedValue({ users: [{ id: 'deja', nom: 'Déjà', role: 'Technicien' }] });
    api.createUser.mockResolvedValue({});
    render(<ImportUtilisateurs units={UNITS} systemsList={SYSTEMS} />);
    const buf = await classeur([H, ['Karim', 'karim', 'Technicien', '', 'Alger', 'CFO'], ['Déjà', 'deja', 'Technicien', '', 'Alger', 'CFO']]);
    const f = new File([buf], 'u.xlsx'); f.arrayBuffer = async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    fireEvent.change(screen.getByLabelText('Fichier Excel des utilisateurs'), { target: { files: [f] } });
    expect((await screen.findByTestId('resume-utilisateurs')).textContent).toContain('1 nouveau(x) compte(s)');
    fireEvent.click(screen.getByText(/4\. Importer \(1 compte\)/));
    fireEvent.click(await screen.findByText("Confirmer l'import"));
    await screen.findByTestId('utilisateurs-termine');
    expect(api.createUser).toHaveBeenCalledTimes(1);
    const corps = api.createUser.mock.calls[0][0];
    expect(corps).toMatchObject({ id: 'karim', role: 'Technicien', droits: { Alger: { systems: ['CFO'], volets: [2] } } });
    expect(corps.password).toMatch(/^[A-Za-z\d]{12}$/);
    expect(screen.getByText(/Télécharger les identifiants provisoires/)).toBeTruthy();
  });
});
