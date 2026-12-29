/*
 * Import Excel des comptes utilisateurs (Administration → Import de données → Utilisateurs).
 *
 *   genererModeleUtilisateurs(ExcelJS, ctx)        -> classeur modèle : feuille « Utilisateurs » + « Aide et valeurs »
 *   lireUtilisateurs(ExcelJS, buffer)              -> lignes brutes (une seule feuille, quel que soit son nom)
 *   preparerUtilisateurs(lecture, ctx, options)    -> comptes prêts à créer / mettre à jour + erreurs ligne par ligne
 *   genererIdentifiants(ExcelJS, resultats)        -> classeur des mots de passe provisoires à remettre aux utilisateurs
 *
 * ctx : { units, systemsList, profils (catalogue nom -> { volets, tousSystemes, toutesUnites }), existants (comptes actuels) }
 * Une ligne = un compte sur une unité. Un compte présent sur plusieurs unités : plusieurs lignes avec le même identifiant
 * (ou plusieurs unités séparées par « ; » dans la même cellule). Les droits sont ceux du profil sur chaque unité.
 * Les en-têtes anglais du modèle d'origine (Full name, Username, Profile, Email, Operational unit, Systems) sont acceptés.
 */
import { norm, lireClasseur, lireChoix } from './importExcel.js';

const NAVY = 'FF2B3593';
const C = (k, h, ex, o = {}) => ({ k, h, ex, t: 'txt', ...o });

export const FEUILLE_UTILISATEURS = {
  cle: 'utilisateurs', nom: 'Utilisateurs',
  but: 'Un compte par ligne. Pour donner à une même personne plusieurs unités, répétez la ligne avec le même identifiant (ou séparez les unités par « ; »). Les droits (modules) sont ceux du profil ; les systèmes se séparent par « ; » (« Tous » = tous les systèmes). Un mot de passe provisoire est créé pour chaque nouveau compte : l\'utilisateur le change à sa première connexion.',
  cols: [
    C('nom', 'Nom complet', 'Karim Belaïd', { req: true, alias: ['full name', 'nom et prenom', 'nom'] }),
    C('id', 'Identifiant', 'karim.belaid', { req: true, alias: ['username', 'login', 'utilisateur', 'nom d utilisateur'] }),
    C('profil', 'Profil', 'Technicien', { req: true, t: 'profil', alias: ['profile', 'role'] }),
    C('email', 'E-mail', 'karim.belaid@setram.dz', { alias: ['email', 'e mail', 'mail', 'adresse e mail'] }),
    C('unite', 'Unité opérationnelle', 'Alger', { t: 'unite', alias: ['operational unit', 'unite', 'unites', 'uo', 'unit'] }),
    C('systemes', 'Systèmes', 'CFO; LAC', { alias: ['systems', 'systemes (codes separes par ;)', 'system', 'systeme'] }),
    C('pw', 'Mot de passe provisoire', 'laisser vide : créé automatiquement', { alias: ['mot de passe', 'password', 'mdp'] }),
  ],
};

const ID_RE = /^[a-z0-9._-]{3,40}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOUS = new Set(['*', 'tous', 'tout', 'all', 'tous les systemes', 'toutes']);
export const normId = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');

// Mot de passe provisoire : 12 caractères, lettres et chiffres (sans caractères ambigus 0/O, 1/l/I)
export function motDePasseProvisoire(aleatoire = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  const L = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', D = '23456789', T = L + D;
  for (;;) {
    const r = aleatoire(12); const pw = [...r].map((x) => T[x % T.length]).join('');
    if (/[A-Za-z]/.test(pw) && /[0-9]/.test(pw)) return pw;
  }
}

function choix(ctx) { return { profil: Object.keys(ctx.profils), unite: ctx.units }; }

/* ───────── Modèle ───────── */
export function genererModeleUtilisateurs(ExcelJS, ctx) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'GMAO SETRAM'; wb.created = new Date();
  const f = FEUILLE_UTILISATEURS; const listes = choix(ctx);
  const ws = wb.addWorksheet(f.nom, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = f.cols.map((c) => ({ width: Math.max(18, c.h.length + 6) }));
  f.cols.forEach((c, i) => {
    const cell = ws.getRow(1).getCell(i + 1);
    cell.value = c.h + (c.req ? ' *' : '');
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    const l = listes[c.t === 'profil' ? 'profil' : c.t === 'unite' ? 'unite' : ''];
    const formule = l ? `"${l.join(',')}"` : null;
    if (formule && formule.length <= 250) {
      for (let r = 2; r <= 500; r++) ws.getCell(r, i + 1).dataValidation = { type: 'list', allowBlank: true, formulae: [formule], showErrorMessage: false };
    }
  });
  ws.getRow(1).height = 24;

  const aide = wb.addWorksheet('Aide et valeurs', { views: [{ showGridLines: false }] });
  aide.columns = [{ width: 26 }, { width: 22 }, { width: 46 }];
  aide.mergeCells('A1:C1'); aide.getCell('A1').value = 'GMAO SETRAM — Import des comptes utilisateurs'; aide.getCell('A1').font = { size: 14, bold: true, color: { argb: NAVY } };
  aide.mergeCells('A2:C2'); aide.getCell('A2').value = f.but; aide.getCell('A2').alignment = { wrapText: true, vertical: 'top' }; aide.getRow(2).height = 64;
  const tete = aide.getRow(4); ['Profil', 'Unité opérationnelle', 'Systèmes (code — désignation)'].forEach((t, i) => { const c = tete.getCell(i + 1); c.value = t; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; });
  const n = Math.max(listes.profil.length, ctx.units.length, ctx.systemsList.length);
  for (let i = 0; i < n; i++) {
    const s = ctx.systemsList[i];
    aide.addRow([listes.profil[i] || '', ctx.units[i] || '', s ? `${s[0]} — ${s[1]}` : '']);
  }
  return wb;
}

