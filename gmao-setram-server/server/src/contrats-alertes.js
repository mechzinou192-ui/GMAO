// Alertes des contrats : notification (cloche + e-mail facultatif) à l'entrée dans le préavis, puis à l'expiration.
// Une seule fois par contrat, par date de fin et par palier (table controle_alertes).
import { q } from './db.js';
import { config } from './config.js';
import { log } from './logger.js';
import { diffuser } from './notifications.js';
import { aujourdhui } from './controles-core.js';
import { alerteContrat, texteAlerte } from './contrats-core.js';

export async function verifierContrats({ now = new Date() } = {}) {
  const jour = aujourdhui(now, config.controles.fuseau);
  const { rows } = await q("SELECT id, unit, data FROM records WHERE collection='contrats' AND NOT deleted ORDER BY id");
  let alertes = 0;
  for (const r of rows) {
    const a = alerteContrat(r.data, jour);
    if (!a) continue;
    const cle = ['contrats', r.id, a.fin, a.niveau];
    const { rows: nouvelle } = await q('INSERT INTO controle_alertes (collection, equip_code, echeance, palier) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING palier', cle);
    if (!nouvelle.length) continue;
    const envoyees = await diffuser([{ type: 'contrat_' + a.niveau, voletUnite: 10, superAdmins: true, texte: `Contrat ${r.id} — ${r.data.nom} : ${texteAlerte(a)}` }],
      { collection: 'contrats', recordId: r.id, unit: r.unit, system: null });
    // personne à prévenir (ou envoi en échec) : nouvel essai au prochain passage
    if (envoyees) alertes++; else await q('DELETE FROM controle_alertes WHERE collection=$1 AND equip_code=$2 AND echeance=$3 AND palier=$4', cle);
  }
  return { jour, alertes };
}

// Au démarrage puis chaque minute : un contrat saisi dans son préavis est signalé sans attendre le lendemain.
export function demarrerTacheContrats() {
  if (!config.controles.tacheActive) return () => {};
  let enCours = false;
  const tour = async () => {
    if (enCours) return;
    enCours = true;
    try { await verifierContrats(); }
    catch (e) { log.error('contrats : vérification des échéances en échec', { erreur: e.message }); }
    finally { enCours = false; }
  };
  tour();
  const timer = setInterval(tour, 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
