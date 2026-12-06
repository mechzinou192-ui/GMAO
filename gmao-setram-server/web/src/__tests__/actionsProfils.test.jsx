import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../api.js', () => ({ api: { users: vi.fn(async () => ({ users: [] })) } }));
import { EditeurProfils } from '../pages/Administration.jsx';
import { controleProfil, definirProfilsPersonnalises, catalogue, peutFaire, actionPermise, normaliserActions } from '../../../server/src/profils-core.js';

afterEach(() => { cleanup(); definirProfilsPersonnalises([]); });

const chargé = { role: 'Chargé système' };

describe('droits créer / modifier / supprimer par module, décidés par le super administrateur', () => {
  it('sans réglage : comportement inchangé (toutes les actions)', () => {
    expect(peutFaire(chargé, 2, 'supprimer')).toBe(true);
    expect(controleProfil(chargé, 'bts', { code: 'OT1' }, null)).toBeNull();
    expect(controleProfil(chargé, 'equipements', null, { code: 'E1' })).toBeNull();
  });

  it('profil de base restreint : suppression d\'OT et création d\'équipement refusées, le reste permis', () => {
    definirProfilsPersonnalises([{ nom: 'Chargé système', surcharge: true, actions: { 2: ['creer', 'modifier'], 0: ['modifier'] } }]);
    expect(catalogue()['Chargé système'].cloture).toBe(true);                     // le reste du profil est conservé
    expect(controleProfil(chargé, 'bts', { code: 'OT1' }, null)).toMatch(/suppression non autorisée/);
    expect(controleProfil(chargé, 'bts', null, { code: 'OT2' })).toBeNull();
    expect(controleProfil(chargé, 'bts', { code: 'OT1' }, { code: 'OT1', x: 1 })).toBeNull();
    expect(controleProfil(chargé, 'equipements', null, { code: 'E1' })).toMatch(/création non autorisée.*Arborescence/);
    expect(controleProfil(chargé, 'equipements', { code: 'E1' }, { code: 'E1', nom: 'n' })).toBeNull();
    expect(peutFaire(chargé, 0, 'creer')).toBe(false);
    expect(peutFaire({ superAdmin: true }, 0, 'creer')).toBe(true);
  });

  it('collection écrite par deux modules (DS : stock ou OT) : permise si l\'un des modules du profil l\'autorise', () => {
    definirProfilsPersonnalises([{ nom: 'Gestionnaire de stock', surcharge: true, actions: { 4: ['modifier'] } }]);
    expect(actionPermise({ role: 'Gestionnaire de stock' }, 'dss', 'creer')).toBe(false);
    expect(actionPermise({ role: 'Gestionnaire de stock' }, 'pieces', 'modifier')).toBe(true);
  });

  it('profil personnalisé « lecture seule » sur un module', () => {
    definirProfilsPersonnalises([{ nom: 'Coordinateur', volets: [4, 5], actions: { 5: [] } }]);
    const u = { role: 'Coordinateur' };
    expect(controleProfil(u, 'intervenants', { id: 1 }, { id: 1, nom: 'x' })).toMatch(/modification non autorisée.*personnel/);
    expect(controleProfil(u, 'pieces', null, { code: 'P-1' })).toBeNull();
  });

  it('normalisation : tout coché = pas de restriction ; valeurs invalides ignorées', () => {
    expect(normaliserActions({ 2: ['creer', 'modifier', 'supprimer'] })).toBeUndefined();
    expect(normaliserActions({ 2: ['creer', 'x'], 6: [], 99: [] })).toEqual({ 2: ['creer'] });
  });

  it('écran Profils : décocher « Supprimer » pour les OT enregistre la restriction du profil de base', () => {
    let liste = [];
    const set = (f) => { liste = typeof f === 'function' ? f(liste) : f; };
    render(<EditeurProfils profilsPerso={[]} setProfilsPerso={set} />);
    fireEvent.click(screen.getByText('Chargé système'));
    fireEvent.click(screen.getByLabelText('Supprimer — Ordres de Travail (OT)'));
    fireEvent.click(screen.getByText('Enregistrer'));
    expect(liste).toEqual([{ nom: 'Chargé système', surcharge: true, actions: { 2: ['creer', 'modifier'] } }]);
  });
});