/* ───────── Lecture ───────── */
export const lireUtilisateurs = (ExcelJS, buffer) => lireClasseur(ExcelJS, buffer, 'utilisateurs', { defs: [FEUILLE_UTILISATEURS], uneFeuille: true });

/* ───────── Contrôle et préparation ───────── */
export function preparerUtilisateurs(lecture, ctx, { onConflict = 'skip' } = {}) {
  const maj = onConflict === 'update';
  const f = FEUILLE_UTILISATEURS; const nomF = f.nom;
  const erreurs = []; const avertissements = [];
  const err = (ligne, col, msg) => erreurs.push({ feuille: nomF, ligne, message: col ? `colonne « ${col} » : ${msg}` : msg });
  const warn = (ligne, msg) => avertissements.push({ feuille: nomF, ligne, message: msg });
  const fe = lecture.feuilles.utilisateurs;
  const resume = { lignes: 0, nouveaux: 0, existants: 0, modifies: 0 };
  if (!fe || fe.vide) {
    erreurs.push({ feuille: '', ligne: 0, message: `Aucun compte à importer : aucune feuille ne contient les en-têtes attendus (${f.cols.filter((c) => c.req).map((c) => c.h).join(', ')}) avec au moins une ligne remplie. Partez du modèle.` });
    return { comptes: [], erreurs, avertissements, resume, onConflict };
  }
  if (fe.manquantes.length) err(0, null, `colonne(s) obligatoire(s) introuvable(s) dans la ligne d'en-tête : ${fe.manquantes.join(', ')}`);
  resume.lignes = fe.lignes.length;
  const noms = Object.keys(ctx.profils);
  const sysParCle = new Map(); ctx.systemsList.forEach(([c, n]) => { sysParCle.set(norm(c), c); sysParCle.set(norm(n), c); });
  const tousSys = ctx.systemsList.map(([c]) => c);
  const existants = new Map((ctx.existants || []).map((u) => [u.id, u]));
  const comptes = new Map();    // identifiant -> compte en préparation

  for (const { ligne, brut } of fe.lignes) {
    const v = {}; let ok = true;
    for (const c of f.cols) {
      const raw = brut[c.k];
      if (raw === '' || raw === undefined) { if (c.req) { err(ligne, c.h, 'valeur obligatoire manquante'); ok = false; } continue; }
      v[c.k] = raw instanceof Date ? '' : String(raw).trim();
    }
    if (!ok) continue;
    // identifiant
    const id = normId(v.id);
    if (!ID_RE.test(id)) { err(ligne, 'Identifiant', `« ${v.id} » : 3 à 40 caractères (lettres sans accent, chiffres, point, tiret), ex. karim.belaid`); continue; }
    if (id !== String(v.id).trim()) warn(ligne, `identifiant « ${v.id} » enregistré sous la forme « ${id} »`);
    // profil
    let role;
    if (/^super\s*admin/i.test(v.profil)) { err(ligne, 'Profil', 'le profil Super Admin ne s\'importe pas : donnez-le depuis l\'écran des comptes'); continue; }
    try { role = lireChoix(v.profil, noms, { 'charge de maintenance': 'Chargé système', responsable: 'Responsable système', magasinier: 'Gestionnaire de stock' }); } catch (e) { err(ligne, 'Profil', e.message); continue; }
    const profil = ctx.profils[role];
    // e-mail
    if (v.email && !EMAIL_RE.test(v.email)) { err(ligne, 'E-mail', `« ${v.email} » n'est pas une adresse valide`); continue; }
    // unités
    const unites = [];
    for (const t of String(v.unite || '').split(/[;,|/\n]/).map((x) => x.trim()).filter(Boolean)) {
      try { const u = lireChoix(t, ctx.units); if (!unites.includes(u)) unites.push(u); } catch (e) { err(ligne, 'Unité opérationnelle', e.message); ok = false; break; }
    }
    if (!ok) continue;
    if (!unites.length && !profil.toutesUnites) { err(ligne, 'Unité opérationnelle', `valeur obligatoire pour le profil ${role}`); continue; }
    // systèmes
    let systemes = [];
    for (const t of String(v.systemes || '').split(/[;,|/\n]/).map((x) => x.trim()).filter(Boolean)) {
      if (TOUS.has(norm(t)) || t === '*') { systemes = [...tousSys]; continue; }
      const c = sysParCle.get(norm(t));
      // base vide (aucun système) : le code est gardé tel quel ; il s'appliquera quand le système du même code sera créé
      if (!tousSys.length && t.length <= 40) { const code = t.toUpperCase(); if (!systemes.includes(code)) { systemes.push(code); warn(ligne, `système « ${code} » pas encore créé : utilisez exactement ce code à l'import des équipements`); } continue; }
      if (!c) { err(ligne, 'Systèmes', `« ${t} » est un système inconnu (choix : ${tousSys.join(', ')})`); ok = false; break; }
      if (!systemes.includes(c)) systemes.push(c);
    }
    if (!ok) continue;
    if (v.pw && (v.pw.length < 10 || !/[A-Za-z]/.test(v.pw) || !/[0-9]/.test(v.pw))) { err(ligne, 'Mot de passe provisoire', '10 caractères minimum, avec au moins une lettre et un chiffre (ou laissez vide)'); continue; }
    if (v.pw && v.pw.toLowerCase() === id) { err(ligne, 'Mot de passe provisoire', 'ne doit pas être l\'identifiant'); continue; }

    // plusieurs lignes pour un même identifiant : mêmes nom / profil / e-mail, unités cumulées
    let c = comptes.get(id);
    if (c) {
      if (norm(c.nom) !== norm(v.nom)) { err(ligne, 'Nom complet', `« ${v.nom} » diffère de la ligne ${c.ligne} (« ${c.nom} ») pour l'identifiant ${id}`); continue; }
      if (c.role !== role) { err(ligne, 'Profil', `« ${role} » diffère de la ligne ${c.ligne} (« ${c.role} ») pour l'identifiant ${id} : un compte n'a qu'un profil`); continue; }
      if (v.email && c.email && norm(v.email) !== norm(c.email)) { err(ligne, 'E-mail', `diffère de la ligne ${c.ligne} pour l'identifiant ${id}`); continue; }
      if (v.email) c.email = v.email;
      if (v.pw) c.pw = v.pw;
    } else {
      c = { ligne, id, nom: v.nom, role, email: v.email || '', pw: v.pw || '', parUnite: {}, profil };
      comptes.set(id, c);
    }
    const cibles = profil.toutesUnites ? ctx.units : unites;
    for (const u of cibles) c.parUnite[u] = [...new Set([...(c.parUnite[u] || []), ...systemes])];   // même unité sur 2 lignes : systèmes cumulés
  }

  const sortie = [];
  for (const c of comptes.values()) {
    const droits = {};
    for (const [u, sys] of Object.entries(c.parUnite)) droits[u] = { systems: c.profil.tousSystemes ? ['*'] : sys, volets: [...c.profil.volets] };
    if (!c.profil.tousSystemes && Object.values(droits).some((d) => !d.systems.length)) warn(c.ligne, `${c.id} : aucun système indiqué — le compte ne verra aucun système tant que vous ne lui en donnez pas (colonne Systèmes, ou écran des comptes)`);
    const ex = existants.get(c.id);
    const compte = { ligne: c.ligne, id: c.id, nom: c.nom, role: c.role, email: c.email, droits, unites: Object.keys(droits) };
    if (ex) {
      if (ex.superAdmin) { err(c.ligne, 'Identifiant', `${c.id} est un super administrateur : il ne se modifie pas par import`); continue; }
      if (maj) { sortie.push({ ...compte, action: 'modifier' }); resume.modifies++; } else { resume.existants++; }
    } else {
      sortie.push({ ...compte, action: 'creer', password: c.pw || null }); resume.nouveaux++;
    }
  }
  for (const nom of lecture.inconnues || []) if (nom) warn(0, `feuille « ${nom} » non reconnue : ignorée`);
  erreurs.sort((a, b) => a.ligne - b.ligne); avertissements.sort((a, b) => a.ligne - b.ligne);
  return { comptes: sortie, erreurs, avertissements, resume, onConflict };
}

/* ───────── Identifiants provisoires à remettre ───────── */
export function genererIdentifiants(ExcelJS, resultats) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Identifiants provisoires');
  ws.columns = [{ header: 'Nom complet', width: 28 }, { header: 'Identifiant', width: 22 }, { header: 'Mot de passe provisoire', width: 24 }, { header: 'Profil', width: 22 }, { header: 'Unité(s)', width: 34 }];
  ws.getRow(1).font = { bold: true };
  for (const r of resultats.filter((x) => x.ok && x.action === 'creer')) ws.addRow([r.nom, r.id, r.password, r.role, r.unites.join(', ')]);
  ws.addRow([]);
  ws.addRow(['À remettre à chaque utilisateur de façon confidentielle. Le mot de passe doit être changé à la première connexion. Détruisez ce fichier ensuite.']);
  return wb;
}
