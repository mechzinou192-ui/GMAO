/*
 * SITE DE DÉMONSTRATION STATIQUE — un « mini serveur » qui tourne dans le navigateur.
 *
 * Remplace les appels au serveur (src/api.js) par le même comportement, en mémoire : mêmes règles de droits (unité /
 * système / volet), même numérotation (DI-ALG-2026-0001…), mêmes conflits de version, même import Excel tout-ou-rien,
 * mêmes limites de photos. Les droits et les formats viennent des MÊMES fichiers que le vrai serveur (rights-core.js,
 * numbering-core.js) : la démonstration ne peut pas diverger du comportement réel.
 *
 * Aucune donnée ne quitte le navigateur. L'état est gardé le temps de l'onglet (sessionStorage) : fermer l'onglet
 * remet la démonstration à zéro. Aucun hébergement avec serveur ni base de données n'est nécessaire : un simple dossier
 * de fichiers statiques suffit.
 */
import { genererDemo, ABBR } from '../../../server/src/demo/donnees.js';
import { horsFenetre, lireFenetre } from '../../../server/src/archives-core.js';
import { lignesReferentiels } from '../../../server/src/demo/referentiels.js';
import { COLLECTIONS, canRead, canWrite } from '../../../server/src/rights-core.js';
import { depotDemandeRefuse, controleProfil, actionPermise, ajusterValidation, catalogue, nomProfil, roleRapports, roleSdf, definirProfilsPersonnalises, definitionProfil, propagerDroitsProfil } from '../../../server/src/profils-core.js';
import { ajusterRapport } from '../../../server/src/rapports-core.js';
import { detectDocumentOctets } from '../../../server/src/fichiers-core.js';
import { trouverNoeud } from '../../../server/src/arbre-core.js';
import { evenements, estDestinataire } from '../../../server/src/notifications-core.js';
import { preparerReinitialisation, enregistrementConcerne } from '../../../server/src/reinitialisation-core.js';
import {
  COLLECTIONS_CONTROLE, MAX_FICHIERS_PAR_CERTIFICAT, TOLERANCE_DEFAUT_JOURS, aujourdhui, dateValide, detectCertificatOctets, echeancesSuivies, estCollectionControle,
  etatControle, etatEffectif, indicateurDelais, normaliserControle, suiviDelai, validerAnnulation, validerCertificat, validerCorrection, validerForcage,
} from '../../../server/src/controles-core.js';
import { refusEcritureControle, peutConsulterControles } from '../../../server/src/controles-droits.js';
import { SEQUENCES, MAX_BATCH, sequenceKey, unitAbbr, currentYear, formatCode } from '../../../server/src/numbering-core.js';

const UNITS = Object.keys(ABBR);
const CLE = 'gmao-demo-statique-v3';
const ATTACHABLE = new Set(['dis', 'bts', 'rapports', 'demandes', 'sdf', 'contrats', 'cahiers', 'pieces', 'equipements', 'planning']);
// fiches techniques des pièces et des équipements : Word / Excel / PDF / image, classées par rubrique (mêmes règles que le serveur)
const FICHES = new Set(['pieces', 'equipements']);
const RUBRIQUES = ['fiche', 'obsolescence', 'remplacante'];
const MAX_PAR_RUBRIQUE = 10;
const DOCUMENTS = new Set(['rapports', 'demandes', 'sdf', 'contrats', 'cahiers', 'planning']);
const MAX_FICHIERS = 12, MAX_OCTETS = 10 * 1024 * 1024, MAX_DOC = 25 * 1024 * 1024;
const DEMO_BLOQUEE = 'Désactivé dans la version de démonstration.';

