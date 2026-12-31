import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';
import { q, audit } from './db.js';
import { canRead, canWrite } from './rights.js';
import { roleRapports, roleSdf, depotDemandeRefuse } from './profils-core.js';
import { detectDocumentOctets } from './fichiers-core.js';
import { trouverNoeud } from './arbre-core.js';
import { COLLECTIONS_CONTROLE, MAX_FICHIERS_PAR_CERTIFICAT, detectCertificatOctets, estCollectionControle } from './controles-core.js';
import { refusEcritureControle } from './controles-droits.js';

export const filesRouter = Router();     // monté derrière authRequired + mustNotChangePw

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_DOC_BYTES = 25 * 1024 * 1024;                  // rapports d'activité (Excel, Word, PDF)
export const MAX_FILE_BYTES = MAX_DOC_BYTES;                     // limite de lecture du corps (la limite par type est vérifiée ensuite)
export const MAX_FILES_PER_RECORD = 12;
const MAX_DOCS_PAR_RAPPORT = 30;
const ATTACHABLE = new Set(['dis', 'bts', 'rapports', 'demandes', 'sdf', 'contrats', 'cahiers', 'certificats', 'pieces', 'equipements', 'planning']);
// Fiches techniques des pièces et des équipements : Word, Excel, PDF ou image, classés par rubrique
export const FICHES = new Set(['pieces', 'equipements']);
export const RUBRIQUES = ['fiche', 'obsolescence', 'remplacante'];
const MAX_PAR_RUBRIQUE = 10;
const DOCUMENTS = new Set(['rapports', 'demandes', 'sdf', 'contrats', 'cahiers', 'planning']);     // Excel / Word / PDF (pas de photos)
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// Le type du fichier est déterminé par son CONTENU (signature), jamais par ce qu'annonce le navigateur.
// Seuls JPEG, PNG et WebP sont acceptés : ni SVG, ni HTML, ni GIF animé, ni exécutable.
export function detectImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  return null;
}

// Documents des rapports : Excel (.xlsx), Word (.docx) ou PDF, reconnus par leur CONTENU. Les fichiers à macros
// (vbaProject.bin) et les anciens formats binaires (.xls / .doc) sont refusés.
export const detectDocument = (buf) => (Buffer.isBuffer(buf) ? detectDocumentOctets(new Uint8Array(buf.buffer, buf.byteOffset, buf.length)) : null);
// Certificats de contrôle / d'étalonnage : PDF, JPEG ou PNG (reconnus par leur contenu), taille limitée par CERTIFICAT_MAX_MO.
// Les fichiers sont déposés AVANT l'enregistrement du certificat (rattachés à l'UUID que le poste a choisi) ; une fois le certificat
// enregistré, ils sont figés (ni ajout, ni suppression) : l'historique ne se modifie pas. Fichiers jamais rattachés : purgés après 24 h.
export const detectCertificat = (buf) => (Buffer.isBuffer(buf) ? detectCertificatOctets(new Uint8Array(buf.buffer, buf.byteOffset, buf.length)) : null);
async function certificatOf(id) {
  const { rows } = await q('SELECT id, collection FROM certificats WHERE id=$1', [id]);
  return rows[0] || null;
}
// Fiche technique : document (Excel, Word, PDF — fichiers à macros et anciens formats refusés) ou image (JPEG, PNG, WebP)
export const detectFiche = (buf) => detectDocument(buf) || detectImage(buf);
const EXT = { 'image/png': 'png', 'image/webp': 'webp', 'image/jpeg': 'jpg', 'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx' };

// Rapport d'activité : seuls l'UO (rôle « uo ») et le super administrateur déposent ou retirent des fichiers,
// et seulement tant que le rapport est en brouillon ou à corriger.
function depotRapportRefuse(user, rec, collection = 'rapports') {
  if (collection === 'demandes') return depotDemandeRefuse(user, rec);
  if (collection === 'planning') return null;                                   // justificatifs des plans : droit d'écriture déjà vérifié
  if (collection === 'contrats' || collection === 'cahiers') return null;        // droit d'écriture du volet 10 déjà vérifié ; le contrat reste modifiable
  if (collection === 'sdf') {
    if (roleSdf(user) !== 'ingenieur' && roleSdf(user) !== 'admin') return 'Seul l\'ingénieur SDF joint les rapports de ses actions.';
    if (rec.data?.etat === 'Clôturée') return 'Action clôturée : fichiers non modifiables (rouvrez l\'action pour les changer).';
    return null;
  }
  const role = roleRapports(user);
  if (role !== 'uo' && role !== 'admin') return 'Seule l\'UO joint les fichiers de son rapport.';
  if (role === 'uo' && !['Brouillon', 'À corriger'].includes(rec.data?.etat)) return 'Rapport entre les mains de la DG : fichiers non modifiables.';
  return null;
}

