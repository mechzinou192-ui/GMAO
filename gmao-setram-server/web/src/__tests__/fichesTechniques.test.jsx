import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

vi.mock('../api.js', () => ({ api: { listFiles: vi.fn(), uploadFile: vi.fn(), deleteFile: vi.fn(), fileUrl: (id) => `/api/files/${id}` } }));
vi.mock('../sync.js', () => ({ flushAll: vi.fn(async () => {}) }));
import { api } from '../api.js';
import { flushAll } from '../sync.js';
import FichesTechniques from '../FichesTechniques.jsx';

const F = (id, rubrique, name, mime = 'application/pdf') => ({ id, name, mime, size: 2048, uploadedBy: 'admin', createdAt: '2026-10-06T10:00:00Z', rubrique });
const PIECE = { code: 'P-ALG-001', nom: 'Roulement 6205', unit: 'Alger' };
const AUTRE = { code: 'P-ALG-002', nom: 'Roulement 6205-2RS', unit: 'Alger' };
const choisir = (label, files) => fireEvent.change(screen.getByLabelText(label), { target: { files } });
beforeEach(() => { cleanup(); vi.clearAllMocks(); api.listFiles.mockResolvedValue([]); });

describe('FichesTechniques', () => {
  it('liste les fiches techniques de la pièce (documents téléchargés, images ouvertes) ; rubriques d\'obsolescence masquées si en service', async () => {
    api.listFiles.mockResolvedValue([F('a', 'fiche', 'fiche.pdf'), F('b', 'fiche', 'plan.png', 'image/png')]);
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[PIECE, AUTRE]} onObsolescence={() => {}} />);
    await waitFor(() => expect(screen.getAllByTestId('fichier-fiche')).toHaveLength(2));
    expect(api.listFiles).toHaveBeenCalledWith('pieces', 'P-ALG-001');
    const [doc, img] = screen.getAllByTestId('fichier-fiche').map((li) => li.querySelector('a'));
    expect(doc.hasAttribute('download')).toBe(true);
    expect(img.getAttribute('target')).toBe('_blank');
    expect(screen.queryByTestId('rubrique-obsolescence')).toBeNull();
    expect(screen.getByText('Pièce en service.')).toBeTruthy();
  });

  it('joindre : enregistre d\'abord la fiche, envoie chaque fichier dans la bonne rubrique, recharge', async () => {
    api.listFiles.mockResolvedValueOnce([]).mockResolvedValue([F('n', 'fiche', 'ds.docx')]);
    api.uploadFile.mockResolvedValue(F('n', 'fiche', 'ds.docx'));
    render(<FichesTechniques collection="equipements" libelle="Équipement" item={{ code: 'CFO.ALG.01.01', nom: 'Transfo' }} tous={[]} onObsolescence={() => {}} />);
    await screen.findByText('Aucune fiche technique jointe.');
    const w = new File(['x'], 'ds.docx'), x = new File(['y'], 'ds.xlsx');
    choisir('Joindre : Fiche technique', [w, x]);
    await waitFor(() => expect(api.uploadFile).toHaveBeenCalledTimes(2));
    expect(flushAll).toHaveBeenCalled();
    expect(api.uploadFile.mock.calls.map((c) => [c[0], c[1], c[3], c[4]])).toEqual([['equipements', 'CFO.ALG.01.01', 'ds.docx', 'fiche'], ['equipements', 'CFO.ALG.01.01', 'ds.xlsx', 'fiche']]);
    await waitFor(() => expect(screen.getAllByTestId('fichier-fiche')).toHaveLength(1));
  });

  it('erreur du serveur (format refusé) : message clair, rien de planté', async () => {
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[]} onObsolescence={() => {}} />);
    await screen.findByText('Aucune fiche technique jointe.');
    api.uploadFile.mockRejectedValueOnce(Object.assign(new Error('Ancien format Office (.xls / .doc) : enregistrez-le en .xlsx ou .docx.'), { status: 415 }));
    choisir('Joindre : Fiche technique', [new File(['x'], 'vieux.xls')]);
    expect((await screen.findByRole('alert')).textContent).toContain('Ancien format Office');
  });

  it('lecture seule : ni dépôt, ni suppression, ni déclaration d\'obsolescence', async () => {
    api.listFiles.mockResolvedValue([F('a', 'fiche', 'fiche.pdf')]);
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[]} lectureSeule onObsolescence={() => {}} />);
    await screen.findByText(/fiche\.pdf/);
    expect(screen.queryByLabelText('Joindre : Fiche technique')).toBeNull();
    expect(screen.queryByLabelText('Supprimer fiche.pdf')).toBeNull();
    expect(screen.queryByText('Déclarer obsolète')).toBeNull();
  });

  it('suppression avec confirmation', async () => {
    api.listFiles.mockResolvedValue([F('a', 'fiche', 'fiche.pdf')]);
    api.deleteFile.mockResolvedValue({ ok: true });
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[]} onObsolescence={() => {}} />);
    fireEvent.click(await screen.findByLabelText('Supprimer fiche.pdf'));
    expect(api.deleteFile).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Supprimer'));
    await waitFor(() => expect(api.deleteFile).toHaveBeenCalledWith('a'));
  });

  it('déclarer obsolète : motif obligatoire, remplaçant choisi dans la liste (jamais la pièce elle-même)', async () => {
    const onObs = vi.fn();
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[PIECE, AUTRE, { code: 'P-ALG-003', nom: 'Déjà obsolète', obsolescence: { obsolete: true } }]} onObsolescence={onObs} />);
    fireEvent.click(await screen.findByText('Déclarer obsolète'));
    fireEvent.click(screen.getByText("Enregistrer l'obsolescence"));
    expect(screen.getByRole('alert').textContent).toContain('motif');
    expect(onObs).not.toHaveBeenCalled();
    const options = [...screen.getByLabelText('Élément de remplacement').querySelectorAll('option')].map((o) => o.value);
    expect(options).toEqual(['', 'P-ALG-002']);
    fireEvent.change(screen.getByLabelText('Élément de remplacement'), { target: { value: 'P-ALG-002' } });
    fireEvent.change(screen.getByPlaceholderText(/fin de fabrication/), { target: { value: 'Fin de fabrication' } });
    fireEvent.click(screen.getByText("Enregistrer l'obsolescence"));
    expect(onObs).toHaveBeenCalledWith(expect.objectContaining({ obsolete: true, motif: 'Fin de fabrication', remplacePar: 'P-ALG-002', remplaceParTexte: '' }));
  });

  it('pièce obsolète : motif, remplaçant cliquable, rapport d\'obsolescence et nouvelle fiche dans leurs rubriques', async () => {
    const obsolete = { ...PIECE, obsolescence: { obsolete: true, date: '2026-10-01', motif: 'Fin de fabrication', remplacePar: 'P-ALG-002' } };
    api.listFiles.mockResolvedValue([F('r', 'obsolescence', 'rapport.pdf'), F('n', 'remplacante', 'nouvelle-fiche.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')]);
    api.uploadFile.mockResolvedValue(F('z', 'obsolescence', 'suite.pdf'));
    const onOuvrir = vi.fn();
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={obsolete} tous={[obsolete, AUTRE]} onObsolescence={() => {}} onOuvrir={onOuvrir} />);
    await screen.findByText(/rapport\.pdf/);
    expect(screen.getByText(/Pièce obsolète depuis/)).toBeTruthy();
    expect(screen.getByText('Fin de fabrication')).toBeTruthy();
    fireEvent.click(screen.getByText('P-ALG-002 — Roulement 6205-2RS'));
    expect(onOuvrir).toHaveBeenCalledWith('P-ALG-002');
    expect(within(screen.getByTestId('rubrique-obsolescence')).getByText(/rapport\.pdf/)).toBeTruthy();
    expect(within(screen.getByTestId('rubrique-remplacante')).getByText(/nouvelle-fiche\.docx/)).toBeTruthy();
    choisir("Joindre : Rapport d'obsolescence", [new File(['x'], 'suite.pdf')]);
    await waitFor(() => expect(api.uploadFile).toHaveBeenCalledWith('pieces', 'P-ALG-001', expect.anything(), 'suite.pdf', 'obsolescence'));
  });

  it('la pièce de remplacement indique ce qu\'elle remplace ; remettre en service', async () => {
    const vieille = { ...PIECE, obsolescence: { obsolete: true, motif: 'm', remplacePar: 'P-ALG-002' } };
    const { unmount } = render(<FichesTechniques collection="pieces" libelle="Pièce" item={AUTRE} tous={[vieille, AUTRE]} onObsolescence={() => {}} />);
    await screen.findByTestId('remplace');
    expect(screen.getByTestId('remplace').textContent).toContain('P-ALG-001');
    unmount();
    const onObs = vi.fn();
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={vieille} tous={[vieille, AUTRE]} onObsolescence={onObs} />);
    fireEvent.click(await screen.findByText('Remettre en service'));
    expect(onObs).toHaveBeenCalledWith(expect.objectContaining({ obsolete: false, motif: 'm' }));
  });

  it('créer le remplaçant : motif obligatoire, puis la déclaration (sans remplaçant) est transmise ; absent en lecture seule', async () => {
    const onCreer = vi.fn();
    const { unmount } = render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[PIECE]} onObsolescence={() => {}} onCreerRemplacant={onCreer} />);
    fireEvent.click(await screen.findByText('Déclarer obsolète'));
    fireEvent.click(screen.getByTestId('creer-remplacant'));
    expect(screen.getByRole('alert').textContent).toContain('motif');
    expect(onCreer).not.toHaveBeenCalled();
    fireEvent.change(screen.getByPlaceholderText(/fin de fabrication/), { target: { value: 'Fin de série' } });
    fireEvent.click(screen.getByTestId('creer-remplacant'));
    expect(onCreer).toHaveBeenCalledWith(expect.objectContaining({ obsolete: true, motif: 'Fin de série', remplacePar: '' }));
    unmount();
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[PIECE]} lectureSeule onObsolescence={() => {}} onCreerRemplacant={onCreer} />);
    await screen.findByText('Pièce en service.');
    expect(screen.queryByTestId('creer-remplacant')).toBeNull();
  });
});
