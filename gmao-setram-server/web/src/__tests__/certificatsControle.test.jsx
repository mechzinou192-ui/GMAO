import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('../api.js', () => ({
  api: {
    certificats: vi.fn(), journalControle: vi.fn(), syntheseControles: vi.fn(), creerCertificat: vi.fn(), uploadCertificat: vi.fn(), deleteFile: vi.fn(),
    fileUrl: (id, o = {}) => `/api/files/${id}` + (o.telecharger ? '?telecharger=1' : ''),
  },
}));
vi.mock('../sync.js', () => ({ refreshAll: vi.fn(async () => []) }));
import { api } from '../api.js';
import { HistoriqueControle, CarteControlesDelais } from '../pages/CertificatsControle.jsx';
import { createDemoApi } from '../demo/apiDemo.js';
import { aujourdhui, ajouterJours, ajouterMois } from '../lib/controles.js';

const ITEM = { code: 'R-01', nom: 'Pont roulant', organisme: 'APAVE', periodicite: 'Annuelle', prochainControle: '2027-01-10', statut: 'Conforme' };
const CERT = {
  id: 'c1', collection: 'controles', code: 'R-01', echeancePrevue: '2026-01-10', dateRealisation: '2026-01-15', organisme: 'APAVE', numero: 'APV-001', resultat: 'conforme',
  dateValidite: '2027-01-15', dateProchainControle: '2027-01-15', commentaire: '', ajoutePar: { id: 'u1', nom: 'M. Responsable' }, ajouteLe: '2026-01-15T09:30:00Z',
  fichiers: [{ id: 'f1', name: 'certificat.pdf', mime: 'application/pdf', size: 2048, uploadedBy: 'u1', createdAt: '2026-01-15T09:30:00Z' }],
  suivi: { code: 'en_retard', libelle: 'Réalisé en retard de 5 jours', joursRetard: 5 },
};
const DONNEES = { certificats: [CERT], echeanceEnCours: { echeancePrevue: '2027-01-10', suivi: { code: 'a_venir', libelle: 'À venir', joursRetard: 0 } }, etat: 'Conforme', prochainControle: '2027-01-10', periodicite: 'Annuelle', tailleMaxMo: 10 };
beforeEach(() => { cleanup(); vi.clearAllMocks(); api.certificats.mockResolvedValue(DONNEES); });