export const cleanName = (n) => {
  const base = String(n ?? '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').trim().slice(0, 80);
  return base || 'fichier';
};

const fileOnDisk = (f) => path.join(config.filesDir, `${f.id}.${EXT[f.mime] || 'bin'}`);
export const retirerFichierDisque = (f) => fs.rmSync(fileOnDisk(f), { force: true });

// Un nœud supprimé de l'arborescence emporte ses fichiers (sinon un nouveau nœud reprenant son code les retrouverait)
export async function purgerFichiersNoeudsOrphelins(recordId, data) {
  const { rows } = await q("SELECT * FROM files WHERE collection='equipements' AND record_id=$1 AND noeud IS NOT NULL AND NOT deleted", [recordId]);
  for (const f of rows) if (!trouverNoeud(data, f.noeud)) { await q('UPDATE files SET deleted=true WHERE id=$1', [f.id]); retirerFichierDisque(f); }
}

async function recordOf(collection, recordId) {
  const { rows } = await q('SELECT unit, system, data FROM records WHERE collection=$1 AND id=$2 AND NOT deleted', [collection, recordId]);
  return rows[0] || null;
}

// Retrouve le fichier + son enregistrement et vérifie le droit demandé
async function load(req, res, need) {
  const id = req.params.id;
  if (!UUID.test(id)) { res.status(404).json({ error: 'Fichier introuvable.' }); return null; }
  const { rows } = await q('SELECT * FROM files WHERE id=$1 AND NOT deleted', [id]);
  const f = rows[0];
  if (f && f.collection === 'certificats') return loadCertificat(req, res, f, need);
  const rec = f && await recordOf(f.collection, f.record_id);
  if (!f || !rec) { res.status(404).json({ error: 'Fichier introuvable.' }); return null; }
  const ok = need === 'write' ? canWrite(req.user, f.collection, rec.unit, rec.system) : canRead(req.user, f.collection, rec.unit, rec.system);
  if (!ok) { res.status(403).json({ error: "Vous n'avez pas accès à ce fichier." }); return null; }
  if (need === 'write' && DOCUMENTS.has(f.collection)) { const refus = depotRapportRefuse(req.user, rec, f.collection); if (refus) { res.status(403).json({ error: refus }); return null; } }
  return { f, rec };
}

// Fichier de certificat : enregistré -> lisible par qui peut lire l'équipement, jamais modifiable ; pas encore enregistré -> son auteur seul
async function loadCertificat(req, res, f, need) {
  const cert = await certificatOf(f.record_id);
  const parent = cert ? cert.collection : f.parent;
  if (!estCollectionControle(parent)) { res.status(404).json({ error: 'Fichier introuvable.' }); return null; }
  if (cert) {
    if (need === 'write') { res.status(403).json({ error: 'Historique non modifiable : un certificat enregistré ne peut plus être changé.' }); return null; }
    if (!canRead(req.user, parent, '', null)) { res.status(403).json({ error: "Vous n'avez pas accès à ce fichier." }); return null; }
  } else if (f.uploaded_by !== req.user.id) { res.status(403).json({ error: "Vous n'avez pas accès à ce fichier." }); return null; }
  return { f, rec: { unit: '', system: null, data: {} } };
}

const meta = (f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, uploadedBy: f.uploaded_by, createdAt: f.created_at, ...(f.rubrique ? { rubrique: f.rubrique } : {}), ...(f.noeud ? { noeud: f.noeud } : {}) });

