// Logo et police de l'application. Lecture publique (écran de connexion), écriture réservée au super administrateur.
// La police peut être : une police intégrée, n'importe quelle police système (nom libre), ou une police ajoutée (fichier envoyé).
import express from 'express';
import { q, audit } from './db.js';
import { config } from './config.js';
import { authRequired, superAdminRequired, mustNotChangePw } from './auth.js';

const PREFIXE = 'data:image/png;base64,';
const logoValide = (l) => typeof l === 'string' && l.length <= 700000 && l.startsWith(PREFIXE)
  && /^[A-Za-z0-9+/]+={0,2}$/.test(l.slice(PREFIXE.length)) && l.slice(PREFIXE.length).startsWith('iVBORw0KGgo');

// Nom de police : lettres (toutes langues), chiffres, espace . _ + - ; ni guillemet, ni antislash, ni point-virgule (injection CSS impossible)
export const nomPoliceValide = (n) => typeof n === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,59}$/u.test(n) && n === n.trim();

// Charte des exports Excel : null = charte SETRAM d'origine
const COULEURS = ['principal', 'bordure', 'alterne', 'soustitre'];
const texte = (t, max) => typeof t === 'string' && t.length <= max && !/[\u0000-\u001f]/.test(t);
function charteValide(c) {
  if (c === null) return true;
  if (typeof c !== 'object' || Array.isArray(c)) return false;
  return Object.entries(c).every(([k, v]) => (COULEURS.includes(k) ? /^#[0-9a-fA-F]{6}$/.test(v)
    : k === 'reference' ? texte(v, 120) : k === 'suffixe' ? texte(v, 60)
      : k === 'orientation' ? v === 'portrait' || v === 'landscape' : k === 'date' && typeof v === 'boolean'));
}

const MAX_POLICE = 3 * 1024 * 1024;
// Format reconnu au contenu du fichier (pas à son extension)
export function formatPolice(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  const sig = buf.subarray(0, 4).toString('latin1');
  if (sig === 'wOF2') return { format: 'woff2', mime: 'font/woff2' };
  if (sig === 'wOFF') return { format: 'woff', mime: 'font/woff' };
  if (sig === 'OTTO') return { format: 'opentype', mime: 'font/otf' };
  if (sig === '\u0000\u0001\u0000\u0000' || sig === 'true') return { format: 'truetype', mime: 'font/ttf' };
  return null;
}
const MIMES = { woff2: 'font/woff2', woff: 'font/woff', opentype: 'font/otf', truetype: 'font/ttf' };

export const personnalisationRouter = express.Router();

personnalisationRouter.get('/', async (req, res, next) => {
  try {
    const { rows } = await q('SELECT logo, police, excel, modele_nom FROM personnalisation WHERE id = 1');
    const p = await q('SELECT id, nom, format, taille FROM polices_perso ORDER BY lower(nom)');
    res.json({ logo: rows[0]?.logo || null, police: rows[0]?.police || null, excel: rows[0]?.excel || null, modele: rows[0]?.modele_nom || null, polices: p.rows, demo: !!config.demo });
  } catch (e) { next(e); }
});

personnalisationRouter.put('/', authRequired, superAdminRequired, mustNotChangePw, async (req, res, next) => {
  // démonstration publique : rien n'est modifié pour les autres visiteurs
  if (config.demo) return res.status(403).json({ error: 'Désactivé dans la version de démonstration.' });
  const { logo = null, police = null } = req.body || {};
  if (logo !== null && !logoValide(logo)) return res.status(400).json({ error: 'Logo invalide ou trop volumineux (image PNG attendue).' });
  if (police !== null && !nomPoliceValide(police)) return res.status(400).json({ error: 'Nom de police invalide (lettres, chiffres, espaces, . _ + - ; 60 caractères maximum).' });
  const { excel } = req.body || {};
  if (excel !== undefined && !charteValide(excel)) return res.status(400).json({ error: 'Charte Excel invalide.' });
  try {
    await q(`INSERT INTO personnalisation (id, logo, police, updated_by) VALUES (1, $1, $2, $3)
             ON CONFLICT (id) DO UPDATE SET logo = $1, police = $2, updated_by = $3, updated_at = now()`, [logo, police, req.user.id]);
    await audit(req, 'personnalisation', { detail: { police, logo: logo ? 'personnalisé' : 'origine' } });
    // « excel » absent de la demande : la charte enregistrée est conservée
    if (excel !== undefined) await q('UPDATE personnalisation SET excel = $1 WHERE id = 1', [excel === null ? null : JSON.stringify(excel)]);
    const c = await q('SELECT excel FROM personnalisation WHERE id = 1');
    res.json({ logo, police, excel: c.rows[0]?.excel || null, demo: false });
  } catch (e) { next(e); }
});

