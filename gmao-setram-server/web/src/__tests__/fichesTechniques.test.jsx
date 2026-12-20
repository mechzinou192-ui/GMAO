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

  it('déclarer obsolète : motif obligatoire, remplaçant saisi directement (pas de liste)', async () => {
    const onObs = vi.fn();
    render(<FichesTechniques collection="pieces" libelle="Pièce" item={PIECE} tous={[PIECE, AUTRE, { code: 'P-ALG-003', nom: 'Déjà obsolète', obsolescence: { obsolete: true } }]} onObsolescence={onObs} />);
    fireEvent.click(await screen.findByText('Déclarer obsolète'));
    fireEvent.click(screen.getByText("Enregistrer l'obsolescence"));
    expect(screen.getByRole('alert').textContent).toContain('motif');
    expect(onObs).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Élément de remplacement').tagName).toBe('INPUT');   // pièce : saisie directe, pas de liste déroulante
    fireEvent.change(screen.getByLabelText('Élément de remplacement'), { target: { value: 'SKF 6205-2RS' } });
    fireEvent.change(screen.getByPlaceholderText(/fin de fabrication/), { target: { value: 'Fin de fabrication' } });
    fireEvent.click(screen.getByText("Enregistrer l'obsolescence"));
    expect(onObs).toHaveBeenCalledWith(expect.objectContaining({ obsolete: true, motif: 'Fin de fabrication', remplacePar: '', remplaceParTexte: 'SKF 6205-2RS' }));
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

  describe('nœuds de l\'arborescence (sous-équipements et niveaux plus profonds)', () => {
    const FN = (id, name, noeud, rubrique = 'fiche') => ({ ...F(id, rubrique, name), ...(noeud ? { noeud } : {}) });
    const EQ = { code: 'CFO.ALG.01.01', nom: 'Transfo' };
    const SE = { code: 'CFO.ALG.01.01.01', nom: 'Moteur', ficheHeritee: true };
    const SS = { code: 'CFO.ALG.01.01.01.01', nom: 'Rotor' };
    const racine = { code: EQ.code, nom: EQ.nom, ficheHeritee: true };

    it('un nœud ne montre que ses propres fichiers (rattachés à l\'équipement racine) et dépose avec son code', async () => {
      api.listFiles.mockResolvedValueOnce([FN('e', 'equipement.pdf'), FN('s', 'moteur.pdf', SE.code)]).mockResolvedValue([FN('s', 'moteur.pdf', SE.code)]);
      api.uploadFile.mockResolvedValue(FN('n', 'moteur2.pdf', SE.code));
      render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Sous-équipement" item={SE} ancetres={[racine]} onObsolescence={() => {}} />);
      await waitFor(() => expect(screen.getAllByTestId('fichier-fiche')).toHaveLength(1));
      expect(api.listFiles).toHaveBeenCalledWith('equipements', 'CFO.ALG.01.01');
      expect(screen.getByTestId('rubrique-fiche').textContent).toContain('moteur.pdf');
      expect(screen.getByTestId('rubrique-fiche').textContent).not.toContain('equipement.pdf');
      choisir('Joindre : Fiche technique propre à cet élément', [new File(['x'], 'moteur2.pdf')]);
      await waitFor(() => expect(api.uploadFile).toHaveBeenCalledTimes(1));
      expect(api.uploadFile.mock.calls[0].slice(0, 6).map((v) => (v instanceof File ? v.name : v))).toEqual(['equipements', 'CFO.ALG.01.01', 'moteur2.pdf', 'moteur2.pdf', 'fiche', SE.code]);
    });

    it('l\'équipement ne voit pas les fichiers de ses nœuds', async () => {
      api.listFiles.mockResolvedValue([FN('e', 'equipement.pdf'), FN('s', 'moteur.pdf', SE.code)]);
      render(<FichesTechniques collection="equipements" libelle="Équipement" item={EQ} tous={[]} onObsolescence={() => {}} />);
      await waitFor(() => expect(screen.getAllByTestId('fichier-fiche')).toHaveLength(1));
      expect(screen.getByTestId('rubrique-fiche').textContent).toContain('equipement.pdf');
    });

    it('héritage (case cochée) : la fiche du parent le plus proche s\'applique aux nœuds en dessous (lecture seule)', async () => {
      api.listFiles.mockResolvedValue([FN('e', 'equipement.pdf'), FN('s', 'moteur.pdf', SE.code)]);
      render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Niveau 6" item={SS} ancetres={[racine, SE]} onObsolescence={() => {}} />);
      const h = await screen.findByTestId('fiche-heritee');
      expect(h.textContent).toContain(SE.code);                      // le parent direct passe avant l'équipement
      expect(h.textContent).toContain('moteur.pdf');
      expect(h.textContent).not.toContain('equipement.pdf');
      expect(within(h).queryByLabelText(/Supprimer/)).toBeNull();
      expect(screen.getByText(/Aucune fiche propre/)).toBeTruthy();
    });

    it('héritage : sans fiche sur le parent, on remonte jusqu\'à l\'équipement ; sans aucune fiche, rien n\'est hérité', async () => {
      api.listFiles.mockResolvedValue([FN('e', 'equipement.pdf')]);
      const { unmount } = render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Niveau 6" item={SS} ancetres={[racine, SE]} onObsolescence={() => {}} />);
      expect((await screen.findByTestId('fiche-heritee')).textContent).toContain(EQ.code);
      unmount();
      api.listFiles.mockResolvedValue([]);
      render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Niveau 6" item={SS} ancetres={[racine, SE]} onObsolescence={() => {}} />);
      await screen.findByText('Aucune fiche technique jointe.');
      expect(screen.queryByTestId('fiche-heritee')).toBeNull();
    });

    it('héritage : rien n\'est hérité tant que le parent n\'a pas coché « appliquer aux sous-nœuds »', async () => {
      api.listFiles.mockResolvedValue([FN('e', 'equipement.pdf'), FN('s', 'moteur.pdf', SE.code)]);
      render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Niveau 6" item={SS} ancetres={[{ ...racine, ficheHeritee: false }, { ...SE, ficheHeritee: false }]} onObsolescence={() => {}} />);
      await screen.findByText('Aucune fiche technique jointe.');
      expect(screen.queryByTestId('fiche-heritee')).toBeNull();
    });

    it('héritage : un parent qui n\'a pas coché la case est ignoré, on remonte au premier qui l\'a cochée', async () => {
      api.listFiles.mockResolvedValue([FN('e', 'equipement.pdf'), FN('s', 'moteur.pdf', SE.code)]);
      render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Niveau 6" item={SS} ancetres={[racine, { ...SE, ficheHeritee: false }]} onObsolescence={() => {}} />);
      const h = await screen.findByTestId('fiche-heritee');
      expect(h.textContent).toContain('equipement.pdf');
      expect(h.textContent).not.toContain('moteur.pdf');
    });

    it('case « appliquer aux sous-nœuds » : cochée / décochée par qui peut modifier, simple mention en lecture seule', async () => {
      const onPartage = vi.fn();
      const { unmount } = render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Sous-équipement" item={{ ...SE, ficheHeritee: false }} ancetres={[racine]} onObsolescence={() => {}} onPartage={onPartage} />);
      fireEvent.click(await screen.findByLabelText('Appliquer cette fiche technique à tous les sous-nœuds'));
      expect(onPartage).toHaveBeenCalledWith(true);
      unmount();
      render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Sous-équipement" item={SE} ancetres={[racine]} lectureSeule onObsolescence={() => {}} onPartage={onPartage} />);
      expect(await screen.findByTestId('partage-actif')).toBeTruthy();
      expect(screen.queryByLabelText('Appliquer cette fiche technique à tous les sous-nœuds')).toBeNull();
    });

    it('obsolescence d\'un nœud : remplaçant saisi directement ; un parent obsolète est signalé', async () => {
      const onObs = vi.fn();
      const parentObs = { ...SE, obsolescence: { obsolete: true, date: '2026-10-01', motif: 'x' } };
      render(<FichesTechniques collection="equipements" equipCode={EQ.code} libelle="Niveau 6" item={SS} ancetres={[racine, parentObs]} onObsolescence={onObs} />);
      expect((await screen.findByTestId('parent-obsolete')).textContent).toContain(SE.code);
      fireEvent.click(screen.getByText('Déclarer obsolète'));
      expect(screen.getByLabelText('Élément de remplacement').tagName).toBe('INPUT');
      fireEvent.change(screen.getByLabelText('Élément de remplacement'), { target: { value: 'Rotor R2' } });
      fireEvent.change(screen.getByPlaceholderText(/fin de fabrication/), { target: { value: 'Usé' } });
      fireEvent.click(screen.getByText("Enregistrer l'obsolescence"));
      expect(onObs).toHaveBeenCalledWith(expect.objectContaining({ obsolete: true, motif: 'Usé', remplaceParTexte: 'Rotor R2' }));
    });
  });
});