// POST /api/files?collection=dis&recordId=DI-ALG-2026-0001&name=photo.jpg   (corps = image brute)
filesRouter.post('/', async (req, res) => {
  const { collection, recordId } = req.query;
  if (!ATTACHABLE.has(collection) || typeof recordId !== 'string' || !recordId) return res.status(400).json({ error: 'Collection ou enregistrement invalide.' });
  const certif = collection === 'certificats';
  let parent = null;
  let rec;
  if (certif) {
    // dépôt AVANT l'enregistrement du certificat : recordId = UUID choisi par le poste, parent = controles | mesures
    parent = String(req.query.parent ?? '');
    if (!estCollectionControle(parent) || !UUID.test(recordId)) return res.status(400).json({ error: 'Certificat invalide : parent (controles ou mesures) et identifiant UUID attendus.' });
    const refus = refusEcritureControle(req.user, parent);
    if (refus) return res.status(403).json({ error: refus });
    if (await certificatOf(recordId)) return res.status(403).json({ error: 'Historique non modifiable : ce certificat est déjà enregistré.' });
    rec = { unit: '', system: null, data: {} };
  } else rec = await recordOf(collection, recordId);
  if (!rec) return res.status(404).json({ error: "Enregistrement introuvable (a-t-il bien été enregistré ?)." });
  if (!certif && !canWrite(req.user, collection, rec.unit, rec.system)) return res.status(403).json({ error: "Vous n'avez pas le droit d'ajouter une pièce jointe ici." });
  const fiche = FICHES.has(collection);
  const rubrique = fiche ? String(req.query.rubrique ?? 'fiche') : null;
  if (fiche && !RUBRIQUES.includes(rubrique)) return res.status(400).json({ error: 'Rubrique invalide (fiche, obsolescence ou remplacante).' });
  // nœud de l'arborescence (sous-équipement ou niveau plus profond) : seulement sous un équipement, et le nœud doit exister
  const noeud = req.query.noeud ? String(req.query.noeud) : null;
  if (noeud && (collection !== 'equipements' || !trouverNoeud(rec.data, noeud))) return res.status(404).json({ error: 'Nœud introuvable dans cet équipement (a-t-il bien été enregistré ?).' });
  const doc = DOCUMENTS.has(collection);
  if (doc) { const refus = depotRapportRefuse(req.user, rec, collection); if (refus) return res.status(403).json({ error: refus }); }
  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) return res.status(400).json({ error: 'Aucun fichier reçu.' });
  const maxOctets = certif ? config.controles.certificatMaxMo * 1024 * 1024 : MAX_IMAGE_BYTES;
  if (fiche && body.length > MAX_DOC_BYTES) return res.status(413).json({ error: 'Fichier trop volumineux (maximum 25 Mo).' });
  if (!doc && !fiche && body.length > maxOctets) return res.status(413).json({ error: certif ? `Fichier trop volumineux (maximum ${config.controles.certificatMaxMo} Mo).` : 'Fichier ou envoi trop volumineux.' });
  const kind = certif ? detectCertificat(body) : fiche ? detectFiche(body) : doc ? detectDocument(body) : detectImage(body);
  if ((collection === 'contrats' || collection === 'cahiers') && kind && !/pdf|wordprocessingml/.test(kind.mime)) return res.status(415).json({ error: 'Format non accepté : le document se joint en Word (.docx) ou PDF.' });
  if (kind?.refus) return res.status(415).json({ error: kind.refus });
  if (!kind) return res.status(415).json({ error: certif ? 'Format non accepté : PDF, JPG ou PNG uniquement.' : fiche ? 'Format non accepté : Word (.docx), Excel (.xlsx), PDF ou image (JPEG, PNG, WebP).' : doc ? 'Format non accepté : Excel (.xlsx), Word (.docx) ou PDF.' : 'Format non accepté : photos JPEG, PNG ou WebP uniquement.' });
  const max = certif ? MAX_FICHIERS_PAR_CERTIFICAT : collection === 'planning' ? 500 : fiche ? MAX_PAR_RUBRIQUE : doc ? MAX_DOCS_PAR_RAPPORT : MAX_FILES_PER_RECORD;
  const n = (await q('SELECT count(*)::int AS n FROM files WHERE collection=$1 AND record_id=$2 AND NOT deleted AND rubrique IS NOT DISTINCT FROM $3 AND noeud IS NOT DISTINCT FROM $4', [collection, recordId, rubrique, noeud])).rows[0].n;
  if (n >= max) return res.status(409).json({ error: `Maximum ${max} pièces jointes par élément.` });

  const id = crypto.randomUUID();
  const f = { id, collection, record_id: recordId, name: cleanName(req.query.name), mime: kind.mime, size: body.length, uploaded_by: req.user.id, parent, rubrique, noeud };
  fs.mkdirSync(config.filesDir, { recursive: true });
  const dest = fileOnDisk(f);
  fs.writeFileSync(dest, body, { flag: 'wx', mode: 0o640 });
  try {
    await q('INSERT INTO files (id, collection, record_id, name, mime, size, uploaded_by, parent, rubrique, noeud) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [f.id, f.collection, f.record_id, f.name, f.mime, f.size, f.uploaded_by, f.parent, f.rubrique, f.noeud]);
  } catch (e) { fs.rmSync(dest, { force: true }); throw e; }
  await audit(req, 'file_added', { collection, recordId, unit: rec.unit, detail: { id, name: f.name, size: f.size, ...(rubrique ? { rubrique } : {}), ...(noeud ? { noeud } : {}) } });
  const { rows } = await q('SELECT * FROM files WHERE id=$1', [id]);
  res.status(201).json(meta(rows[0]));
});