// Fichier d'une police ajoutée (public : nécessaire dès l'écran de connexion)
personnalisationRouter.get('/polices/:id/fichier', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(404).end();
    const { rows } = await q('SELECT format, data FROM polices_perso WHERE id = $1', [id]);
    if (!rows[0]) return res.status(404).end();
    res.set('Content-Type', MIMES[rows[0].format]).set('Cache-Control', 'public, max-age=86400').send(Buffer.from(rows[0].data));
  } catch (e) { next(e); }
});

// Ajout d'une police : corps binaire brut (woff2, woff, ttf, otf), nom dans ?nom=
personnalisationRouter.post('/polices', authRequired, superAdminRequired, mustNotChangePw,
  express.raw({ type: () => true, limit: MAX_POLICE }), async (req, res, next) => {
    if (config.demo) return res.status(403).json({ error: 'Désactivé dans la version de démonstration.' });
    const nom = typeof req.query.nom === 'string' ? req.query.nom.trim() : '';
    if (!nomPoliceValide(nom)) return res.status(400).json({ error: 'Nom de police invalide (lettres, chiffres, espaces, . _ + - ; 60 caractères maximum).' });
    const f = formatPolice(req.body);
    if (!f) return res.status(400).json({ error: 'Fichier de police non reconnu (formats acceptés : WOFF2, WOFF, TTF, OTF).' });
    try {
      const r = await q(`INSERT INTO polices_perso (nom, format, data, taille, created_by) VALUES ($1,$2,$3,$4,$5)
                         ON CONFLICT (nom) DO NOTHING RETURNING id, nom, format, taille`, [nom, f.format, req.body, req.body.length, req.user.id]);
      if (!r.rows[0]) return res.status(409).json({ error: 'Une police portant ce nom existe déjà.' });
      await audit(req, 'police.ajout', { detail: { nom, format: f.format, taille: req.body.length } });
      res.status(201).json({ police: r.rows[0] });
    } catch (e) { next(e); }
  });

personnalisationRouter.delete('/polices/:id', authRequired, superAdminRequired, mustNotChangePw, async (req, res, next) => {
  if (config.demo) return res.status(403).json({ error: 'Désactivé dans la version de démonstration.' });
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(404).json({ error: 'Police introuvable.' });
    const r = await q('DELETE FROM polices_perso WHERE id = $1 RETURNING nom', [id]);
    if (!r.rows[0]) return res.status(404).json({ error: 'Police introuvable.' });
    // si c'était la police active, retour à la police d'origine
    await q('UPDATE personnalisation SET police = NULL, updated_at = now() WHERE id = 1 AND police = $1', [r.rows[0].nom]);
    await audit(req, 'police.suppression', { detail: { nom: r.rows[0].nom } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Modèle .xlsx des exports : lu par les comptes connectés, géré par le super administrateur
personnalisationRouter.get('/modele', authRequired, async (req, res, next) => {
  try {
    const { rows } = await q('SELECT modele FROM personnalisation WHERE id = 1');
    if (!rows[0]?.modele) return res.status(404).end();
    res.set('Content-Type', 'application/octet-stream').send(Buffer.from(rows[0].modele));
  } catch (e) { next(e); }
});
const enregistrerModele = async (req, data, nom) => {
  await q(`INSERT INTO personnalisation (id, modele, modele_nom, updated_by) VALUES (1, $1, $2, $3)
           ON CONFLICT (id) DO UPDATE SET modele = $1, modele_nom = $2, updated_by = $3, updated_at = now()`, [data, nom, req.user.id]);
  await audit(req, 'modele_excel.' + (data ? 'ajout' : 'suppression'), { detail: { nom } });
};
personnalisationRouter.post('/modele', authRequired, superAdminRequired, mustNotChangePw,
  express.raw({ type: () => true, limit: 1024 * 1024 }), async (req, res, next) => {
    if (config.demo) return res.status(403).json({ error: 'Désactivé dans la version de démonstration.' });
    const b = req.body;
    const nom = String(req.query.nom || 'modele.xlsx').slice(0, 100);
    if (!Buffer.isBuffer(b) || !b.subarray(0, 2).equals(Buffer.from('PK')) || !b.includes('xl/workbook.xml') || b.includes('vbaProject')) {
      return res.status(400).json({ error: 'Fichier .xlsx attendu (sans macros).' });
    }
    try { await enregistrerModele(req, b, nom); res.status(201).json({ modele: nom }); } catch (e) { next(e); }
  });
personnalisationRouter.delete('/modele', authRequired, superAdminRequired, mustNotChangePw, async (req, res, next) => {
  if (config.demo) return res.status(403).json({ error: 'Désactivé dans la version de démonstration.' });
  try { await enregistrerModele(req, null, null); res.json({ ok: true }); } catch (e) { next(e); }
});
