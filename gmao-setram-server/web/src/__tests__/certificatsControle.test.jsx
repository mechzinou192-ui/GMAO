import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('../api.js', () => ({
  api: {
    certificats: vi.fn(), journalControle: vi.fn(), syntheseControles: vi.fn(), creerCertificat: vi.fn(), uploadCertificat: vi.fn(), deleteFile: vi.fn(),
    corrigerCertificat: vi.fn(), annulerCertificat: vi.fn(), forcerEtat: vi.fn(), leverForcage: vi.fn(),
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

describe('Super administrateur : corriger, annuler, forcer l’état', () => {
  const rendre = (superAdmin = true, extra = {}) => render(<HistoriqueControle collection="controles" item={ITEM} organismes={[{ nom: 'APAVE', domaines: ['Contrôle réglementaire'] }]} peutAjouter superAdmin={superAdmin} {...extra} />);
  it('les boutons n’existent que pour le super administrateur', async () => {
    rendre(false);
    await screen.findByTestId('certificat');
    expect(screen.queryByLabelText(/Corriger le certificat/)).toBeNull();
    expect(screen.queryByLabelText(/Annuler le certificat/)).toBeNull();
    expect(screen.queryByText(/Forcer l'état/)).toBeNull();
    cleanup(); rendre(true);
    await screen.findByTestId('certificat');
    expect(screen.getByLabelText('Corriger le certificat APV-001')).toBeTruthy();
    expect(screen.getByLabelText('Annuler le certificat APV-001')).toBeTruthy();
    expect(screen.getByText(/Forcer l'état/)).toBeTruthy();
  });
  it('correction : motif obligatoire, puis envoi des valeurs corrigées et du motif', async () => {
    api.corrigerCertificat.mockResolvedValue({ certificat: CERT, equipement: {} });
    rendre();
    fireEvent.click(await screen.findByLabelText('Corriger le certificat APV-001'));
    fireEvent.change(screen.getByLabelText('Numéro du certificat corrigé'), { target: { value: 'APV-002' } });
    fireEvent.change(screen.getByLabelText('Résultat corrigé'), { target: { value: 'non_conforme' } });
    fireEvent.click(screen.getByText('Enregistrer la correction'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/motif de la correction est obligatoire/);
    expect(api.corrigerCertificat).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Motif de la correction'), { target: { value: 'numéro mal recopié' } });
    fireEvent.click(screen.getByText('Enregistrer la correction'));
    await waitFor(() => expect(api.corrigerCertificat).toHaveBeenCalledTimes(1));
    const [id, corps] = api.corrigerCertificat.mock.calls[0];
    expect(id).toBe('c1');
    expect(corps).toMatchObject({ numero: 'APV-002', resultat: 'non_conforme', organisme: 'APAVE', dateRealisation: '2026-01-15', dateProchainControle: '2027-01-15', motif: 'numéro mal recopié' });
    await waitFor(() => expect(api.certificats.mock.calls.length).toBeGreaterThan(1));       // historique rechargé
  });
  it('annulation : motif obligatoire ; un certificat annulé est barré, marqué et non modifiable', async () => {
    api.annulerCertificat.mockResolvedValue({ certificat: { ...CERT, annule: true }, equipement: {} });
    rendre();
    fireEvent.click(await screen.findByLabelText('Annuler le certificat APV-001'));
    fireEvent.click(screen.getByText('Annuler le certificat', { selector: 'button' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/motif de l'annulation est obligatoire/);
    fireEvent.change(screen.getByLabelText("Motif de l'annulation"), { target: { value: 'mauvais équipement' } });
    fireEvent.click(screen.getByText('Annuler le certificat', { selector: 'button' }));
    await waitFor(() => expect(api.annulerCertificat).toHaveBeenCalledWith('c1', { motif: 'mauvais équipement' }));
    cleanup();
    api.certificats.mockResolvedValue({ ...DONNEES, certificats: [{ ...CERT, annule: true, corrections: [{ id: 1, at: '2026-02-01T10:00:00Z', type: 'annulation', motif: 'mauvais équipement', par: 'Super', avant: { annule: false }, apres: { annule: true } }] }] });
    rendre();
    const c = await screen.findByTestId('certificat');
    expect(c.getAttribute('data-annule')).toBe('1'); expect(screen.getByTestId('pastille-annule').textContent).toBe('Annulé');
    expect(screen.queryByLabelText('Corriger le certificat APV-001')).toBeNull();
    fireEvent.click(screen.getByText(/Afficher les corrections/));
    expect(screen.getByTestId('corrections').textContent).toMatch(/Annulé par Super.*mauvais équipement/);
  });
  it('une correction passée est consultable (avant → après, motif, auteur)', async () => {
    api.certificats.mockResolvedValue({ ...DONNEES, certificats: [{ ...CERT, numero: 'APV-002', corrections: [{ id: 1, at: '2026-02-01T10:00:00Z', type: 'correction', motif: 'numéro mal recopié', par: 'Super', avant: { numero: 'APV-001', resultat: 'conforme' }, apres: { numero: 'APV-002', resultat: 'conforme' } }] }] });
    rendre(false);
    await screen.findByTestId('pastille-corrige');
    fireEvent.click(screen.getByText(/Afficher les corrections/));
    const t = screen.getByTestId('corrections').textContent;
    expect(t).toMatch(/Corrigé par Super/); expect(t).toMatch(/numéro mal recopié/); expect(t).toMatch(/APV-001.*→.*APV-002/);
  });
  it('forçage : l’état calculé est exclu des choix, motif obligatoire, envoi, puis levée avec confirmation', async () => {
    api.forcerEtat.mockResolvedValue({ equipement: {} }); api.leverForcage.mockResolvedValue({ equipement: {} });
    api.certificats.mockResolvedValue({ ...DONNEES, etatCalcule: 'Conforme' });
    rendre();
    fireEvent.click(await screen.findByText(/Forcer l'état/));
    const options = [...screen.getByLabelText('État forcé').querySelectorAll('option')].map((o) => o.value);
    expect(options).not.toContain('Conforme'); expect(options).toContain('Contrôle expiré');
    const valider = screen.getAllByText("Forcer l'état").find((b) => b.closest('[data-testid="form-forcage"]') && b.tagName === 'BUTTON');
    fireEvent.click(valider);
    expect((await screen.findByRole('alert')).textContent).toMatch(/motif du forçage est obligatoire/);
    fireEvent.change(screen.getByLabelText('État forcé'), { target: { value: 'Contrôle expiré' } });
    fireEvent.change(screen.getByLabelText('Motif du forçage'), { target: { value: 'consigné en attente de pièces' } });
    fireEvent.change(screen.getByLabelText("Forçage maintenu jusqu'au"), { target: { value: '2999-01-01' } });
    fireEvent.click(valider);
    await waitFor(() => expect(api.forcerEtat).toHaveBeenCalledWith({ collection: 'controles', code: 'R-01', etat: 'Contrôle expiré', motif: 'consigné en attente de pièces', jusqua: '2999-01-01' }));
  });
  it('un état forcé est signalé à tous ; seul le super administrateur peut lever le forçage', async () => {
    api.leverForcage.mockResolvedValue({ equipement: {} });
    const forcage = { etat: 'Contrôle expiré', motif: 'consigné', par: 'admin', parNom: 'Super', le: '2026-03-01T08:00:00Z', jusqua: '2999-01-01' };
    api.certificats.mockResolvedValue({ ...DONNEES, etat: 'Contrôle expiré', etatCalcule: 'Conforme', forcage });
    rendre(false);
    expect((await screen.findByTestId('bandeau-forcage')).textContent).toMatch(/État forcé « Contrôle expiré » par Super.*Motif : consigné.*état calculé : Conforme/);
    expect(screen.queryByText('Lever le forçage')).toBeNull();
    cleanup(); rendre(true);
    fireEvent.click(await screen.findByText('Lever le forçage'));
    expect(api.leverForcage).not.toHaveBeenCalled();                      // confirmation demandée
    fireEvent.click(screen.getByText('Oui, lever'));
    await waitFor(() => expect(api.leverForcage).toHaveBeenCalledWith({ collection: 'controles', code: 'R-01' }));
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
  it('super administrateur : correction, annulation et forçage (refusés aux autres comptes)', async () => {
    const demo = nouvelle(); const jour = aujourdhui(new Date(), 'Africa/Algiers');
    const comptes = (await demo.demo()).comptes;
    const sa = comptes.find((c) => c.id === 'demo.admin'), resp = comptes.find((c) => c.id === 'demo.responsable');
    await demo.login(sa.id, sa.motDePasse);
    const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    await demo.uploadCertificat('controles', id, fichier('%PDF-1.7 contenu de test'), 'certificat.pdf');
    const c = { id, collection: 'controles', code: 'R-02', dateRealisation: jour, organisme: 'APAVE', numero: 'N1', resultat: 'conforme' };
    const r = await demo.creerCertificat(c);
    const corps = { dateRealisation: jour, organisme: 'APAVE', numero: 'N1', resultat: 'conforme', dateValidite: '', dateProchainControle: r.certificat.dateProchainControle, commentaire: '' };
    // refus aux autres comptes
    await demo.login(resp.id, resp.motDePasse);
    await expect(demo.corrigerCertificat(id, { ...corps, numero: 'X', motif: 'motif valable' })).rejects.toThrow(/super administrateur/);
    await expect(demo.annulerCertificat(id, { motif: 'motif valable' })).rejects.toThrow(/super administrateur/);
    await expect(demo.forcerEtat({ collection: 'controles', code: 'R-02', etat: 'Contrôle expiré', motif: 'motif valable' })).rejects.toThrow(/super administrateur/);
    await demo.login(sa.id, sa.motDePasse);
    // correction : motif obligatoire, valeurs identiques refusées, état suivi
    await expect(demo.corrigerCertificat(id, { ...corps, numero: 'N2' })).rejects.toThrow(/motif de la correction/);
    await expect(demo.corrigerCertificat(id, { ...corps, motif: 'rien ne change' })).rejects.toThrow(/Aucune modification/);
    const ok = await demo.corrigerCertificat(id, { ...corps, numero: 'N2', resultat: 'non_conforme', motif: 'résultat mal saisi' });
    expect(ok.certificat.numero).toBe('N2'); expect(ok.certificat.corrections).toHaveLength(1); expect(ok.certificat.corrections[0].avant.numero).toBe('N1');
    expect(ok.equipement.data.statut).toBe('Non conforme');
    // forçage : état calculé refusé, motif obligatoire ; maintenu après lecture ; levée
    await expect(demo.forcerEtat({ collection: 'controles', code: 'R-02', etat: 'Non conforme', motif: 'motif valable' })).rejects.toThrow(/déjà/);
    await expect(demo.forcerEtat({ collection: 'controles', code: 'R-02', etat: 'Contrôle expiré' })).rejects.toThrow(/motif du forçage/);
    const f = await demo.forcerEtat({ collection: 'controles', code: 'R-02', etat: 'Contrôle expiré', motif: 'consigné en attente de pièces' });
    expect(f.equipement.data.statut).toBe('Contrôle expiré');
    expect((await demo.list('controles')).items.find((i) => i.id === 'R-02').data.statut).toBe('Contrôle expiré');
    const h = await demo.certificats('controles', 'R-02');
    expect(h.etat).toBe('Contrôle expiré'); expect(h.etatCalcule).toBe('Non conforme'); expect(h.forcage.motif).toBe('consigné en attente de pièces');
    const lev = await demo.leverForcage({ collection: 'controles', code: 'R-02' });
    expect(lev.equipement.data.statut).toBe('Non conforme'); expect(lev.equipement.data.forcage).toBeUndefined();
    await expect(demo.leverForcage({ collection: 'controles', code: 'R-02' })).rejects.toThrow(/Aucun forçage/);
    // annulation : retour à la situation d'avant, certificat conservé et marqué
    const an = await demo.annulerCertificat(id, { motif: 'mauvais équipement' });
    expect(an.certificat.annule).toBe(true); expect(an.equipement.data.dernierCertificat).toBeUndefined();
    expect(an.equipement.data.statut).toBe('À contrôler');
    expect((await demo.certificats('controles', 'R-02')).certificats).toHaveLength(1);
    await expect(demo.annulerCertificat(id, { motif: 'encore une fois' })).rejects.toThrow(/déjà annulé/);
  });
});