// GET /api/files?collection=dis&recordId=...   -> liste
filesRouter.get('/', async (req, res) => {
  const { collection, recordId } = req.query;
  if (!ATTACHABLE.has(collection) || typeof recordId !== 'string') return res.status(400).json({ error: 'Collection ou enregistrement invalide.' });
  if (collection === 'certificats') {
    // fichiers d'un certificat : enregistré -> droit de lecture sur l'équipement ; en cours de saisie -> son auteur seul
    const cert = await certificatOf(recordId);
    const { rows } = await q('SELECT * FROM files WHERE collection=$1 AND record_id=$2 AND NOT deleted ORDER BY created_at, id', [collection, recordId]);
    const visibles = cert ? (canRead(req.user, cert.collection, '', null) ? rows : null) : rows.filter((f) => f.uploaded_by === req.user.id);
    return visibles ? res.json({ files: visibles.map(meta) }) : res.status(403).json({ error: "Vous n'avez pas accès à ces données." });
  }
  const rec = await recordOf(collection, recordId);
  if (!rec) return res.json({ files: [] });
  if (!canRead(req.user, collection, rec.unit, rec.system)) return res.status(403).json({ error: "Vous n'avez pas accès à ces données." });
  const { rows } = await q('SELECT * FROM files WHERE collection=$1 AND record_id=$2 AND NOT deleted ORDER BY created_at, id', [collection, recordId]);
  res.json({ files: rows.map(meta) });
});

// GET /api/files/:id   -> l'image
filesRouter.get('/:id', async (req, res) => {
  const ctx = await load(req, res, 'read'); if (!ctx) return;
  const file = fileOnDisk(ctx.f);
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Fichier absent du disque.' });
  res.set({
    'Content-Type': ctx.f.mime,
    'Content-Length': String(ctx.f.size),
    // documents : toujours téléchargés (jamais ouverts dans la page) ; photos : affichées
    // ?telecharger=1 : téléchargement forcé, même pour une image (consultation = affichage dans la page)
    'Content-Disposition': `${ctx.f.mime.startsWith('image/') && req.query.telecharger !== '1' ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(ctx.f.name)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cache-Control': 'private, max-age=3600',
  });
  fs.createReadStream(file).pipe(res);
});

// DELETE /api/files/:id
filesRouter.delete('/:id', async (req, res) => {
  const ctx = await load(req, res, 'write'); if (!ctx) return;
  if (ctx.f.collection === 'planning' && !req.user.super_admin) return res.status(403).json({ error: 'Justificatif conservé : il ne peut pas être supprimé.' });
  await q('UPDATE files SET deleted=true WHERE id=$1', [ctx.f.id]);
  fs.rmSync(fileOnDisk(ctx.f), { force: true });
  await audit(req, 'file_deleted', { collection: ctx.f.collection, recordId: ctx.f.record_id, unit: ctx.rec.unit, detail: { id: ctx.f.id, name: ctx.f.name } });
  res.json({ ok: true });
});
