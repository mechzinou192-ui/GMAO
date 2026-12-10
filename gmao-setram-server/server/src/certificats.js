// API des certificats de contrôle réglementaire et d'étalonnage (monté sur /api/certificats, derrière authRequired).
//
//   GET  /api/certificats?collection=controles|mesures&code=R-01   historique d'un équipement + échéance en cours
//   GET  /api/certificats/journal?collection=&code=                journal des changements d'état de l'équipement
//   GET  /api/certificats/synthese?du=&au=                         taux de contrôles réalisés dans les délais (tableau de bord)
//   POST /api/certificats                                          enregistre un certificat (les fichiers sont déjà déposés, voir files.js)
//   POST /api/certificats/verifier                                 relance la vérification quotidienne (super administrateur)
//
// Il n'existe volontairement AUCUNE route de modification ni de suppression : l'historique est ajouté, jamais écrasé
// (et le trigger SQL de la migration 012 le garantit même pour un accès direct à la base).
import { Router } from 'express';
import { pool, q, audit } from './db.js';
import { config } from './config.js';
import { log } from './logger.js';
import { diffuser } from './notifications.js';
import { evenementControle } from './notifications-core.js';
import { canRead } from './rights.js';
import { UUID } from './files.js';
import { refusEcritureControle } from './controles-droits.js';
import { dernierCertificat, ecrireJournal, verifierEtats } from './controles.js';
import {
  COLLECTIONS_CONTROLE, MAX_FICHIERS_PAR_CERTIFICAT, aujourdhui, dateValide, echeancesSuivies, estCollectionControle, etatControle,
  indicateurDelais, normaliserControle, suiviDelai, validerCertificat,
} from './controles-core.js';

export const certificatsRouter = Router();

const D = (col) => `to_char(${col}, 'YYYY-MM-DD')`;
const COLONNES = `id, collection, equip_code, ${D('echeance_prevue')} AS echeance_prevue, ${D('date_realisation')} AS date_realisation, organisme, numero,
  resultat, ${D('date_validite')} AS date_validite, ${D('date_prochain')} AS date_prochain, commentaire, created_by, created_by_nom, created_at`;
const meta = (f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, uploadedBy: f.uploaded_by, createdAt: f.created_at });
const jourCourant = () => aujourdhui(new Date(), config.controles.fuseau);

const toApi = (r, fichiers, jour) => ({
  id: r.id, collection: r.collection, code: r.equip_code,
  echeancePrevue: r.echeance_prevue || '', dateRealisation: r.date_realisation, organisme: r.organisme, numero: r.numero, resultat: r.resultat,
  dateValidite: r.date_validite || '', dateProchainControle: r.date_prochain, commentaire: r.commentaire || '',
  ajoutePar: { id: r.created_by, nom: r.created_by_nom }, ajouteLe: r.created_at,
  fichiers, suivi: suiviDelai({ echeancePrevue: r.echeance_prevue, dateRealisation: r.date_realisation, aujourdhui: jour }),
});

const erreur500 = (req, res, e) => {
  log.error('erreur serveur', { requestId: req.id, path: req.originalUrl.split('?')[0], erreur: e.message, pile: e.stack });
  res.status(500).json({ error: 'Erreur serveur.' });
};

// Collection + code d'équipement de la requête, droit de LECTURE vérifié
function equipementLu(req, res) {
  const { collection, code } = req.query;
  if (!estCollectionControle(collection)) { res.status(400).json({ error: 'collection attendue : controles ou mesures.' }); return null; }
  if (typeof code !== 'string' || !code || code.length > 200) { res.status(400).json({ error: 'code de l\'équipement attendu.' }); return null; }
  if (!canRead(req.user, collection, '', null)) { res.status(403).json({ error: "Vous n'avez pas accès à ces données." }); return null; }
  return { collection, code };
}

async function fichiersDe(ids) {
  if (!ids.length) return new Map();
  const { rows } = await q('SELECT * FROM files WHERE collection=$1 AND record_id = ANY($2::text[]) AND NOT deleted ORDER BY created_at, id', ['certificats', ids]);
  const m = new Map();
  for (const f of rows) { if (!m.has(f.record_id)) m.set(f.record_id, []); m.get(f.record_id).push(meta(f)); }
  return m;
}

/* ───── historique d'un équipement ───── */
certificatsRouter.get('/', async (req, res) => {
  const eq = equipementLu(req, res); if (!eq) return;
  try {
    const jour = jourCourant();
    const { rows } = await q(`SELECT ${COLONNES} FROM certificats WHERE collection=$1 AND equip_code=$2 ORDER BY date_realisation DESC, created_at DESC, id DESC`, [eq.collection, eq.code]);
    const fichiers = await fichiersDe(rows.map((r) => r.id));
    const { rows: [rec] } = await q('SELECT data FROM records WHERE collection=$1 AND id=$2 AND NOT deleted', [eq.collection, eq.code]);
    const d = rec ? normaliserControle(eq.collection, rec.data) : null;
    res.json({
      certificats: rows.map((r) => toApi(r, fichiers.get(r.id) || [], jour)),
      // échéance en cours : celle que le prochain certificat viendra clôturer
      echeanceEnCours: d && dateValide(d.prochainControle)
        ? { echeancePrevue: d.prochainControle, suivi: suiviDelai({ echeancePrevue: d.prochainControle, dateRealisation: null, aujourdhui: jour }) } : null,
      etat: d?.statut ?? null, prochainControle: d?.prochainControle ?? '', periodicite: d?.periodicite ?? '',
      aujourdhui: jour, toleranceJours: config.controles.tolerance, tailleMaxMo: config.controles.certificatMaxMo,
    });
  } catch (e) { erreur500(req, res, e); }
});

