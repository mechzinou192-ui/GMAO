// Contrôles réglementaires et étalonnages — côté serveur : état automatique, tâche planifiée quotidienne, alertes.
//
// L'état d'un équipement (Conforme / À contrôler / Contrôle expiré / Non conforme) est TOUJOURS calculé par le serveur
// (controles-core.js), jamais saisi : à chaque enregistrement de la fiche, à chaque certificat, et chaque jour à minuit
// par la tâche planifiée — même si personne n'ouvre la page. Chaque changement est inscrit dans controle_journal.
import { pool, q } from './db.js';
import { config } from './config.js';
import { log } from './logger.js';
import { diffuser } from './notifications.js';
import { evenementControle } from './notifications-core.js';
import {
  COLLECTIONS_CONTROLE, ETAT_A_CONTROLER, ETAT_EXPIRE, aujourdhui, dateValide, etatEffectif, joursEntre, normaliserControle, palierAlerte,
} from './controles-core.js';
import { retirerFichierDisque } from './files.js';

const D = (col) => `to_char(${col}, 'YYYY-MM-DD')`;

// Dernier certificat enregistré pour l'équipement (le plus récent par date d'ajout) : { resultat, dateValidite, ... } ou null
export async function dernierCertificat(db, collection, code) {
  const { rows } = await db.query(
    `SELECT id, numero, resultat, ${D('date_validite')} AS date_validite, ${D('date_realisation')} AS date_realisation
       FROM certificats WHERE collection=$1 AND equip_code=$2 AND NOT annule ORDER BY created_at DESC, id DESC LIMIT 1`, [collection, code]);
  const r = rows[0];
  return r ? { id: r.id, numero: r.numero, resultat: r.resultat, dateValidite: r.date_validite || '', dateRealisation: r.date_realisation } : null;
}

export async function ecrireJournal(db, { collection, code, ancien, nouveau, cause, userId = null }) {
  await db.query(
    'INSERT INTO controle_journal (collection, equip_code, ancien_etat, nouvel_etat, cause, user_id) VALUES ($1,$2,$3,$4,$5,$6)',
    [collection, code, ancien ?? null, nouveau, cause, userId]);
}

const reglages = () => ({ tolerance: config.controles.tolerance, fuseau: config.controles.fuseau });

/*
 * Enregistrement de la fiche d'un équipement (PUT /api/data/controles|mesures/:id) : l'état envoyé par le poste est IGNORÉ,
 * le serveur le recalcule. Renvoie { data } (à enregistrer) ou { erreur } (refus 400).
 */
export async function ajusterEtatControle(client, collection, id, avant, data, user, { now = new Date() } = {}) {
  const { tolerance, fuseau } = reglages();
  const d = normaliserControle(collection, data);
  if (!dateValide(d.prochainControle)) return { erreur: 'Chaque équipement soumis à contrôle doit comporter une date de prochain contrôle (AAAA-MM-JJ).' };
  const prec = avant ? normaliserControle(collection, avant) : null;
  // rubriques gérées par le serveur (certificats, forçage du super administrateur) : non modifiables depuis la fiche
  for (const k of ['dernierControle', 'dernierCertificat', 'forcage']) { if (prec && prec[k] !== undefined) d[k] = prec[k]; else delete d[k]; }
  if (collection === 'mesures' && prec?.etalonnage && d.dernierControle) d.etalonnage = prec.etalonnage;
  const jour = aujourdhui(now, fuseau);
  const calc = etatEffectif({ prochainControle: d.prochainControle, dernier: await dernierCertificat(client, collection, id), aujourdhui: jour, tolerance, forcage: d.forcage });
  if (calc.expire) delete d.forcage;
  d.statut = calc.etat;
  if (calc.etat !== (prec?.statut ?? null) || calc.expire) {
    await ecrireJournal(client, {
      collection, code: id, ancien: prec?.statut ?? null, nouveau: calc.etat, userId: user?.id ?? null,
      cause: prec ? `${calc.cause} — fiche modifiée par ${user?.nom || user?.id || 'un utilisateur'}` : `Création de la fiche — ${calc.cause}`,
    });
  }
  return { data: d };
}

/* ───────────── tâche quotidienne ───────────── */
let enCours = false;

