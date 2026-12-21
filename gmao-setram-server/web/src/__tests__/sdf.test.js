import { describe, it, expect } from 'vitest';
import { joursInclus, dureeTraitement, dureeEcheance, reactivite, enRetard, indicateursSdf, pourcent, controleSdf, dateValide } from '../../../server/src/sdf-core.js';

const A = (code, o = {}) => ({ code, unit: 'Alger', dateRapport: '2026-03-01', ingenieur: 'Ing', ingenieurId: 'u1', probleme: 'Fuite', actionProposee: 'Joint', responsable: 'Chef',
  dateAction: '2026-03-02', echeance: '2026-03-12', etat: 'En cours', ...o });

describe('Sûreté de fonctionnement : durées et indicateurs', () => {
  it('jours calendaires, jour de départ compté (même jour = 1 jour)', () => {
    expect(joursInclus('2026-03-02', '2026-03-02')).toBe(1);
    expect(joursInclus('2026-03-02', '2026-03-12')).toBe(11);
    expect(joursInclus('2026-02-27', '2026-03-02')).toBe(4);                  // fin de mois
    expect(joursInclus('2026-03-12', '2026-03-02')).toBeNull();                // fin avant début
    expect(joursInclus('', '2026-03-02')).toBeNull();
    expect(dateValide('2026-02-30')).toBe(false); expect(dateValide('2026-02-28')).toBe(true);
  });

  it('durée de traitement (clôturées), durée d\'échéance et réactivité', () => {
    const ouverte = A('A1');
    const dans = A('A2', { etat: 'Clôturée', dateCloture: '2026-03-06' });      // traitée en 5 j pour 11 j d'échéance
    const hors = A('A3', { etat: 'Clôturée', dateCloture: '2026-03-23' });      // 22 j pour 11 j
    expect(dureeTraitement(ouverte)).toBeNull(); expect(reactivite(ouverte)).toBeNull();
    expect(dureeEcheance(ouverte)).toBe(11);
    expect(dureeTraitement(dans)).toBe(5); expect(reactivite(dans)).toBeCloseTo(11 / 5);
    expect(dureeTraitement(hors)).toBe(22); expect(reactivite(hors)).toBeCloseTo(0.5);
  });

  it('les trois indicateurs sur un jeu d\'actions', () => {
    const l = [A('A1'), A('A2', { etat: 'Clôturée', dateCloture: '2026-03-06' }), A('A3', { etat: 'Clôturée', dateCloture: '2026-03-23' }), A('A4', { echeance: '2026-03-05' })];
    const i = indicateursSdf(l, '2026-04-01');
    expect(i).toMatchObject({ total: 4, cloturees: 2, enCours: 2, enRetard: 2, totalTraitement: 27 });
    expect(i.tauxCloture).toBeCloseTo(0.5);                                    // 1. clôturées / totales
    expect(i.parAction.A2.part).toBeCloseTo(5 / 27); expect(i.parAction.A3.part).toBeCloseTo(22 / 27);   // 2. durée de l'action / durée totale
    expect(i.parAction.A1.part).toBeNull();                                    // action en cours : pas encore de durée
    expect(i.parAction.A2.part + i.parAction.A3.part).toBeCloseTo(1);
    expect(i.reactiviteGlobale).toBeCloseTo(22 / 27);                          // 3. Σ échéances / Σ traitements (clôturées)
    expect(i.dureeMoyenne).toBeCloseTo(13.5);
    expect(enRetard(l[3], '2026-03-05')).toBe(false); expect(enRetard(l[3], '2026-03-06')).toBe(true);
    expect(pourcent(0.5)).toBe('50 %'); expect(pourcent(5 / 27, 1)).toBe('18,5 %'); expect(pourcent(null)).toBe('—');
  });

  it('sans action ou sans action clôturée : pas de division par zéro', () => {
    expect(indicateursSdf([])).toMatchObject({ total: 0, tauxCloture: null, reactiviteGlobale: null, dureeMoyenne: null });
    const i = indicateursSdf([A('A1')]);
    expect(i.tauxCloture).toBe(0); expect(i.reactiviteGlobale).toBeNull(); expect(i.parAction.A1.part).toBeNull();
  });

  it('contrôle d\'une fiche : description, dates, clôture, champs figés', () => {
    const u = { id: 'u1' };
    expect(controleSdf(u, null, A('A1'))).toBeNull();
    expect(controleSdf(u, null, A('A1', { probleme: ' ' }))).toMatch(/problème/);
    expect(controleSdf(u, null, A('A1', { actionProposee: '' }))).toMatch(/action proposée/);
    expect(controleSdf(u, null, A('A1', { responsable: '' }))).toMatch(/responsable/);
    expect(controleSdf(u, null, A('A1', { echeance: '' }))).toMatch(/échéance/);
    expect(controleSdf(u, null, A('A1', { echeance: '2026-03-01' }))).toMatch(/précéder/);
    expect(controleSdf(u, null, A('A1', { etat: 'Clôturée' }))).toMatch(/clôture/);                       // sans date
    expect(controleSdf(u, null, A('A1', { etat: 'Clôturée', dateCloture: '2026-03-10' }))).toMatch(/démarre/);   // création directement clôturée
    expect(controleSdf({ id: 'u2' }, null, A('A1'))).toMatch(/utilisateur connecté/);
    const cur = A('A1');
    expect(controleSdf(u, cur, { ...cur, etat: 'Clôturée', dateCloture: '2026-03-10' })).toBeNull();
    expect(controleSdf(u, cur, { ...cur, etat: 'Clôturée', dateCloture: '2026-03-01' })).toMatch(/précéder/);
    expect(controleSdf(u, cur, { ...cur, dateCloture: '2026-03-10' })).toMatch(/pas de date de clôture/);
    expect(controleSdf(u, cur, { ...cur, unit: 'Oran' })).toMatch(/ne se modifie pas/);
    expect(controleSdf(u, cur, null)).toBeNull();
  });
});