/* ───── journal des changements d'état ───── */
certificatsRouter.get('/journal', async (req, res) => {
  const eq = equipementLu(req, res); if (!eq) return;
  try {
    const { rows } = await q(
      `SELECT j.id, j.at, j.ancien_etat, j.nouvel_etat, j.cause, j.user_id, u.nom AS user_nom
         FROM controle_journal j LEFT JOIN users u ON u.id = j.user_id
        WHERE j.collection=$1 AND j.equip_code=$2 ORDER BY j.at DESC, j.id DESC LIMIT 200`, [eq.collection, eq.code]);
    res.json({ journal: rows.map((r) => ({ id: Number(r.id), at: r.at, ancienEtat: r.ancien_etat, nouvelEtat: r.nouvel_etat, cause: r.cause, par: r.user_id ? (r.user_nom || r.user_id) : 'Tâche planifiée (système)' })) });
  } catch (e) { erreur500(req, res, e); }
});

/* ───── indicateur de la Direction ───── */
certificatsRouter.get('/synthese', async (req, res) => {
  const { du = '', au = '' } = req.query;
  if ((du && !dateValide(du)) || (au && !dateValide(au))) return res.status(400).json({ error: 'Période invalide (AAAA-MM-JJ).' });
  const permises = Object.keys(COLLECTIONS_CONTROLE).filter((c) => canRead(req.user, c, '', null));
  if (!permises.length) return res.status(403).json({ error: "Vous n'avez pas accès à ces données." });
  try {
    const jour = jourCourant();
    const { rows: certs } = await q(
      `SELECT collection, equip_code, ${D('echeance_prevue')} AS echeance_prevue, ${D('date_realisation')} AS date_realisation FROM certificats WHERE collection = ANY($1::text[])`, [permises]);
    const { rows: recs } = await q('SELECT collection, id, data FROM records WHERE collection = ANY($1::text[]) AND NOT deleted', [permises]);
    const equipements = recs.map((r) => { const d = normaliserControle(r.collection, r.data); return { collection: r.collection, code: r.id, nom: d.nom || '', prochainControle: d.prochainControle || '', statut: d.statut || '' }; });
    // seuls les équipements existants comptent (un équipement supprimé garde son historique mais sort de l'indicateur)
    const vivants = new Set(equipements.map((e) => `${e.collection}|${e.code}`));
    const lignes = echeancesSuivies({
      certificats: certs.filter((c) => vivants.has(`${c.collection}|${c.equip_code}`)).map((c) => ({ collection: c.collection, equipCode: c.equip_code, echeancePrevue: c.echeance_prevue || '', dateRealisation: c.date_realisation })),
      equipements, aujourdhui: jour,
    });
    const noms = new Map(equipements.map((e) => [`${e.collection}|${e.code}`, e.nom]));
    res.json({
      aujourdhui: jour,
      indicateur: indicateurDelais(lignes, { du, au }),
      nonRealises: lignes.filter((l) => l.code === 'non_realise').sort((a, b) => b.joursRetard - a.joursRetard).slice(0, 50)
        .map((l) => ({ collection: l.collection, code: l.equipCode, nom: noms.get(`${l.collection}|${l.equipCode}`) || '', echeancePrevue: l.echeancePrevue, joursRetard: l.joursRetard })),
      sansDate: equipements.filter((e) => !dateValide(e.prochainControle)).length,
      parEtat: equipements.reduce((o, e) => { const k = e.statut || 'Non renseigné'; o[k] = (o[k] || 0) + 1; return o; }, {}),
    });
  } catch (e) { erreur500(req, res, e); }
});

