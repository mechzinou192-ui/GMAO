import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('../api.js', () => ({
  api: {
    me: vi.fn(), login: vi.fn(), logout: vi.fn(), changePassword: vi.fn(),
    list: vi.fn(async () => ({ items: [], serverTime: '2026-10-04T10:00:00Z' })),
    save: vi.fn(async () => ({ version: 1 })), remove: vi.fn(), bulkImport: vi.fn(async () => ({ imported: 0 })),
    users: vi.fn(async () => ({ users: [] })), createUser: vi.fn(async () => ({ user: {} })), updateUser: vi.fn(), deleteUser: vi.fn(),
  },
}));
import { api } from '../api.js';
import App from '../App.jsx';

const SA = { id: 'admin', nom: 'Super Administrateur', role: 'Super Admin', superAdmin: true, mustChangePw: false, droits: {} };
beforeEach(() => { cleanup(); vi.clearAllMocks(); window.HTMLElement.prototype.scrollIntoView = vi.fn(); });

async function openNewUser() {
  api.me.mockResolvedValue({ user: SA });
  render(<App />);
  fireEvent.click(await screen.findByText('Administration', { selector: 'nav button' }));
  fireEvent.click(await screen.findByText('+ Nouvel utilisateur'));
  const [nom, ident, pw] = await waitFor(() => [screen.getByLabelText(/^Nom complet/), screen.getByLabelText(/^Identifiant/), screen.getByLabelText(/^Mot de passe/)]);
  return { nom, ident, pw };
}

describe('Création de compte', () => {
  it('mot de passe trop court : message visible, rien envoyé', async () => {
    const { nom, ident, pw } = await openNewUser();
    fireEvent.change(nom, { target: { value: 'Karim Belaïd' } });
    fireEvent.change(ident, { target: { value: 'k.belaid' } });
    fireEvent.change(pw, { target: { value: '1234' } });
    fireEvent.click(screen.getByText('Enregistrer'));
    await screen.findByText(/⚠ Mot de passe : 10 caractères minimum/);
    expect(api.createUser).not.toHaveBeenCalled();
  });

  it('identifiant avec espace/accent/majuscule : normalisé automatiquement', async () => {
    const { nom, ident, pw } = await openNewUser();
    fireEvent.change(nom, { target: { value: 'Karim Belaïd' } });
    fireEvent.change(ident, { target: { value: 'Karim Belaïd' } });
    await screen.findByText('karim.belaid');
    fireEvent.change(pw, { target: { value: 'Technicien2026' } });
    fireEvent.click(screen.getByText('Enregistrer'));
    await waitFor(() => expect(api.createUser).toHaveBeenCalled());
    expect(api.createUser.mock.calls[0][0]).toMatchObject({ id: 'karim.belaid', nom: 'Karim Belaïd', password: 'Technicien2026' });
  });

  it('erreur du serveur affichée clairement', async () => {
    api.createUser.mockRejectedValueOnce(new Error('Cet identifiant existe déjà.'));
    const { nom, ident, pw } = await openNewUser();
    fireEvent.change(nom, { target: { value: 'Test' } });
    fireEvent.change(ident, { target: { value: 'admin' } });
    fireEvent.change(pw, { target: { value: 'Technicien2026' } });
    fireEvent.click(screen.getByText('Enregistrer'));
    await screen.findByText(/Cet identifiant existe déjà/);
  });
});

const caseUnite = (u) => screen.getAllByText(u, { selector: 'b' }).map((b) => b.closest('label')).find((l) => l && l.querySelector('input[type=checkbox]'));

