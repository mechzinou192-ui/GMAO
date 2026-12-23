import { createDemoApi } from './demo/apiDemo.js';

// Client d'API. Les cookies de session sont httpOnly : le JavaScript n'a jamais accès au jeton.
const SILENT_401 = ['/auth/login', '/auth/me'];

// Identifiant de requête : envoyé au serveur et repris dans ses journaux (une erreur se retrouve en une recherche)
const nouvelId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

const call = async (method, path, body) => {
  let r;
  const rid = nouvelId();
  try {
    r = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gmao', 'X-Request-Id': rid },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error('Serveur injoignable.'), { network: true });
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && !SILENT_401.includes(path)) window.dispatchEvent(new Event('gmao:unauth'));
    // format d'erreur du serveur : { error: { code, message, details?, requestId } } (ancien format { error: "texte" } accepté)
    const e = json.error && typeof json.error === 'object' ? json.error : { message: json.error };
    let message = e.message || 'Erreur ' + r.status;
    if (r.status === 429 && !e.message) message = 'Trop de requêtes. Réessayez dans ' + (r.headers.get('Retry-After') || 'quelques') + ' s.';
    throw Object.assign(new Error(message), { ...json, status: r.status, code: e.code, details: e.details, requestId: e.requestId || rid,
      retryAfter: Number(r.headers.get('Retry-After')) || undefined });
  }
  return json;
};

// Envoi d'un fichier brut (police) : même gestion d'erreurs que call()
const appelBinaire = async (path, buffer) => {
  let r;
  try {
    r = await fetch('/api' + path, { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Requested-With': 'gmao', 'X-Request-Id': nouvelId() }, body: buffer });
  } catch { throw Object.assign(new Error('Serveur injoignable.'), { network: true }); }
  const json = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event('gmao:unauth'));
    const e = json.error && typeof json.error === 'object' ? json.error : { message: json.error };
    throw Object.assign(new Error(r.status === 413 ? 'Fichier trop volumineux (3 Mo maximum).' : e.message || 'Erreur ' + r.status), { status: r.status });
  }
  return json;
};