/* ───── enregistrement d'un certificat ───── */
// Corps : { id (UUID choisi par le poste, celui des fichiers déjà déposés), collection, code, dateRealisation, organisme, numero,
//           resultat, dateValidite?, dateProchainControle? (calculée selon la périodicité si absente), commentaire? }
// Une seule transaction : certificat + nouvelle échéance + nouvel état + journal. Au moins un fichier est exigé.
certificatsRouter.post('/', async (req, res) => {
  const b = req.body ?? {};
  const { collection, code, id } = b;
  if (!estCollectionControle(collection)) return res.status(400).json({ error: 'collection attendue : controles ou mesures.' });
  if (typeof code !== 'string' || !code) return res.status(400).json({ error: "code de l'équipement attendu." });
  if (typeof id !== 'string' || !UUID.test(id)) return res.status(400).json({ error: 'identifiant du certificat invalide.' });

  const client = await pool.connect();
  let released = false;
  const done = () => { if (!released) { released = true; client.release(); } };
  try {
    await client.query('BEGIN');
    const { rows: [rec] } = await client.query('SELECT * FROM records WHERE collection=$1 AND id=$2 AND NOT deleted FOR UPDATE', [collection, code]);
    if (!rec) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Équipement introuvable.' }); }
    const refus = refusEcritureControle(req.user, collection, rec.data);
    if (refus) { await client.query('ROLLBACK'); return res.status(403).json({ error: refus, code: 'PROFIL' }); }

    const jour = jourCourant();
    const d = normaliserControle(collection, rec.data);
    const v = validerCertificat(b, { periodicite: d.periodicite, aujourdhui: jour });
    if (v.erreur) { await client.query('ROLLBACK'); return res.status(400).json({ error: v.erreur }); }
    const c = v.valeur;

    const { rows: fichiers } = await client.query(
      "SELECT * FROM files WHERE collection='certificats' AND record_id=$1 AND NOT deleted ORDER BY created_at, id", [id]);
    if (!fichiers.length) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Joignez au moins un fichier de certificat (PDF, JPG ou PNG).' }); }
    if (fichiers.length > MAX_FICHIERS_PAR_CERTIFICAT || fichiers.some((f) => f.uploaded_by !== req.user.id || f.parent !== collection)) {
      await client.query('ROLLBACK'); return res.status(400).json({ error: 'Fichiers de certificat invalides.' });
    }
    const { rows: existe } = await client.query('SELECT 1 FROM certificats WHERE id=$1', [id]);
    if (existe.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Ce certificat est déjà enregistré.', code: 'EXISTS' }); }

    // la périodicité réalisée est comparée à l'échéance PRÉVUE au moment de l'enregistrement (figée dans le certificat)
    const echeancePrevue = dateValide(d.prochainControle) ? d.prochainControle : null;
    await client.query(
      `INSERT INTO certificats (id, collection, equip_code, echeance_prevue, date_realisation, organisme, numero, resultat, date_validite, date_prochain, commentaire, created_by, created_by_nom)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [id, collection, code, echeancePrevue, c.dateRealisation, c.organisme, c.numero, c.resultat, c.dateValidite || null, c.dateProchainControle, c.commentaire || null, req.user.id, req.user.nom || req.user.id]);

    // nouvelle échéance + retour automatique à « Conforme » (ou « Non conforme » si tel est le résultat), sans action de l'utilisateur
    const calc = etatControle({ prochainControle: c.dateProchainControle, dernier: { resultat: c.resultat, dateValidite: c.dateValidite }, aujourdhui: jour, tolerance: config.controles.tolerance });
    const suivant = {
      ...d, prochainControle: c.dateProchainControle, dernierControle: c.dateRealisation, statut: calc.etat,
      dernierCertificat: { id, numero: c.numero, resultat: c.resultat, dateValidite: c.dateValidite },
    };
    if (collection === 'mesures') { suivant.etalonnage = c.dateRealisation; suivant.peremption = c.dateProchainControle; }
    const out = (await client.query(
      `UPDATE records SET data=$3, version=version+1, updated_at=now(), updated_by=$4 WHERE collection=$1 AND id=$2 RETURNING *`,
      [collection, code, JSON.stringify(suivant), req.user.id])).rows[0];
    if (calc.etat !== (d.statut ?? null)) {
      await ecrireJournal(client, { collection, code, ancien: d.statut ?? null, nouveau: calc.etat, userId: req.user.id,
        cause: `Certificat n° ${c.numero} enregistré (${c.resultat === 'conforme' ? 'conforme' : 'non conforme'}) — prochaine échéance le ${c.dateProchainControle}` });
    }
    await client.query('COMMIT');
    done();

    await audit(req, 'certificat_added', { collection, recordId: code, detail: { id, numero: c.numero, resultat: c.resultat, dateRealisation: c.dateRealisation, fichiers: fichiers.length } });
    const { rows: [row] } = await q(`SELECT ${COLONNES} FROM certificats WHERE id=$1`, [id]);
    res.status(201).json({
      certificat: toApi(row, fichiers.map(meta), jour),
      equipement: { id: out.id, unit: out.unit, system: out.system, data: out.data, version: out.version, deleted: out.deleted, createdAt: out.created_at, updatedAt: out.updated_at, updatedBy: out.updated_by },
    });
    if (c.resultat === 'non_conforme')
      diffuser([evenementControle('controle_non_conforme', collection, suivant, { numero: c.numero })], { collection, recordId: code, unit: '', system: null, auteurId: req.user.id });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (!res.headersSent) erreur500(req, res, e);
  } finally { done(); }
});

/* ───── relance manuelle de la vérification quotidienne ───── */
certificatsRouter.post('/verifier', async (req, res) => {
  if (!req.user.super_admin) return res.status(403).json({ error: 'Réservé au super administrateur.' });
  try { res.json(await verifierEtats()); } catch (e) { erreur500(req, res, e); }
});