describe('Profils et délégation', () => {
  it('le profil fixe les volets ; l’administrateur UO a tous les systèmes et reçoit la main sur les comptes', async () => {
    const { nom, ident, pw } = await openNewUser();
    fireEvent.change(nom, { target: { value: 'Admin Oran' } });
    fireEvent.change(ident, { target: { value: 'admin.oran' } });
    fireEvent.change(pw, { target: { value: 'Provisoire2026' } });
    fireEvent.click(caseUnite('Oran'));
    fireEvent.change(screen.getByLabelText('Profil'), { target: { value: 'Administrateur UO' } });
    expect(screen.getByText(/Tous les droits métier de son unité/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('donner-la-main').closest('label'));
    fireEvent.change(screen.getByLabelText(/^E-mail/), { target: { value: 'admin.oran@setram.dz' } });
    fireEvent.click(screen.getByText('Enregistrer'));
    await waitFor(() => expect(api.createUser).toHaveBeenCalled());
    expect(api.createUser.mock.calls[0][0]).toMatchObject({ id: 'admin.oran', role: 'Administrateur UO', gestionComptes: true, email: 'admin.oran@setram.dz',
      droits: { Oran: { systems: ['*'], volets: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] } } });
  });

  it('technicien : un seul volet (OT) ; l’expert DG reçoit toutes les unités', async () => {
    const { nom, ident, pw } = await openNewUser();
    fireEvent.change(nom, { target: { value: 'Tech' } }); fireEvent.change(ident, { target: { value: 'tech.x' } }); fireEvent.change(pw, { target: { value: 'Provisoire2026' } });
    fireEvent.click(caseUnite('Alger'));
    fireEvent.change(screen.getByLabelText('Profil'), { target: { value: 'Expert DG' } });
    fireEvent.change(screen.getByLabelText('Profil'), { target: { value: 'Technicien' } });
    fireEvent.click(screen.getByText('Enregistrer'));
    await waitFor(() => expect(api.createUser).toHaveBeenCalled());
    const d = api.createUser.mock.calls[0][0].droits;
    expect(Object.keys(d).length).toBe(7);                                   // l'expert DG avait étendu à toutes les unités
    expect(Object.values(d).every((g) => g.volets.length === 1 && g.volets[0] === 2)).toBe(true);
  });
});

describe('Recherche dans la liste des utilisateurs', () => {
  it('filtre la liste en tapant, par profil et par état, avec compteur et effacement', async () => {
    const mk = (id, nom, role, actif = true) => ({ id, nom, role, actif, superAdmin: false, droits: { Alger: { systems: ['CFO'], volets: [1] } } });
    api.users.mockResolvedValue({ users: [mk('a.benali', 'Amine Benali', 'Technicien'), mk('k.said', 'Karim Saïd', 'Technicien', false), mk('y.hamidi', 'Yasmine Hamidi', 'Responsable système')] });
    api.me.mockResolvedValue({ user: SA });
    render(<App />);
    fireEvent.click(await screen.findByText('Administration', { selector: 'nav button' }));
    await screen.findByText('Amine Benali');
    expect((await screen.findByTestId('compteur-utilisateurs')).textContent).toBe('3 utilisateurs');
    fireEvent.change(screen.getByLabelText('Rechercher un utilisateur'), { target: { value: 'said' } });
    expect(screen.queryByText('Amine Benali')).toBeNull(); expect(screen.getByText('Karim Saïd')).toBeTruthy();
    expect(screen.getByTestId('compteur-utilisateurs').textContent).toBe('1 sur 3 utilisateurs');
    fireEvent.change(screen.getByLabelText('Rechercher un utilisateur'), { target: { value: 'zzz' } });
    expect(screen.getByTestId('aucun-utilisateur')).toBeTruthy();
    fireEvent.click(screen.getByText('Effacer les filtres'));
    expect(screen.getByText('Amine Benali')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filtrer par profil'), { target: { value: 'Technicien' } });
    fireEvent.change(screen.getByLabelText('Filtrer par état'), { target: { value: 'actifs' } });
    expect(screen.getByText('Amine Benali')).toBeTruthy(); expect(screen.queryByText('Karim Saïd')).toBeNull(); expect(screen.queryByText('Yasmine Hamidi')).toBeNull();
  });
});
