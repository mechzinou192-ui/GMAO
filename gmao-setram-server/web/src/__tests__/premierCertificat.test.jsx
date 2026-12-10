import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('../api.js', () => ({ api: { uploadCertificat: vi.fn(), deleteFile: vi.fn() } }));
import { api } from '../api.js';
import { CtrlForm, MesureForm } from '../pages/Arborescence.jsx';
import { PERIODICITES, prochaineEcheance } from '../lib/controles.js';

const ORGS = [{ nom: 'APAVE', domaines: ['Contrôle réglementaire', 'Étalonnage'] }];
const PDF = () => new File([new Uint8Array(20)], 'cert.pdf', { type: 'application/pdf' });

beforeEach(() => { cleanup(); vi.clearAllMocks(); api.uploadCertificat.mockResolvedValue({ id: 'f1', name: 'cert.pdf', size: 20 }); });

describe('périodicités', () => {
  it('Bisannuelle, Trisannuelle et Quinquennale remplacent Biennale', () => {
    const noms = PERIODICITES.map(([n]) => n);
    expect(noms).toEqual(['Mensuelle', 'Trimestrielle', 'Semestrielle', 'Annuelle', 'Bisannuelle', 'Trisannuelle', 'Quinquennale']);
    expect(prochaineEcheance('2026-03-10', 'Trisannuelle')).toBe('2029-03-10');
    expect(prochaineEcheance('2026-03-10', 'Quinquennale')).toBe('2031-03-10');
  });
});

describe('création : premier certificat obligatoire', () => {
  it('contrôle réglementaire : refuse sans fichier, puis envoie le certificat avec la fiche', async () => {
    const onSubmit = vi.fn();
    const { container } = render(<CtrlForm modal={{ mode: 'add' }} list={[]} organismes={ORGS} equipements={[]} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByPlaceholderText(/Pont roulant/), { target: { value: 'Pont roulant' } });
    fireEvent.change(container.querySelector('select'), { target: { value: 'APAVE' } });
    fireEvent.change(screen.getByLabelText('Date du prochain contrôle'), { target: { value: '2999-01-01' } });
    fireEvent.change(screen.getByLabelText('Numéro du certificat'), { target: { value: 'APV-1' } });
    fireEvent.click(screen.getByText('Ajouter le contrôle'));
    expect(screen.getByRole('alert').textContent).toMatch(/Joignez le fichier/);
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Joindre le fichier du certificat'), { target: { files: [PDF()] } });
    await waitFor(() => expect(screen.getByTestId('fichier-brouillon')).toBeTruthy());
    fireEvent.click(screen.getByText('Ajouter le contrôle'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [fiche, extra] = onSubmit.mock.calls[0];
    expect(fiche.dernierControle).toBeUndefined();
    expect(extra.certificat).toMatchObject({ collection: 'controles', code: 'R-01', numero: 'APV-1', organisme: 'APAVE', dateProchainControle: '2999-01-01', resultat: 'conforme' });
    expect(extra.certificat.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('appareil de mesure : le « Dernier étalonnage » sert de date de réalisation', async () => {
    const onSubmit = vi.fn();
    const { container } = render(<MesureForm modal={{ mode: 'add' }} count={0} organismes={ORGS} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Date du prochain étalonnage'), { target: { value: '2999-01-01' } });
    fireEvent.change(container.querySelectorAll('select')[1], { target: { value: 'APAVE' } });
    fireEvent.change(screen.getByLabelText('Numéro du certificat'), { target: { value: 'ET-9' } });
    fireEvent.change(screen.getByLabelText('Joindre le fichier du certificat'), { target: { files: [PDF()] } });
    await waitFor(() => expect(screen.getByTestId('fichier-brouillon')).toBeTruthy());
    fireEvent.click(screen.getByText("Ajouter l'appareil"));
    const [, extra] = onSubmit.mock.calls[0];
    expect(extra.certificat).toMatchObject({ collection: 'mesures', code: 'M-01', numero: 'ET-9' });
    expect(extra.certificat.dateRealisation).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('modification d\'une fiche existante : pas de bloc certificat', () => {
    render(<CtrlForm modal={{ mode: 'edit', item: { code: 'R-01', nom: 'x', organisme: 'APAVE', periodicite: 'Annuelle', prochainControle: '2999-01-01' } }} list={[]} organismes={ORGS} equipements={[]} onSubmit={() => {}} />);
    expect(screen.queryByTestId('certificat-initial')).toBeNull();
  });
});