const apiReel = {
  login: (id, password, remember) => call('POST', '/auth/login', { id, password, remember }),
  logout: () => call('POST', '/auth/logout'),
  me: () => call('GET', '/auth/me'),
  personnalisation: () => call('GET', '/personnalisation'),
  enregistrerPersonnalisation: (body) => call('PUT', '/personnalisation', body),
  ajouterPolice: (nom, buffer) => appelBinaire('/personnalisation/polices?nom=' + encodeURIComponent(nom), buffer),
  supprimerPolice: (id) => call('DELETE', '/personnalisation/polices/' + id),
  ajouterModele: (nom, buffer) => appelBinaire('/personnalisation/modele?nom=' + encodeURIComponent(nom), buffer),
  supprimerModele: () => call('DELETE', '/personnalisation/modele'),
  lireModele: async () => {
    const r = await fetch('/api/personnalisation/modele', { credentials: 'same-origin' });
    if (!r.ok) throw new Error('Modèle Excel illisible (erreur ' + r.status + ').');
    return r.arrayBuffer();
  },
  annuaire: () => call('GET', '/annuaire'),
  changePassword: (current, next) => call('POST', '/auth/change-password', { current, next }),

  list: (collection, since, opts = {}) =>
    call('GET', `/data/${collection}` + (since ? '?since=' + encodeURIComponent(since) : opts.fenetre ? '?fenetre=' + opts.fenetre : '')),
  save: (collection, id, { unit, system, data, version }) =>
    call('PUT', `/data/${collection}/${encodeURIComponent(id)}`, { unit, system, data, version }),
  remove: (collection, id) => call('DELETE', `/data/${collection}/${encodeURIComponent(id)}`),
  // numéros attribués par le serveur : { unit, variant, count } -> ["DI-ALG-2026-0001", ...]
  nextCodes: async (collection, { unit, variant, count = 1 } = {}) =>
    (await call('POST', `/data/${collection}/next-code`, { unit, variant, count })).codes,
  // instance de démonstration ? (comptes publics à afficher sur l'écran de connexion) — null sinon
  demo: async () => { try { const r = await fetch('/api/demo', { credentials: 'same-origin' }); return r.ok ? await r.json() : null; } catch { return null; } },
  // pièces jointes (photos) d'une DI ou d'un BT
  listFiles: async (collection, recordId) => (await call('GET', `/files?collection=${collection}&recordId=${encodeURIComponent(recordId)}`)).files,
  // noeud (équipements seulement) : code d'un sous-équipement ou d'un niveau plus profond ; vide = l'équipement lui-même
  // rubrique (pièces et équipements seulement) : 'fiche' (fiche technique) | 'obsolescence' (rapport) | 'remplacante' (nouvelle fiche)
  uploadFile: async (collection, recordId, blob, name, rubrique, noeud) => {
    let r;
    try {
      r = await fetch(`/api/files?collection=${collection}&recordId=${encodeURIComponent(recordId)}&name=${encodeURIComponent(name || 'photo.jpg')}` + (rubrique ? `&rubrique=${rubrique}` : '') + (noeud ? `&noeud=${encodeURIComponent(noeud)}` : ''), {
        method: 'POST', credentials: 'same-origin', body: blob, headers: { 'Content-Type': blob.type || 'application/octet-stream', 'X-Requested-With': 'gmao' } });
    } catch { throw Object.assign(new Error('Serveur injoignable.'), { network: true }); }
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error((json.error && json.error.message) || (typeof json.error === 'string' ? json.error : '') || 'Erreur ' + r.status), { status: r.status });
    return json;
  },
  deleteFile: (id) => call('DELETE', `/files/${id}`),
  fileUrl: (id, { telecharger = false } = {}) => `/api/files/${id}` + (telecharger ? '?telecharger=1' : ''),

  // contrôles réglementaires et étalonnages : certificats par périodicité (historique non modifiable)
  certificats: (collection, code) => call('GET', `/certificats?collection=${collection}&code=${encodeURIComponent(code)}`),
  journalControle: async (collection, code) => (await call('GET', `/certificats/journal?collection=${collection}&code=${encodeURIComponent(code)}`)).journal,
  syntheseControles: ({ du = '', au = '' } = {}) => call('GET', '/certificats/synthese' + (du || au ? `?du=${du}&au=${au}` : '')),
  creerCertificat: (body) => call('POST', '/certificats', body),
  // super administrateur : correction / annulation d'un certificat saisi par erreur, forçage manuel de l'état (motif obligatoire)
  corrigerCertificat: (id, body) => call('POST', `/certificats/${encodeURIComponent(id)}/corriger`, body),
  annulerCertificat: (id, body) => call('POST', `/certificats/${encodeURIComponent(id)}/annuler`, body),
  forcerEtat: (body) => call('POST', '/certificats/forcer-etat', body),
  leverForcage: (body) => call('POST', '/certificats/lever-forcage', body),
  // dépôt d'un fichier AVANT l'enregistrement du certificat : certId = UUID choisi par le poste
  uploadCertificat: async (collection, certId, blob, name) => {
    let r;
    try {
      r = await fetch(`/api/files?collection=certificats&parent=${collection}&recordId=${certId}&name=${encodeURIComponent(name || 'certificat')}`, {
        method: 'POST', credentials: 'same-origin', body: blob, headers: { 'Content-Type': blob.type || 'application/octet-stream', 'X-Requested-With': 'gmao' } });
    } catch { throw Object.assign(new Error('Serveur injoignable.'), { network: true }); }
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error((json.error && json.error.message) || (typeof json.error === 'string' ? json.error : '') || 'Erreur ' + r.status), { status: r.status });
    return json;
  },
  // import Excel : une seule transaction pour toutes les collections (tout ou rien)
  importExcel: (body) => call('POST', '/import', body),
  bulkImport: (collection, items) => call('POST', `/data/${collection}/bulk`, { items }),
  // repartir de zéro (super administrateur) : { confirmation, sauvegardeFaite, referentiels, numerotation }
  reinitialiser: (body) => call('POST', '/admin/reinitialiser', body),

  // notifications de la cloche : { items, nonLues } ; marquerLues({ ids } | { tout: true })
  notifications: () => call('GET', '/notifications'),
  marquerLues: (body) => call('POST', '/notifications/lues', body),
  users: () => call('GET', '/users'),
  createUser: (u) => call('POST', '/users', u),
  updateUser: (id, u) => call('PUT', `/users/${encodeURIComponent(id)}`, u),
  deleteUser: (id) => call('DELETE', `/users/${encodeURIComponent(id)}`),
  audit: (limit = 200) => call('GET', `/users/audit/log?limit=${limit}`),
};

// Site de démonstration statique (npm run build:demo) : le « serveur » tourne dans le navigateur. Sinon : vrai serveur.
export const api = __STATIC_DEMO__ ? createDemoApi() : apiReel;