describe('Historique des certificats (fiche)', () => {
  it('affiche chaque périodicité : délai, résultat, auteur, date d’ajout, fichiers consultables et téléchargeables', async () => {
    render(<HistoriqueControle collection="controles" item={ITEM} organismes={[]} peutAjouter={false} />);
    const c = await screen.findByTestId('certificat');
    expect(c.textContent).toContain('Réalisé en retard de 5 jours');
    expect(c.textContent).toContain('Certificat n° APV-001');
    expect(c.textContent).toContain('M. Responsable');
    expect(screen.getByText('Consulter').getAttribute('href')).toBe('/api/files/f1');
    expect(screen.getByText('Télécharger').getAttribute('href')).toBe('/api/files/f1?telecharger=1');
    expect(screen.getByTestId('etat-equipement').textContent).toBe('Conforme');
    expect(screen.getByTestId('echeance-en-cours').textContent).toBe('À venir');
  });
  it('la Direction (consultation) ne voit pas le bouton d’ajout', async () => {
    render(<HistoriqueControle collection="controles" item={ITEM} organismes={[]} peutAjouter={false} />);
    await screen.findByTestId('certificat');
    expect(screen.queryByText(/Enregistrer un contrôle réalisé/)).toBeNull();
  });
  it('« Non réalisé » signalé quand l’échéance est dépassée sans certificat', async () => {
    api.certificats.mockResolvedValue({ ...DONNEES, certificats: [], echeanceEnCours: { echeancePrevue: '2026-01-10', suivi: { code: 'non_realise', libelle: 'Non réalisé (échéance dépassée de 30 jours)', joursRetard: 30 } }, etat: 'Contrôle expiré' });
    render(<HistoriqueControle collection="controles" item={ITEM} organismes={[]} peutAjouter />);
    expect((await screen.findByTestId('echeance-en-cours')).textContent).toMatch(/^Non réalisé/);
    expect(screen.getByTestId('etat-equipement').textContent).toBe('Contrôle expiré');
    expect(screen.getByText(/Aucun certificat enregistré/)).toBeTruthy();
  });
  it('ajout : fichier obligatoire, format et taille contrôlés, puis enregistrement', async () => {
    api.uploadCertificat.mockImplementation(async (col, id, blob, name) => ({ id: 'nf1', name, mime: blob.type, size: blob.size }));
    api.creerCertificat.mockResolvedValue({ certificat: CERT, equipement: {} });
    render(<HistoriqueControle collection="controles" item={ITEM} organismes={[{ nom: 'APAVE', domaines: ['Contrôle réglementaire'] }]} peutAjouter />);
    fireEvent.click(await screen.findByText(/Enregistrer un contrôle réalisé/));
    fireEvent.change(screen.getByLabelText('Numéro du certificat'), { target: { value: 'APV-777' } });
    fireEvent.click(screen.getByText('Enregistrer le certificat'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/au moins un fichier/);
    expect(api.creerCertificat).not.toHaveBeenCalled();
    const input = screen.getByLabelText('Joindre des fichiers');
    fireEvent.change(input, { target: { files: [new File(['x'], 'virus.exe', { type: 'application/x-msdownload' })] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/format non accepté/));
    const gros = new File(['x'], 'gros.pdf', { type: 'application/pdf' }); Object.defineProperty(gros, 'size', { value: 11 * 1048576 });
    fireEvent.change(input, { target: { files: [gros] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/trop volumineux/));
    expect(api.uploadCertificat).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { files: [new File(['%PDF-1.7'], 'cert.pdf', { type: 'application/pdf' })] } });
    await screen.findByTestId('fichier-brouillon');
    fireEvent.click(screen.getByText('Enregistrer le certificat'));
    await waitFor(() => expect(api.creerCertificat).toHaveBeenCalledTimes(1));
    const corps = api.creerCertificat.mock.calls[0][0];
    expect(corps).toMatchObject({ collection: 'controles', code: 'R-01', numero: 'APV-777', resultat: 'conforme', organisme: 'APAVE' });
    expect(corps.dateProchainControle).toBe(ajouterMois(corps.dateRealisation, 12));      // calculée selon la périodicité
    expect(api.uploadCertificat.mock.calls[0][1]).toBe(corps.id);                         // fichiers rattachés au futur certificat
  });
});

describe('Indicateur de la Direction', () => {
  it('affiche le taux global, le détail et les échéances non réalisées', async () => {
    const z = { dansLesDelais: 0, enRetard: 0, nonRealise: 0, total: 0, taux: null, retardMoyenJours: 0 };
    api.syntheseControles.mockResolvedValue({ indicateur: { global: { dansLesDelais: 3, enRetard: 1, nonRealise: 1, total: 5, taux: 60, retardMoyenJours: 6 }, controles: { ...z, total: 4, taux: 50, dansLesDelais: 2, enRetard: 1, nonRealise: 1 }, mesures: { ...z, total: 1, taux: 100, dansLesDelais: 1 } },
      nonRealises: [{ collection: 'controles', code: 'R-09', nom: 'Extincteur', echeancePrevue: '2026-05-01', joursRetard: 12 }], sansDate: 2 });
    render(<CarteControlesDelais />);
    expect((await screen.findByTestId('taux-global')).textContent).toBe('60 %');
    expect(screen.getByText(/3 sur 5 échéances/)).toBeTruthy();
    expect(screen.getByText(/R-09 — Extincteur/)).toBeTruthy();
    expect(screen.getByText(/2 équipement\(s\) sans date/)).toBeTruthy();
  });
});

describe('Démonstration navigateur : mêmes règles que le serveur', () => {
  const nouvelle = () => createDemoApi({ stockage: null });
  const fichier = (contenu) => new File([contenu], 'certificat.pdf', { type: 'application/pdf' });
  it('certificat : état recalculé, historique ajouté sans écrasement, droits de la Direction', async () => {
    const demo = nouvelle(); const jour = aujourdhui(new Date(), 'Africa/Algiers');
    const comptes = (await demo.demo()).comptes; const admin = comptes.find((c) => /admin/i.test(c.role) && !/UO|DG/.test(c.role)) || comptes[0];
    await demo.login(admin.id, admin.motDePasse);
    // état automatique : date dépassée -> « À contrôler », sans certificat -> « Non réalisé »
    const eq = (await demo.list('controles')).items.find((i) => i.id === 'R-02');
    expect(eq.data.statut).toBe('À contrôler');
    const h0 = await demo.certificats('controles', 'R-02');
    expect(h0.echeanceEnCours.suivi.code).toBe('non_realise');
    // enregistrement
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    await expect(demo.creerCertificat({ id, collection: 'controles', code: 'R-02', dateRealisation: jour, organisme: 'APAVE', numero: 'N1', resultat: 'conforme' })).rejects.toThrow(/au moins un fichier/);
    await demo.uploadCertificat('controles', id, fichier('%PDF-1.7 contenu de test'), 'certificat.pdf');
    await expect(demo.uploadCertificat('controles', id, fichier('pas un pdf du tout'), 'x.pdf')).rejects.toThrow(/PDF, JPG ou PNG/);
    const r = await demo.creerCertificat({ id, collection: 'controles', code: 'R-02', dateRealisation: jour, organisme: 'APAVE', numero: 'N1', resultat: 'conforme' });
    expect(r.equipement.data.statut).toBe('Conforme');
    expect(r.equipement.data.prochainControle).toBe(ajouterMois(jour, 12));
    expect(r.certificat.suivi.code).toBe('en_retard');
    const h = await demo.certificats('controles', 'R-02');
    expect(h.certificats).toHaveLength(1);
    const journal = await demo.journalControle('controles', 'R-02');
    expect(journal[0]).toMatchObject({ ancienEtat: 'À contrôler', nouvelEtat: 'Conforme' });
    // indicateur
    const k = await demo.syntheseControles();
    expect(k.indicateur.global.total).toBeGreaterThan(0);
    // la date de prochain contrôle est obligatoire
    await expect(demo.save('controles', 'R-NEW', { data: { code: 'R-NEW', nom: 'x', periodicite: 'Annuelle' } })).rejects.toThrow(/date de prochain contrôle/);
    // plus aucun « Périmé » dans les données
    expect(JSON.stringify((await demo.list('mesures')).items)).not.toContain('Périmé');
    expect(ajouterJours(jour, 1) > jour).toBe(true);
  });
});