const err = (status, message, extra = {}) => Object.assign(new Error(message), { status, ...extra });
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
const validId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 200 && !/[\\/?#]/.test(id);

export function createDemoApi({ now = new Date(), stockage = (typeof sessionStorage !== 'undefined' ? sessionStorage : null) } = {}) {
  const jeu = genererDemo(now);
  const comptes = jeu.users.map((u) => ({ ...u }));
  const droitsOrigine = Object.fromEntries(jeu.users.map((u) => [u.id, u.droits]));
  let horloge = 0;
  const tick = () => { horloge = Math.max(Date.now(), horloge + 1); return new Date(horloge).toISOString(); };
  const blobs = new Map();                                   // id de fichier -> URL locale (non conservée au rechargement)

  /* ───── état ───── */
  let etat = null;
  const initial = () => {
    const t = new Date().toISOString();
    const records = {}; const put = (c, id, unit, system, data) => { (records[c] ||= {})[id] = { id, unit, system, data, version: 1, deleted: false, createdAt: t, updatedAt: t }; };
    const ref = lignesReferentiels();
    ref.systemes.forEach((r) => put('systemes', r.id, '', null, r.data));
    ref.arborescence.forEach((r) => put('arborescence', r.id, '', null, r.data));
    for (const [c, liste] of Object.entries(jeu.collections)) liste.forEach((r) => put(c, r.id, r.unit, r.system, r.data));
    const compteurs = {};
    jeu.compteurs.forEach((c) => { compteurs[`${c.name}|${c.scope}|${c.year}`] = c.last; });
    return { records, compteurs, audit: [], fichiers: {}, session: null, droits: {} };
  };
  const charger = () => {
    try { const j = stockage && stockage.getItem(CLE); if (j) { const e = JSON.parse(j); if (e && e.records) return { ...e, fichiers: {} }; } } catch { /* état illisible : on repart de zéro */ }
    return initial();
  };
  const sauver = () => { try { stockage && stockage.setItem(CLE, JSON.stringify({ ...etat, fichiers: {} })); } catch { /* quota dépassé : sans importance pour une démo */ } };
  etat = charger();
  // droits des comptes de démonstration : ceux d'origine, sauf ceux modifiés par un changement de profil (gardés dans l'état)
  const appliquerDroits = () => comptes.forEach((c) => { c.droits = (etat.droits || {})[c.id] || droitsOrigine[c.id]; });
  appliquerDroits();
  const propagerProfil = (nom, avant, apres) => {
    const a = definitionProfil(nom, avant), b = definitionProfil(nom, apres);
    if (!b) return;
    for (const c of comptes) if (!c.superAdmin && nomProfil(c.role) === nom) (etat.droits ||= {})[c.id] = propagerDroitsProfil(c.droits, a, b);
    appliquerDroits();
  };
  const majProfils = () => definirProfilsPersonnalises(Object.values(etat.records.profils || {}).filter((r) => !r.deleted).map((r) => ({ ...r.data, nom: r.id })));
  majProfils();

  /* ───── utilitaires ───── */
  const publicUser = (u) => ({ id: u.id, nom: u.nom, role: u.role, actif: true, superAdmin: u.superAdmin, mustChangePw: false, droits: u.droits });
  const actuel = (silencieux = false) => {
    const u = etat.session && comptes.find((c) => c.id === etat.session);
    if (!u) { if (!silencieux && typeof window !== 'undefined') window.dispatchEvent(new Event('gmao:unauth')); throw err(401, 'Non authentifié.'); }
    return { ...publicUser(u), super_admin: u.superAdmin };      // forme attendue par rights-core.js
  };
  const toApi = (r) => ({ id: r.id, unit: r.unit, system: r.system, data: r.data, version: r.version, deleted: r.deleted, createdAt: r.createdAt, updatedAt: r.updatedAt });
  const col = (c) => { if (!COLLECTIONS[c]) throw err(404, 'Collection inconnue.'); return (etat.records[c] ||= {}); };
  const unitDe = (def, brut) => (def.shared ? '' : (UNITS.includes(String(brut ?? '')) ? String(brut) : null));
  const journal = (user, action, extra = {}) => {
    etat.audit.push({ id: etat.audit.length + 1, at: new Date().toISOString(), user_id: user.id, action, collection: extra.collection ?? null, record_id: extra.recordId ?? null, unit: extra.unit ?? null, detail: extra.detail ?? null, ip: null });
    if (etat.audit.length > 500) etat.audit.shift();
  };
  const enregistrer = (r) => r;
  // notifications (cloche) : mêmes règles que le serveur, gardées le temps de l'onglet ; pas d'e-mail en démonstration
  const notifier = (auteur, collection, recordId, unit, system, cur, next) => {
    const liste = (etat.notifications ||= []);
    for (const evt of evenements(collection, cur, next, auteur)) {
      for (const c of comptes) {
        const u = { id: c.id, role: c.role, actif: true, droits: c.droits, super_admin: c.superAdmin };
        if (!estDestinataire(u, evt, unit, system, auteur.id)) continue;
        liste.unshift({ id: (etat.notifSeq = (etat.notifSeq || 0) + 1), userId: c.id, at: new Date().toISOString(), type: evt.type, collection, recordId, unit, texte: evt.texte, lu: false });
      }
    }
    if (liste.length > 500) liste.length = 500;
  };

  /* ───── numérotation (mêmes formats que le serveur) ───── */
  const reserver = (cle, { unit, count = 1 }) => {
    const def = SEQUENCES[cle];
    const abbr = def.perUnit ? unitAbbr(unit) : '';
    const an = def.yearly ? currentYear() : 0;
    const codes = [];
    for (let garde = 0; codes.length < count && garde < count + 1000; garde++) {
      const k = `${cle}|${abbr}|${an}`;
      etat.compteurs[k] = (etat.compteurs[k] || 0) + 1;
      const code = formatCode(def, { abbr, year: currentYear(), n: etat.compteurs[k] });
      const pris = (etat.records[def.collection] || {})[code];
      if (!pris || pris.deleted) codes.push(code);        // un code déjà pris est sauté (un code supprimé peut resservir)
    }
    return codes;
  };

  /* ───── contrôles réglementaires et étalonnages (mêmes règles que le serveur : controles-core.js) ───── */
  const jourCtrl = () => aujourdhui(new Date(), 'Africa/Algiers');
  const certifs = () => (etat.certificats ||= []);
  const journalCtrl = () => (etat.journalControles ||= []);
  const dernierCertif = (c, code) => { const l = certifs().filter((x) => x.collection === c && x.code === code && !x.annule); const x = l[l.length - 1]; return x ? { resultat: x.resultat, dateValidite: x.dateValidite } : null; };
  const noterEtat = (collection, code, ancien, nouveau, cause, par) => journalCtrl().unshift({ id: journalCtrl().length + 1, at: new Date().toISOString(), collection, code, ancienEtat: ancien, nouvelEtat: nouveau, cause, par });
  // tâche quotidienne simulée : recalculée à chaque lecture (dans le navigateur, il n'y a pas de serveur qui tourne à minuit)
  const recalculerEtats = () => {
    let change = false; const jour = jourCtrl();
    for (const c of Object.keys(COLLECTIONS_CONTROLE)) for (const r of Object.values(etat.records[c] || {})) {
      if (r.deleted) continue;
      const d = normaliserControle(c, r.data);
      const calc = etatEffectif({ prochainControle: d.prochainControle, dernier: dernierCertif(c, r.id), aujourdhui: jour, tolerance: TOLERANCE_DEFAUT_JOURS, forcage: d.forcage });
      const ancien = d.statut ?? null;
      if (calc?.expire) delete d.forcage;
      if (calc && (calc.etat !== ancien || calc.expire)) { d.statut = calc.etat; noterEtat(c, r.id, ancien, calc.etat, calc.cause, 'Tâche planifiée (système)'); }
      if (JSON.stringify(d) !== JSON.stringify(r.data)) { Object.assign(r, { data: d, version: r.version + 1, updatedAt: tick() }); change = true; }
    }
    if (change) sauver();
  };
  const metaFichier = (f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size, uploadedBy: f.uploadedBy, createdAt: f.createdAt });
  const certifApi = (x, jour) => ({ ...x, annule: !!x.annule, corrections: x.corrections || [], fichiers: x.fichiers.map(metaFichier), suivi: suiviDelai({ echeancePrevue: x.echeancePrevue, dateRealisation: x.dateRealisation, aujourdhui: jour }) });
  const lectureControle = (user, collection) => {
    if (!estCollectionControle(collection)) throw err(400, 'collection attendue : controles ou mesures.');
    if (!peutConsulterControles(user, collection)) throw err(403, "Vous n'avez pas accès à ces données.");
  };

  const api = {
    /* ───── session ───── */
    login: async (id, password) => {
      const u = comptes.find((c) => c.id === String(id).trim().toLowerCase());
      if (!u || u.password !== password) throw err(401, 'Identifiant ou mot de passe incorrect.');
      etat.session = u.id; sauver();
      return { user: publicUser(u) };
    },
    logout: async () => { etat.session = null; sauver(); return { ok: true }; },
    me: async () => ({ user: publicUser(comptes.find((c) => c.id === (actuel(true).id))) }),
    changePassword: async () => { throw err(403, DEMO_BLOQUEE); },

    /* ───── données ───── */
    list: async (collection, since, opts = {}) => {
      const user = actuel();
      if (estCollectionControle(collection)) recalculerEtats();
      const serverTime = new Date().toISOString();
      let rows = Object.values(col(collection));
      const fenetre = lireFenetre(opts.fenetre);
      if (Number.isNaN(fenetre)) throw err(400, 'fenetre invalide');
      if (fenetre && !since) rows = rows.filter((r) => !horsFenetre(collection, r.data, r.updatedAt, fenetre));
      if (since) { const d = new Date(since); if (Number.isNaN(d.getTime())) throw err(400, 'since invalide'); rows = rows.filter((r) => new Date(r.updatedAt) > d); }
      else rows = rows.filter((r) => !r.deleted);
      rows.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
      return { items: rows.filter((r) => canRead(user, collection, r.unit, r.system)).map(toApi), serverTime };
    },
    save: async (collection, id, { unit, system, data, version }) => {
      const user = actuel(); const def = COLLECTIONS[collection]; const rows = col(collection);
      if (!validId(id)) throw err(400, 'Identifiant invalide.');
      if (!isObj(data)) throw err(400, '`data` doit être un objet.');
      const u = unitDe(def, unit); if (u === null) throw err(400, 'Unité invalide.');
      const sys = system ? String(system).slice(0, 40) : null;
      if (!canWrite(user, collection, u, sys)) throw err(403, "Vous n'avez pas le droit de modifier ces données.");
      const cur = rows[id];
      const t = tick();
      const avant = cur && !cur.deleted ? cur.data : null;
      const refus = controleProfil(user, collection, avant, data);            // mêmes règles de profil que le serveur
      if (refus) throw err(403, refus, { code: 'PROFIL' });
      data = ajusterValidation(user, collection, avant, data, t);
      if (collection === 'rapports') {
        const experts = comptes.filter((c) => !c.superAdmin && catalogue()[nomProfil(c.role)]?.rapports === 'expert' && (c.droits?.[u]?.volets || []).includes(7));
        data = ajusterRapport(user, avant, data, { experts, maintenant: t });
        if (data.etat === 'Envoyé' && avant?.etat !== 'Envoyé' && !experts.length) throw err(409, 'Aucun expert DG n’a accès aux rapports de cette unité : le rapport ne peut pas être envoyé.', { code: 'SANS_EXPERT' });
      }
      if (estCollectionControle(collection)) {
        const d = normaliserControle(collection, data);
        if (!dateValide(d.prochainControle)) throw err(400, 'Chaque équipement soumis à contrôle doit comporter une date de prochain contrôle (AAAA-MM-JJ).');
        const prec = avant ? normaliserControle(collection, avant) : null;
        for (const k of ['dernierControle', 'dernierCertificat', 'forcage']) { if (prec && prec[k] !== undefined) d[k] = prec[k]; else delete d[k]; }
        const calc = etatEffectif({ prochainControle: d.prochainControle, dernier: dernierCertif(collection, id), aujourdhui: jourCtrl(), tolerance: TOLERANCE_DEFAUT_JOURS, forcage: d.forcage });
        if (calc.expire) delete d.forcage;
        d.statut = calc.etat;
        if (calc.etat !== (prec?.statut ?? null) || calc.expire) noterEtat(collection, id, prec?.statut ?? null, calc.etat, prec ? calc.cause + ' — fiche modifiée par ' + user.nom : 'Création de la fiche — ' + calc.cause, user.nom);
        data = d;
      }
      let out;
      if (cur && !cur.deleted) {
        if (!canWrite(user, collection, cur.unit, cur.system)) throw err(403, "Vous n'avez pas le droit de modifier ces données.");
        if (version === undefined || version === null) throw err(409, 'Ce code existe déjà (créé par un autre utilisateur).', { code: 'EXISTS', current: toApi(cur) });
        if (Number(version) !== cur.version) throw err(409, 'Cet élément a été modifié par un autre utilisateur.', { code: 'CONFLICT', current: toApi(cur) });
        out = Object.assign(cur, { unit: u, system: sys, data: JSON.parse(JSON.stringify(data)), version: cur.version + 1, updatedAt: t });
        journal(user, 'update', { collection, recordId: id, unit: u, detail: { version: out.version, system: sys } });
      } else if (cur) {
        out = Object.assign(cur, { unit: u, system: sys, data: JSON.parse(JSON.stringify(data)), version: cur.version + 1, deleted: false, updatedAt: t });
        journal(user, 'create', { collection, recordId: id, unit: u, detail: { version: out.version, system: sys, recreated: true } });
      } else {
        out = rows[id] = { id, unit: u, system: sys, data: JSON.parse(JSON.stringify(data)), version: 1, deleted: false, createdAt: t, updatedAt: t };
        journal(user, 'create', { collection, recordId: id, unit: u, detail: { version: 1, system: sys } });
      }
      notifier(user, collection, id, u, sys, avant, out.data);
      if (collection === 'profils') { propagerProfil(id, avant, out.data); majProfils(); }
      sauver();
      return enregistrer(toApi(out));
    },
    remove: async (collection, id) => {
      const user = actuel(); const cur = col(collection)[id];
      if (!cur || cur.deleted) throw err(404, 'Introuvable.');
      if (!canWrite(user, collection, cur.unit, cur.system)) throw err(403, "Vous n'avez pas le droit de supprimer ces données.");
      const refus = controleProfil(user, collection, cur.data, null); if (refus) throw err(403, refus, { code: 'PROFIL' });
      const avantSuppr = cur.data;
      Object.assign(cur, { deleted: true, version: cur.version + 1, updatedAt: tick() });
      if (collection === 'profils') { propagerProfil(id, avantSuppr, null); majProfils(); }
      journal(user, 'delete', { collection, recordId: id, unit: cur.unit });
      if (FICHES.has(collection) || collection === 'sdf' || collection === 'contrats' || collection === 'cahiers') for (const [fid, f] of Object.entries(etat.fichiers)) if (f.collection === collection && f.recordId === id) { delete etat.fichiers[fid]; blobs.delete(fid); }   // fiche supprimée : ses fichiers aussi
      sauver();
      return { ok: true };
    },
    nextCodes: async (collection, { unit, variant, count = 1 } = {}) => {
      const user = actuel();
      const cle = sequenceKey(collection, variant ? String(variant) : '');
      const def = SEQUENCES[cle];
      if (!def) throw err(404, 'Pas de numérotation pour cette collection.');
      const u = def.perUnit ? String(unit ?? '') : '';
      if (def.perUnit && !UNITS.includes(u)) throw err(400, 'Unité invalide.');
      // numéro commun à l'entreprise mais élément rattaché à une unité (magasin par unité) : droit contrôlé sur cette unité
      const shared = !!(COLLECTIONS[collection] || {}).shared;
      const uDroit = def.perUnit || shared ? u : String(unit ?? '');
      if (!shared && !UNITS.includes(uDroit)) throw err(400, 'Unité invalide.');
      if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) throw err(400, `count doit être compris entre 1 et ${MAX_BATCH}.`);
      if (!canWrite(user, collection, uDroit, null)) throw err(403, "Vous n'avez pas le droit de créer ces données.");
      if (!actionPermise(user, collection, 'creer')) throw err(403, 'Votre profil ne permet pas de créer ces données (réglage du super administrateur).', { code: 'PROFIL' });
      const codes = reserver(cle, { unit: u, count }); sauver();
      return codes;
    },
    bulkImport: async (collection, items) => {
      const user = actuel(); if (!user.super_admin) throw err(403, 'Réservé au super administrateur.');
      const rows = col(collection); let n = 0; const t = tick();
      for (const it of items || []) { if (!rows[it.id]) { rows[it.id] = { id: it.id, unit: it.unit || '', system: it.system || null, data: it.data, version: 1, deleted: false, createdAt: t, updatedAt: t }; n++; } }
      sauver(); return { imported: n };
    },

    /* ───── import Excel (tout ou rien, comme le serveur) ───── */
    importExcel: async (body) => {
      const user = actuel(); if (!user.super_admin) throw err(403, 'Réservé au super administrateur.');
      const b = body || {};
      const onConflict = b.onConflict === undefined ? 'skip' : b.onConflict;
      if (!['skip', 'update'].includes(onConflict)) throw err(400, "onConflict doit valoir 'skip' ou 'update'.");
      if (!isObj(b.collections) || !Object.keys(b.collections).length) throw err(400, 'Aucune donnée à importer.');
      const plan = [];
      for (const [name, items] of Object.entries(b.collections)) {
        const def = COLLECTIONS[name]; if (!def) throw err(400, `Collection inconnue : ${name}.`);
        if (!Array.isArray(items) || items.length > 100000) throw err(400, `${name} : liste invalide (max 100000 éléments).`);
        const vus = new Set();
        for (const it of items) {
          const u = unitDe(def, it?.unit); if (u === null) throw err(400, `${name} : unité invalide pour « ${it?.id} ».`);
          if (!validId(it?.id)) throw err(400, `${name} : identifiant invalide.`);
          if (!isObj(it.data)) throw err(400, `${name} : données invalides pour « ${it.id} ».`);
          if (vus.has(it.id)) throw err(400, `${name} : identifiant en double dans le fichier : « ${it.id} ».`);
          vus.add(it.id);
        }
        plan.push({ name, def, items });
      }
      const totals = { created: 0, updated: 0, skipped: 0 }; const rapport = {};
      const t = tick();
      for (const { name, def, items } of plan) {
        const r = (rapport[name] = { created: 0, updated: 0, skipped: 0 }); const rows = col(name);
        for (const it of items) {
          const u = unitDe(def, it.unit); const sys = it.system ? String(it.system).slice(0, 40) : null; const cur = rows[it.id];
          const data = JSON.parse(JSON.stringify(it.data));
          if (!cur) { if (!b.dryRun) rows[it.id] = { id: it.id, unit: u, system: sys, data, version: 1, deleted: false, createdAt: t, updatedAt: t }; r.created++; }
          else if (cur.deleted) { if (!b.dryRun) Object.assign(cur, { unit: u, system: sys, data, deleted: false, version: cur.version + 1, updatedAt: t }); r.created++; }
          else if (it.overwrite === true || onConflict === 'update') { if (!b.dryRun) Object.assign(cur, { unit: u, system: sys, data, version: cur.version + 1, updatedAt: t }); r.updated++; }
          else r.skipped++;
        }
        totals.created += r.created; totals.updated += r.updated; totals.skipped += r.skipped;
      }
      if (!b.dryRun) { journal(user, 'import_excel', { detail: { onConflict, totals, collections: rapport } }); sauver(); }
      return { dryRun: b.dryRun === true, onConflict, totals, collections: rapport };
    },

    /* ───── repartir de zéro (même règle que le serveur : comptes conservés, suppression logique) ───── */
    reinitialiser: async (body) => {
      const user = actuel(); if (!user.super_admin) throw err(403, 'Réservé au super administrateur.');
      let p; try { p = preparerReinitialisation(body, { units: UNITS }); } catch (e) { throw err(400, e.message); }
      const t = tick(); const collections = {}; let total = 0;
      for (const c of p.collections) {
        let n = 0;
        for (const r of Object.values(etat.records[c] || {})) if (enregistrementConcerne(c, r, p)) { Object.assign(r, { deleted: true, version: r.version + 1, updatedAt: t }); n++; }
        collections[c] = n; total += n;
      }
      for (const k of Object.keys(etat.compteurs)) {
        const [nom, portee] = k.split('|');
        if (p.sequences.includes(nom) && (!p.scopes || p.scopes.includes(portee))) delete etat.compteurs[k];
      }
      if (!p.unit && !p.system) for (const [id, f] of Object.entries(etat.fichiers)) if (p.collections.includes(f.collection)) delete etat.fichiers[id];
      const reinitialisation = (etat.reinitialisations = (etat.reinitialisations || 0) + 1);
      journal(user, 'reinitialisation', { detail: { reinitialisation, collections, total, numerotation: p.numerotation, unit: p.unit || null, system: p.system || null } });
      sauver();
      return { reinitialisation, collections, total, numerotation: p.numerotation, unit: p.unit || null, system: p.system || null };
    },

    /* ───── photos (conservées le temps de l'onglet) ───── */
    listFiles: async (collection, recordId) => {
      const user = actuel();
      if (!ATTACHABLE.has(collection)) throw err(400, 'Collection ou enregistrement invalide.');
      const rec = (etat.records[collection] || {})[recordId];
      if (!rec || rec.deleted) return [];
      if (!canRead(user, collection, rec.unit, rec.system)) throw err(403, "Vous n'avez pas accès à ces données.");
      return Object.values(etat.fichiers).filter((f) => f.collection === collection && f.recordId === recordId)
        .filter((f) => !f.noeud || trouverNoeud(rec.data, f.noeud))
        .map(({ id, name, mime, size, uploadedBy, createdAt, rubrique, noeud }) => ({ id, name, mime, size, uploadedBy, createdAt, ...(rubrique ? { rubrique } : {}), ...(noeud ? { noeud } : {}) }));
    },
    uploadFile: async (collection, recordId, blob, name, rubrique = 'fiche', noeud = null) => {
      const user = actuel();
      if (!ATTACHABLE.has(collection) || !recordId) throw err(400, 'Collection ou enregistrement invalide.');
      const rec = (etat.records[collection] || {})[recordId];
      if (!rec || rec.deleted) throw err(404, "Enregistrement introuvable (a-t-il bien été enregistré ?).");
      if (!canWrite(user, collection, rec.unit, rec.system)) throw err(403, "Vous n'avez pas le droit d'ajouter une pièce jointe ici.");
      const fiche = FICHES.has(collection);
      if (fiche && !RUBRIQUES.includes(rubrique)) throw err(400, 'Rubrique invalide (fiche, obsolescence ou remplacante).');
      if (noeud && (collection !== 'equipements' || !trouverNoeud(rec.data, noeud))) throw err(404, 'Nœud introuvable dans cet équipement (a-t-il bien été enregistré ?).');
      const doc = DOCUMENTS.has(collection);
      if (doc) { const refus = depotRapportRefuse(user, rec, collection); if (refus) throw err(403, refus); }
      if (!blob || !blob.size) throw err(400, 'Aucun fichier reçu.');
      if (blob.size > (doc || fiche ? MAX_DOC : MAX_OCTETS)) throw err(413, 'Fichier ou envoi trop volumineux.');
      let mime;
      if (fiche) {
        const k = detectDocumentOctets(await octets(blob, blob.size));
        if (k?.refus) throw err(415, k.refus);
        mime = k ? k.mime : await detecterImage(blob);
        if (!mime) throw err(415, 'Format non accepté : Word (.docx), Excel (.xlsx), PDF ou image (JPEG, PNG, WebP).');
      } else if (doc) {
        const k = detectDocumentOctets(await octets(blob, blob.size));
        if (k?.refus) throw err(415, k.refus);
        if (!k) throw err(415, 'Format non accepté : Excel (.xlsx), Word (.docx) ou PDF.');
        mime = k.mime;
      } else mime = await detecterImage(blob);
      if (!mime) throw err(415, 'Format non accepté : photos JPEG, PNG ou WebP uniquement.');
      const maxFichiers = collection === 'planning' ? 500 : fiche ? MAX_PAR_RUBRIQUE : MAX_FICHIERS;
      if (Object.values(etat.fichiers).filter((f) => f.collection === collection && f.recordId === recordId && (f.rubrique || null) === (fiche ? rubrique : null) && (f.noeud || null) === (noeud || null)).length >= maxFichiers)
        throw err(409, `Maximum ${maxFichiers} pièces jointes par élément.`);
      const id = (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `f-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const meta = { id, collection, recordId, name: String(name || 'photo').split(/[\\/]/).pop().slice(0, 80) || 'photo', mime, size: blob.size, uploadedBy: user.id, createdAt: new Date().toISOString(), ...(fiche ? { rubrique } : {}), ...(noeud ? { noeud } : {}) };
      etat.fichiers[id] = meta;
      if (typeof URL !== 'undefined' && URL.createObjectURL) blobs.set(id, URL.createObjectURL(blob));
      journal(user, 'file_added', { collection, recordId, unit: rec.unit, detail: { id, name: meta.name, size: meta.size, ...(fiche ? { rubrique } : {}) } });
      const { collection: c0, recordId: r0, ...pub } = meta; void c0; void r0;
      return pub;
    },
    deleteFile: async (id) => {
      const user = actuel(); const f = etat.fichiers[id];
      if (!f) throw err(404, 'Fichier introuvable.');
      if (f.collection === 'certificats') {
        if (certifs().some((x) => x.id === f.recordId)) throw err(403, 'Historique non modifiable : un certificat enregistré ne peut plus être changé.');
        if (f.uploadedBy !== user.id) throw err(403, "Vous n'avez pas accès à ce fichier.");
        delete etat.fichiers[id]; blobs.delete(id); return { ok: true };
      }
      const rec = (etat.records[f.collection] || {})[f.recordId];
      if (!rec || !canWrite(user, f.collection, rec.unit, rec.system)) throw err(403, "Vous n'avez pas accès à ce fichier.");
      if (f.collection === 'planning' && !user.super_admin && !user.superAdmin) throw err(403, 'Justificatif conservé : il ne peut pas être supprimé.');
      if (DOCUMENTS.has(f.collection)) { const refus = depotRapportRefuse(user, rec, f.collection); if (refus) throw err(403, refus); }
      delete etat.fichiers[id];
      const u = blobs.get(id); if (u && URL.revokeObjectURL) URL.revokeObjectURL(u); blobs.delete(id);
      journal(user, 'file_deleted', { collection: f.collection, recordId: f.recordId, unit: rec.unit, detail: { id, name: f.name } });
      return { ok: true };
    },
    fileUrl: (id) => blobs.get(id) || '',

    /* ───── certificats de contrôle et d'étalonnage (historique non modifiable) ───── */
    uploadCertificat: async (collection, certId, blob, name) => {
      const user = actuel();
      if (!estCollectionControle(collection) || !certId) throw err(400, 'Certificat invalide : parent (controles ou mesures) et identifiant UUID attendus.');
      const refus = refusEcritureControle(user, collection); if (refus) throw err(403, refus);
      if (certifs().some((x) => x.id === certId)) throw err(403, 'Historique non modifiable : ce certificat est déjà enregistré.');
      if (!blob || !blob.size) throw err(400, 'Aucun fichier reçu.');
      if (blob.size > 10 * 1024 * 1024) throw err(413, 'Fichier trop volumineux (maximum 10 Mo).');
      const k = detectCertificatOctets(await octets(blob, 16));
      if (!k) throw err(415, 'Format non accepté : PDF, JPG ou PNG uniquement.');
      if (Object.values(etat.fichiers).filter((f) => f.collection === 'certificats' && f.recordId === certId).length >= MAX_FICHIERS_PAR_CERTIFICAT) throw err(409, `Maximum ${MAX_FICHIERS_PAR_CERTIFICAT} pièces jointes par élément.`);
      const id = (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `f-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const meta = { id, collection: 'certificats', recordId: certId, parent: collection, name: String(name || 'certificat').split(/[\\/]/).pop().slice(0, 80) || 'certificat', mime: k.mime, size: blob.size, uploadedBy: user.id, createdAt: new Date().toISOString() };
      etat.fichiers[id] = meta;
      if (typeof URL !== 'undefined' && URL.createObjectURL) blobs.set(id, URL.createObjectURL(blob));
      return metaFichier(meta);
    },
    creerCertificat: async (b = {}) => {
      const user = actuel(); const { collection, code, id } = b;
      if (!estCollectionControle(collection)) throw err(400, 'collection attendue : controles ou mesures.');
      const rec = (etat.records[collection] || {})[code];
      if (!rec || rec.deleted) throw err(404, 'Équipement introuvable.');
      const refus = refusEcritureControle(user, collection, rec.data); if (refus) throw err(403, refus, { code: 'PROFIL' });
      const jour = jourCtrl(); const d = normaliserControle(collection, rec.data);
      const v = validerCertificat(b, { periodicite: d.periodicite, aujourdhui: jour }); if (v.erreur) throw err(400, v.erreur);
      const fich = Object.values(etat.fichiers).filter((f) => f.collection === 'certificats' && f.recordId === id && f.uploadedBy === user.id);
      if (!fich.length) throw err(400, 'Joignez au moins un fichier de certificat (PDF, JPG ou PNG).');
      if (certifs().some((x) => x.id === id)) throw err(409, 'Ce certificat est déjà enregistré.', { code: 'EXISTS' });
      const c = v.valeur;
      const x = { id, collection, code, echeancePrevue: dateValide(d.prochainControle) ? d.prochainControle : '', dateRealisation: c.dateRealisation, organisme: c.organisme, numero: c.numero,
        resultat: c.resultat, dateValidite: c.dateValidite, dateProchainControle: c.dateProchainControle, commentaire: c.commentaire,
        ajoutePar: { id: user.id, nom: user.nom }, ajouteLe: new Date().toISOString(), fichiers: fich };
      certifs().push(x);
      const calc = etatControle({ prochainControle: c.dateProchainControle, dernier: { resultat: c.resultat, dateValidite: c.dateValidite }, aujourdhui: jour, tolerance: TOLERANCE_DEFAUT_JOURS });
      const suivant = { ...d, prochainControle: c.dateProchainControle, dernierControle: c.dateRealisation, statut: calc.etat, dernierCertificat: { id, numero: c.numero, resultat: c.resultat, dateValidite: c.dateValidite } };
      const forcageLeve = !!d.forcage; delete suivant.forcage;
      if (collection === 'mesures') { suivant.etalonnage = c.dateRealisation; suivant.peremption = c.dateProchainControle; }
      if (calc.etat !== (d.statut ?? null) || forcageLeve) noterEtat(collection, code, d.statut ?? null, calc.etat, `Certificat n° ${c.numero} enregistré — prochaine échéance le ${c.dateProchainControle}${forcageLeve ? ' — forçage de l\'état levé' : ''}`, user.nom);
      Object.assign(rec, { data: suivant, version: rec.version + 1, updatedAt: tick() });
      journal(user, 'certificat_added', { collection, recordId: code, detail: { id, numero: c.numero, resultat: c.resultat } });
      sauver();
      return { certificat: certifApi(x, jour), equipement: toApi(rec) };
    },
    certificats: async (collection, code) => {
      const user = actuel(); lectureControle(user, collection); recalculerEtats();
      const jour = jourCtrl(); const rec = (etat.records[collection] || {})[code]; const d = rec && !rec.deleted ? normaliserControle(collection, rec.data) : null;
      return {
        certificats: certifs().filter((x) => x.collection === collection && x.code === code).sort((a, b) => (a.dateRealisation < b.dateRealisation ? 1 : a.dateRealisation > b.dateRealisation ? -1 : a.ajouteLe < b.ajouteLe ? 1 : -1)).map((x) => certifApi(x, jour)),
        echeanceEnCours: d && dateValide(d.prochainControle) ? { echeancePrevue: d.prochainControle, suivi: suiviDelai({ echeancePrevue: d.prochainControle, dateRealisation: null, aujourdhui: jour }) } : null,
        etat: d?.statut ?? null, prochainControle: d?.prochainControle ?? '', periodicite: d?.periodicite ?? '', aujourdhui: jour, toleranceJours: TOLERANCE_DEFAUT_JOURS, tailleMaxMo: 10,
        forcage: d?.forcage ?? null, etatCalcule: d ? (etatControle({ prochainControle: d.prochainControle, dernier: dernierCertif(collection, code), aujourdhui: jour, tolerance: TOLERANCE_DEFAUT_JOURS })?.etat ?? null) : null,
      };
    },
    /* ───── corrections, annulation et forçage de l'état : super administrateur seul (mêmes règles que le serveur) ───── */
    corrigerCertificat: async (id, b = {}) => {
      const user = actuel(); if (!user.superAdmin) throw err(403, 'Réservé au super administrateur.');
      const x = certifs().find((c) => c.id === id); if (!x) throw err(404, 'Certificat introuvable.');
      const rec = (etat.records[x.collection] || {})[x.code]; if (!rec || rec.deleted) throw err(404, 'Équipement introuvable.');
      if (x.annule) throw err(409, 'Ce certificat est annulé : il ne peut plus être corrigé.');
      const jour = jourCtrl(); const d = normaliserControle(x.collection, rec.data);
      const v = validerCorrection(b, { periodicite: d.periodicite, aujourdhui: jour }); if (v.erreur) throw err(400, v.erreur);
      const c = v.valeur; const val = (o) => ({ dateRealisation: o.dateRealisation, organisme: o.organisme, numero: o.numero, resultat: o.resultat, dateValidite: o.dateValidite || '', dateProchainControle: o.dateProchainControle, commentaire: o.commentaire || '' });
      const avant = val(x);
      if (JSON.stringify(avant) === JSON.stringify(c)) throw err(400, 'Aucune modification : les valeurs saisies sont identiques à celles du certificat.');
      const dernier = certifs().filter((y) => y.collection === x.collection && y.code === x.code && !y.annule).pop();
      Object.assign(x, c);
      (x.corrections ||= []).push({ id: x.corrections.length + 1, at: new Date().toISOString(), type: 'correction', motif: v.motif, par: user.nom, avant, apres: { ...c } });
      const suivant = { ...d };
      if (dernier?.id === id) {
        Object.assign(suivant, { prochainControle: c.dateProchainControle, dernierControle: c.dateRealisation, dernierCertificat: { id, numero: c.numero, resultat: c.resultat, dateValidite: c.dateValidite } });
        if (x.collection === 'mesures') { suivant.etalonnage = c.dateRealisation; suivant.peremption = c.dateProchainControle; }
      }
      const calc = etatEffectif({ prochainControle: suivant.prochainControle, dernier: dernierCertif(x.collection, x.code), aujourdhui: jour, tolerance: TOLERANCE_DEFAUT_JOURS, forcage: suivant.forcage });
      if (calc?.expire) delete suivant.forcage; if (calc) suivant.statut = calc.etat;
      noterEtat(x.collection, x.code, d.statut ?? null, suivant.statut ?? d.statut, `Certificat n° ${c.numero} corrigé par ${user.nom} (motif : ${v.motif})${calc ? ` — état : ${calc.etat}${calc.force ? ' (forcé)' : ''}` : ''}`, user.nom);
      Object.assign(rec, { data: suivant, version: rec.version + 1, updatedAt: tick() });
      journal(user, 'certificat_corrige', { collection: x.collection, recordId: x.code, detail: { id, motif: v.motif } });
      sauver();
      return { certificat: certifApi(x, jour), equipement: toApi(rec) };
    },
    annulerCertificat: async (id, b = {}) => {
      const user = actuel(); if (!user.superAdmin) throw err(403, 'Réservé au super administrateur.');
      const v = validerAnnulation(b); if (v.erreur) throw err(400, v.erreur);
      const x = certifs().find((c) => c.id === id); if (!x) throw err(404, 'Certificat introuvable.');
      const rec = (etat.records[x.collection] || {})[x.code]; if (!rec || rec.deleted) throw err(404, 'Équipement introuvable.');
      if (x.annule) throw err(409, 'Ce certificat est déjà annulé.');
      const jour = jourCtrl(); const d = normaliserControle(x.collection, rec.data);
      const avant = { dateRealisation: x.dateRealisation, organisme: x.organisme, numero: x.numero, resultat: x.resultat, dateValidite: x.dateValidite || '', dateProchainControle: x.dateProchainControle, commentaire: x.commentaire || '' };
      const estDernier = certifs().filter((y) => y.collection === x.collection && y.code === x.code && !y.annule).pop()?.id === id;
      x.annule = true;
      (x.corrections ||= []).push({ id: x.corrections.length + 1, at: new Date().toISOString(), type: 'annulation', motif: v.motif, par: user.nom, avant: { ...avant, annule: false }, apres: { ...avant, annule: true } });
      const suivant = { ...d };
      if (estDernier) {
        const prec = certifs().filter((y) => y.collection === x.collection && y.code === x.code && !y.annule).pop();
        if (prec) {
          suivant.dernierControle = prec.dateRealisation;
          suivant.dernierCertificat = { id: prec.id, numero: prec.numero, resultat: prec.resultat, dateValidite: prec.dateValidite || '' };
          if (x.collection === 'mesures') suivant.etalonnage = prec.dateRealisation;
        } else { delete suivant.dernierControle; delete suivant.dernierCertificat; }
        suivant.prochainControle = dateValide(x.echeancePrevue) ? x.echeancePrevue : (prec?.dateProchainControle || d.prochainControle);
        if (x.collection === 'mesures') suivant.peremption = suivant.prochainControle;
      }
      const calc = etatEffectif({ prochainControle: suivant.prochainControle, dernier: dernierCertif(x.collection, x.code), aujourdhui: jour, tolerance: TOLERANCE_DEFAUT_JOURS, forcage: suivant.forcage });
      if (calc?.expire) delete suivant.forcage; if (calc) suivant.statut = calc.etat;
      noterEtat(x.collection, x.code, d.statut ?? null, suivant.statut ?? d.statut, `Certificat n° ${x.numero} annulé par ${user.nom} (motif : ${v.motif})${calc ? ` — état : ${calc.etat}${calc.force ? ' (forcé)' : ''}` : ''}`, user.nom);
      Object.assign(rec, { data: suivant, version: rec.version + 1, updatedAt: tick() });
      journal(user, 'certificat_annule', { collection: x.collection, recordId: x.code, detail: { id, numero: x.numero, motif: v.motif } });
      sauver();
      return { certificat: certifApi(x, jour), equipement: toApi(rec) };
    },
    forcerEtat: async (b = {}) => {
      const user = actuel(); if (!user.superAdmin) throw err(403, 'Réservé au super administrateur.');
      const { collection, code } = b;
      if (!estCollectionControle(collection)) throw err(400, 'collection attendue : controles ou mesures.');
      const jour = jourCtrl(); const v = validerForcage(b, { aujourdhui: jour }); if (v.erreur) throw err(400, v.erreur);
      const rec = (etat.records[collection] || {})[code]; if (!rec || rec.deleted) throw err(404, 'Équipement introuvable.');
      const d = normaliserControle(collection, rec.data);
      const calcule = etatControle({ prochainControle: d.prochainControle, dernier: dernierCertif(collection, code), aujourdhui: jour, tolerance: TOLERANCE_DEFAUT_JOURS });
      if (!calcule) throw err(400, "Renseignez d'abord la date de prochain contrôle de l'équipement : sans elle, aucun état n'est calculé.");
      if (v.valeur.etat === calcule.etat) throw err(400, `L'état calculé est déjà « ${calcule.etat} » : aucun forçage nécessaire.`);
      const forcage = { ...v.valeur, par: user.id, parNom: user.nom, le: new Date().toISOString() };
      noterEtat(collection, code, d.statut ?? null, forcage.etat, `État forcé à « ${forcage.etat} » par ${forcage.parNom} (état calculé : ${calcule.etat}) — motif : ${forcage.motif} — ${forcage.jusqua ? `maintenu jusqu'au ${forcage.jusqua}` : 'maintenu jusqu\'à sa levée'}`, user.nom);
      Object.assign(rec, { data: { ...d, forcage, statut: forcage.etat }, version: rec.version + 1, updatedAt: tick() });
      journal(user, 'etat_force', { collection, recordId: code, detail: { etat: forcage.etat, calcule: calcule.etat, motif: forcage.motif, jusqua: forcage.jusqua } });
      sauver();
      return { equipement: toApi(rec) };
    },
    leverForcage: async (b = {}) => {
      const user = actuel(); if (!user.superAdmin) throw err(403, 'Réservé au super administrateur.');
      const { collection, code } = b;
      if (!estCollectionControle(collection)) throw err(400, 'collection attendue : controles ou mesures.');
      const rec = (etat.records[collection] || {})[code]; if (!rec || rec.deleted) throw err(404, 'Équipement introuvable.');
      const d = normaliserControle(collection, rec.data);
      if (!d.forcage) throw err(409, 'Aucun forçage en cours sur cet équipement.');
      const suivant = { ...d }; delete suivant.forcage;
      const calc = etatEffectif({ prochainControle: suivant.prochainControle, dernier: dernierCertif(collection, code), aujourdhui: jourCtrl(), tolerance: TOLERANCE_DEFAUT_JOURS });
      if (calc) suivant.statut = calc.etat;
      noterEtat(collection, code, d.statut ?? null, suivant.statut ?? d.statut, `Forçage de l'état levé par ${user.nom}${calc ? ` — état : ${calc.etat}` : ''}`, user.nom);
      Object.assign(rec, { data: suivant, version: rec.version + 1, updatedAt: tick() });
      journal(user, 'etat_force_leve', { collection, recordId: code, detail: { etatForce: d.forcage.etat, nouvelEtat: suivant.statut } });
      sauver();
      return { equipement: toApi(rec) };
    },
    journalControle: async (collection, code) => { const user = actuel(); lectureControle(user, collection); return journalCtrl().filter((j) => j.collection === collection && j.code === code).map(({ collection: c0, code: c1, ...j }) => { void c0; void c1; return j; }); },
    syntheseControles: async ({ du = '', au = '' } = {}) => {
      const user = actuel(); recalculerEtats();
      const permises = Object.keys(COLLECTIONS_CONTROLE).filter((c) => peutConsulterControles(user, c));
      if (!permises.length) throw err(403, "Vous n'avez pas accès à ces données.");
      if ((du && !dateValide(du)) || (au && !dateValide(au))) throw err(400, 'Période invalide (AAAA-MM-JJ).');
      const jour = jourCtrl();
      const equipements = permises.flatMap((c) => Object.values(etat.records[c] || {}).filter((r) => !r.deleted).map((r) => { const d = normaliserControle(c, r.data); return { collection: c, code: r.id, nom: d.nom || '', prochainControle: d.prochainControle || '', statut: d.statut || '' }; }));
      const vivants = new Set(equipements.map((e) => `${e.collection}|${e.code}`));
      const lignes = echeancesSuivies({ certificats: certifs().filter((x) => !x.annule && vivants.has(`${x.collection}|${x.code}`)).map((x) => ({ collection: x.collection, equipCode: x.code, echeancePrevue: x.echeancePrevue, dateRealisation: x.dateRealisation })), equipements, aujourdhui: jour });
      const noms = new Map(equipements.map((e) => [`${e.collection}|${e.code}`, e.nom]));
      return { aujourdhui: jour, indicateur: indicateurDelais(lignes, { du, au }),
        nonRealises: lignes.filter((l) => l.code === 'non_realise').sort((a, b) => b.joursRetard - a.joursRetard).slice(0, 50).map((l) => ({ collection: l.collection, code: l.equipCode, nom: noms.get(`${l.collection}|${l.equipCode}`) || '', echeancePrevue: l.echeancePrevue, joursRetard: l.joursRetard })),
        sansDate: equipements.filter((e) => !dateValide(e.prochainControle)).length,
        parEtat: equipements.reduce((o, e) => { const k = e.statut || 'Non renseigné'; o[k] = (o[k] || 0) + 1; return o; }, {}) };
    },

    /* ───── administration (consultation seulement) ───── */
    users: async () => {
      const user = actuel(); if (!user.super_admin) throw err(403, 'Accès réservé au super administrateur.');
      return { users: comptes.map((u) => ({ ...publicUser(u), createdAt: null })) };
    },
    annuaire: async () => ({ users: comptes.filter((u) => u.actif !== false).map((u) => ({ id: u.id, nom: u.nom || u.id, role: u.role })) }),
    createUser: async () => { throw err(403, DEMO_BLOQUEE); },
    updateUser: async () => { throw err(403, DEMO_BLOQUEE); },
    deleteUser: async () => { throw err(403, DEMO_BLOQUEE); },
    audit: async (limit = 200) => {
      const user = actuel(); if (!user.super_admin) throw err(403, 'Accès réservé au super administrateur.');
      return { entries: [...etat.audit].reverse().slice(0, Math.min(limit, 1000)) };
    },

    /* ───── écran de connexion : profils de démonstration ───── */
    personnalisation: async () => ({ demo: true }),
    demo: async () => ({ demo: true, statique: true, resetHeures: 0,
      comptes: comptes.map(({ id, nom, role, password, description }) => ({ id, nom, role, motDePasse: password, description })) }),

    // pour les tests : état interne et remise à zéro
    notifications: async () => {
      const user = actuel(); const miennes = (etat.notifications || []).filter((n) => n.userId === user.id);
      return { items: miennes.slice(0, 50).map(({ userId, ...n }) => { void userId; return n; }), nonLues: miennes.filter((n) => !n.lu).length };
    },
    marquerLues: async (b = {}) => {
      const user = actuel();
      const ids = Array.isArray(b.ids) ? b.ids.map(Number) : null;
      if (b.tout !== true && !(ids && ids.length)) throw err(400, 'ids ou tout attendu.');
      for (const n of etat.notifications || []) if (n.userId === user.id && (b.tout === true || ids.includes(n.id))) n.lu = true;
      sauver(); return { ok: true };
    },
    _reinitialiser: () => { etat = initial(); appliquerDroits(); majProfils(); sauver(); },
    _etat: () => etat,
  };
  recalculerEtats();
  return api;
}

// Le type d'une image est déterminé par son contenu (signature), jamais par ce qu'annonce le navigateur.
async function octets(blob, n) {
  const part = blob.slice(0, n);
  if (part.arrayBuffer) return new Uint8Array(await part.arrayBuffer());
  return new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result)); r.onerror = () => ko(r.error); r.readAsArrayBuffer(part); });
}
// mêmes règles que le serveur (files.js) pour les documents des rapports d'activité
function depotRapportRefuse(user, rec, collection = 'rapports') {
  if (collection === 'demandes') return depotDemandeRefuse(user, rec);
  if (collection === 'planning') return null;
  if (collection === 'contrats' || collection === 'cahiers') return null;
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

export async function detecterImage(blob) {
  const b = await octets(blob, 12);
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image/png';
  const t = (i, s) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (t(0, 'RIFF') && t(8, 'WEBP')) return 'image/webp';
  return null;
}
