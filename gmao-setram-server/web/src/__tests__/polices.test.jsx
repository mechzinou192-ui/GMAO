import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('../api.js', () => ({
  api: {
    personnalisation: vi.fn(),
    enregistrerPersonnalisation: vi.fn(async (b) => ({ ...b, demo: false })),
    ajouterPolice: vi.fn(async () => ({})),
    supprimerPolice: vi.fn(async () => ({})),
  },
}));
import { api } from '../api.js';
import { Personnalisation } from '../pages/Personnalisation.jsx';
import { chargerMarque, marque, formatDe, nomPoliceValide } from '../marque.js';

beforeEach(() => { cleanup(); vi.clearAllMocks(); document.getElementById('gmao-polices')?.remove(); });

describe('Polices : intégrées, système, libres et ajoutées', () => {
  it('reconnaît le format au contenu et refuse les noms piégés', () => {
    expect(formatDe(new Uint8Array([0x77, 0x4f, 0x46, 0x32, ...new Array(20).fill(0)]))).toBe('woff2');
    expect(formatDe(new Uint8Array(20))).toBeNull();
    expect(nomPoliceValide('Segoe UI')).toBe(true);
    expect(nomPoliceValide('a";}body{x')).toBe(false);
  });

  it('police ajoutée : @font-face injecté, police libre acceptée, envoi au serveur', async () => {
    api.personnalisation.mockResolvedValue({ logo: null, police: 'Ma Police', polices: [{ id: 7, nom: 'Ma Police', format: 'woff2', taille: 40 }], demo: false });
    await chargerMarque();
    expect(marque().police).toBe('Ma Police');
    expect(document.getElementById('gmao-polices').textContent).toContain('/api/personnalisation/polices/7/fichier');
    expect(document.documentElement.style.getPropertyValue('--font')).toContain('Ma Police');

    render(<Personnalisation />);
    // nom libre : une police système non listée
    fireEvent.change(screen.getByLabelText('Autre police (nom exact)'), { target: { value: 'Rockwell' } });
    fireEvent.click(screen.getByText('Utiliser ce nom'));
    await waitFor(() => expect(screen.getByLabelText('Police').value).toBe('Rockwell'));
    fireEvent.click(screen.getByText('Enregistrer'));
    await waitFor(() => expect(api.enregistrerPersonnalisation).toHaveBeenCalledWith({ logo: null, police: 'Rockwell' }));

    // ajout d'un fichier de police
    const f = new File([new Uint8Array([0x77, 0x4f, 0x46, 0x32, ...new Array(20).fill(1)])], 'Ma-Nouvelle_Police.woff2');
    fireEvent.change(screen.getByLabelText('Fichier de police'), { target: { files: [f] } });
    await waitFor(() => expect(screen.getByLabelText('Nom de la police').value).toBe('Ma Nouvelle Police'));
    fireEvent.click(screen.getByText('Ajouter'));
    await waitFor(() => expect(api.ajouterPolice).toHaveBeenCalledWith('Ma Nouvelle Police', expect.anything()));

    // un fichier qui n'est pas une police est refusé avant tout envoi
    api.ajouterPolice.mockClear();
    fireEvent.change(screen.getByLabelText('Fichier de police'), { target: { files: [new File(['bonjour tout le monde'], 'x.ttf')] } });
    fireEvent.change(screen.getByLabelText('Nom de la police'), { target: { value: 'Faux' } });
    fireEvent.click(screen.getByText('Ajouter'));
    expect(await screen.findByText(/non reconnu/)).toBeTruthy();
    expect(api.ajouterPolice).not.toHaveBeenCalled();
  });
});
