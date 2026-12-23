import { Router } from 'express';
import { q } from './db.js';

// Liste des comptes actifs (identifiant, nom, profil) pour les listes déroulantes du suivi des contrats et cahiers des charges
// (créateur, destinataires). Réservé au super administrateur et aux comptes ayant le volet 9 (sûreté de fonctionnement), 10 ou 11 sur une unité.
export const annuaireRouter = Router();   // monté derrière authRequired + mustNotChangePw
annuaireRouter.get('/', async (req, res, next) => {
  const u = req.user;
  const ok = u.super_admin || Object.values(u.droits || {}).some((g) => Array.isArray(g?.volets) && (g.volets.includes(9) || g.volets.includes(10) || g.volets.includes(11)));
  if (!ok) return res.status(403).json({ error: 'Accès réservé à la sûreté de fonctionnement et au suivi des contrats et cahiers des charges.' });
  try {
    const { rows } = await q('SELECT id, nom, role FROM users WHERE actif ORDER BY nom, id');
    res.json({ users: rows.map((r) => ({ id: r.id, nom: r.nom || r.id, role: r.role })) });
  } catch (e) { next(e); }
});