describe('OT clôturé : régularisation d\'une tâche « Non OK » (2e justification)', () => {
  const tech = { role: 'Technicien' };
  const cloture = { code: 'OT1', etat: 'Clôturé', taches: [{ lib: 'Graisser', res: 'OK' }, { lib: 'Serrer', res: 'NOK', com: 'vis cassée', di: 'DI1' }] };
  const regul = (com = 'vis remplacée (DI1 traitée)') => ({ ...cloture, taches: [cloture.taches[0], { ...cloture.taches[1], regul: { com, par: 'Karim', le: '2026-12-04 10:00' } }] });

  it('un chargé peut régulariser une tâche Non OK avec une justification', () => {
    expect(controleProfil(chargé, 'bts', cloture, regul())).toBeNull();
  });
  it('justification obligatoire', () => {
    expect(controleProfil(chargé, 'bts', cloture, regul('  '))).toMatch(/Justification obligatoire/);
  });
  it('on ne régularise pas une tâche déjà OK, ni on ne change autre chose', () => {
    const surOK = { ...cloture, taches: [{ ...cloture.taches[0], regul: { com: 'x' } }, cloture.taches[1]] };
    expect(controleProfil(chargé, 'bts', cloture, surOK)).toMatch(/Non OK/);
    const trafique = { ...regul(), taches: [cloture.taches[0], { ...regul().taches[1], com: 'autre commentaire' }] };
    expect(controleProfil(chargé, 'bts', cloture, trafique)).toMatch(/Seule la régularisation/);
    expect(controleProfil(chargé, 'bts', cloture, { ...cloture, taches: [cloture.taches[0]] })).toMatch(/ne peut plus être modifié/);
  });
  it('le technicien ne peut pas modifier un OT clôturé', () => {
    expect(controleProfil(tech, 'bts', cloture, regul())).toMatch(/ne permet pas de régulariser/);
    expect(controleProfil(tech, 'bts', cloture, { ...cloture, etat: 'Clôturé', x: 1 })).toMatch(/clôturé ne peut plus être modifié/);
  });
});

describe('une tâche « Non OK » bloque la clôture ; elle se régularise avant (OT en cours)', () => {
  const tech = { role: 'Technicien' };
  const enCours = { code: 'OT2', etat: 'À clôturer', taches: [{ lib: 'Graisser', res: 'OK' }, { lib: 'Serrer', res: 'NOK', com: 'vis cassée', creerDI: false }] };
  const regulee = { ...enCours, taches: [enCours.taches[0], { ...enCours.taches[1], regul: { com: 'vis remplacée', par: 'Karim', le: '2026-12-04 10:00' } }] };

  it('clôture refusée tant qu\'il reste une tâche Non OK', () => {
    expect(controleProfil(chargé, 'bts', enCours, { ...enCours, etat: 'Clôturé' })).toMatch(/Clôture impossible : 1 tâche\(s\) « Non OK »/);
  });
  it('clôture permise une fois la tâche régularisée (même sans DI), ou si tout est OK', () => {
    expect(controleProfil(chargé, 'bts', enCours, { ...regulee, etat: 'Clôturé' })).toBeNull();
    const sansNok = { ...enCours, taches: [{ lib: 'Graisser', res: 'OK' }, { lib: 'Serrer', res: null }] };      // aucun Non OK enregistré
    const toutOK = { ...sansNok, taches: sansNok.taches.map((t) => ({ ...t, res: 'OK' })) };
    expect(controleProfil(chargé, 'bts', sansNok, { ...toutOK, etat: 'Clôturé' })).toBeNull();
  });
  it('une tâche Non OK enregistrée ne repasse pas OK sans régularisation (ni en la décochant)', () => {
    const flip = { ...enCours, taches: [enCours.taches[0], { ...enCours.taches[1], res: 'OK' }] };
    expect(controleProfil(chargé, 'bts', enCours, flip)).toMatch(/par une régularisation avec justification/);
    const decoche = { ...enCours, taches: [enCours.taches[0], { ...enCours.taches[1], res: null }] };
    expect(controleProfil(chargé, 'bts', enCours, decoche)).toMatch(/par une régularisation/);
  });
  it('régularisation d\'un OT en cours : le chargé oui (justification obligatoire), le technicien non', () => {
    expect(controleProfil(chargé, 'bts', enCours, regulee)).toBeNull();
    expect(controleProfil(chargé, 'bts', enCours, { ...regulee, taches: [enCours.taches[0], { ...regulee.taches[1], regul: { com: ' ' } }] })).toMatch(/Justification obligatoire/);
    expect(controleProfil(tech, 'bts', enCours, regulee)).toMatch(/ne permet pas de régulariser/);
  });
  it('le technicien peut toujours enregistrer ses constats Non OK et terminer sa saisie', () => {
    expect(controleProfil(tech, 'bts', { ...enCours, etat: 'En cours', taches: [{ lib: 'Graisser', res: null }, { lib: 'Serrer', res: null }] }, { ...enCours, etat: 'À clôturer' })).toBeNull();
  });
});