// Recalcule l'état de TOUS les équipements, journalise les changements, envoie les alertes (30 / 15 / 7 jours puis changements d'état)
// et purge les fichiers de certificat jamais rattachés. Idempotent : peut être relancé sans effet de bord (démarrage, test, super administrateur).
export async function verifierEtats({ now = new Date() } = {}) {
  const { tolerance, fuseau } = reglages();
  const jour = aujourdhui(now, fuseau);
  const bilan = { jour, verifies: 0, changements: [], alertes: 0, fichiersPurges: 0 };
  for (const collection of Object.keys(COLLECTIONS_CONTROLE)) {
    const { rows: ids } = await q('SELECT id FROM records WHERE collection=$1 AND NOT deleted ORDER BY id', [collection]);
    for (const { id } of ids) {
      const evts = []; let donnees = null;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rows: [r] } = await client.query('SELECT * FROM records WHERE collection=$1 AND id=$2 AND NOT deleted FOR UPDATE', [collection, id]);
        if (!r) { await client.query('ROLLBACK'); continue; }
        const d = normaliserControle(collection, r.data);
        const calc = etatEffectif({ prochainControle: d.prochainControle, dernier: await dernierCertificat(client, collection, id), aujourdhui: jour, tolerance, forcage: d.forcage });
        const ancien = d.statut ?? null;
        if (calc?.expire) delete d.forcage;                // forçage du super administrateur arrivé à échéance : le calcul reprend
        if (calc && (calc.etat !== ancien || calc.expire)) {
          d.statut = calc.etat;
          await ecrireJournal(client, { collection, code: id, ancien, nouveau: calc.etat, cause: calc.cause });
          bilan.changements.push({ collection, code: id, ancien, nouveau: calc.etat, cause: calc.cause });
          if (calc.etat === ETAT_A_CONTROLER && !calc.force) evts.push(evenementControle('controle_a_controler', collection, d, { date: d.prochainControle }));
          if (calc.etat === ETAT_EXPIRE && !calc.force) evts.push(evenementControle('controle_expire', collection, d, { cause: calc.cause }));
        }
        if (JSON.stringify(d) !== JSON.stringify(r.data)) {
          await client.query(`UPDATE records SET data=$3, version=version+1, updated_at=now(), updated_by='système' WHERE collection=$1 AND id=$2`, [collection, id, JSON.stringify(d)]);
        }
        await client.query('COMMIT');
        donnees = d;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        log.error('contrôles : vérification en échec', { collection, code: id, erreur: e.message });
        continue;
      } finally { client.release(); }
      bilan.verifies++;
      // alerte « X jours avant l'échéance » : une seule fois par échéance et par palier
      const palier = palierAlerte(donnees.prochainControle, jour);
      if (palier !== null) {
        const { rows: nouvelles } = await q(
          'INSERT INTO controle_alertes (collection, equip_code, echeance, palier) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING palier',
          [collection, id, donnees.prochainControle, 'J-' + palier]);
        if (nouvelles.length > 0) {
          evts.push(evenementControle('controle_echeance', collection, donnees, { jours: joursEntre(jour, donnees.prochainControle), date: donnees.prochainControle }));
          bilan.alertes++;
        }
      }
      if (evts.length) await diffuser(evts, { collection, recordId: id, unit: '', system: null });
    }
  }
  bilan.fichiersPurges = await purgerFichiersOrphelins();
  if (bilan.changements.length || bilan.alertes) log.info('contrôles : vérification quotidienne', { jour, verifies: bilan.verifies, changements: bilan.changements.length, alertes: bilan.alertes });
  return bilan;
}

// Fichiers déposés mais jamais rattachés à un certificat (saisie abandonnée) : supprimés après 24 h
async function purgerFichiersOrphelins() {
  const { rows } = await q(
    `SELECT id, mime FROM files WHERE collection='certificats' AND NOT deleted AND created_at < now() - interval '24 hours'
        AND record_id NOT IN (SELECT id FROM certificats)`);
  for (const f of rows) { await q('UPDATE files SET deleted=true WHERE id=$1', [f.id]); retirerFichierDisque(f); }
  return rows.length;
}

// Planification : une vérification au démarrage (rattrapage si le serveur était arrêté à minuit) puis dès que le jour civil
// change (heure de CONTROLES_FUSEAU, contrôle chaque minute). Pas de dépendance externe ; un seul traitement à la fois.
export function demarrerTacheControles() {
  if (!config.controles.tacheActive) { log.info('contrôles : tâche planifiée désactivée (CONTROLES_TACHE=off)'); return () => {}; }
  let dernierJour = null;
  const tour = async () => {
    const jour = aujourdhui(new Date(), config.controles.fuseau);
    if (jour === dernierJour || enCours) return;
    enCours = true;
    try { await verifierEtats(); dernierJour = jour; }
    catch (e) { log.error('contrôles : tâche quotidienne en échec (nouvel essai dans 1 minute)', { erreur: e.message }); }
    finally { enCours = false; }
  };
  tour();
  const timer = setInterval(tour, 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
