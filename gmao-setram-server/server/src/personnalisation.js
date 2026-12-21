// Logo et police de l'application. Lecture publique (écran de connexion), écriture réservée au super administrateur.
import express from 'express';
import { q, audit } from './db.js';
import { config } from './config.js';
import { authRequired, superAdminRequired, mustNotChangePw } from './auth.js';

const POLICES = ['Montserrat', 'Poppins', 'Roboto', 'Arial'];
const PREFIXE = 'data:image/png;base64,';
const logoValide = (l) => typeof l === 'string' && l.length <= 700000 && l.startsWith(PREFIXE)
  && /^[A-Za-z0-9+/]+={0,2}$/.test(l.slice(PREFIXE.length)) && l.slice(PREFIXE.length).startsWith('iVBORw0KGgo');

export const personnalisationRouter = express.Router();

personnalisationRouter.get('/', async (req, res, next) => {
  try {
    const { rows } = await q('SELECT logo, police FROM personnalisation WHERE id = 1');
    res.json({ logo: rows[0]?.logo || null, police: rows[0]?.police || null, demo: !!config.demo });
  } catch (e) { next(e); }
});

personnalisationRouter.put('/', authRequired, superAdminRequired, mustNotChangePw, async (req, res, next) => {
  // démonstration publique : rien n'est modifié pour les autres visiteurs
  if (config.demo) return res.status(403).json({ error: 'Désactivé dans la version de démonstration.' });
  const { logo = null, police = null } = req.body || {};
  if (logo !== null && !logoValide(logo)) return res.status(400).json({ error: 'Logo invalide ou trop volumineux (image PNG attendue).' });
  if (police !== null && !POLICES.includes(police)) return res.status(400).json({ error: 'Police inconnue.' });
  try {
    await q(`INSERT INTO personnalisation (id, logo, police, updated_by) VALUES (1, $1, $2, $3)
             ON CONFLICT (id) DO UPDATE SET logo = $1, police = $2, updated_by = $3, updated_at = now()`, [logo, police, req.user.id]);
    await audit(req, 'personnalisation', { detail: { police, logo: logo ? 'personnalisé' : 'origine' } });
    res.json({ logo, police, demo: false });
  } catch (e) { next(e); }
});
