// Test de bout en bout : lance le serveur sur une base vierge et vérifie auth + droits.
// Usage : DATABASE_URL=postgres://... JWT_SECRET=... node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET ||= 'test-secret-test-secret-test-secret-1234567890';
process.env.ADMIN_INITIAL_PASSWORD = 'Initial2026pw';
process.env.FILES_DIR = `/tmp/gmao-test-files-${process.pid}`;
// Le serveur principal des tests enchaîne des centaines d'appels : limites hautes ici ; les limites elles-mêmes
// sont testées sur des instances dédiées (buildApp({ rateLimit })).
process.env.LOG_LEVEL ||= 'error'; process.env.RATE_LIMIT_GLOBAL_MAX ||= '100000'; process.env.RATE_LIMIT_WRITE_MAX ||= '100000'; process.env.RATE_LIMIT_COSTLY_MAX ||= '10000'; process.env.RATE_LIMIT_AUTH_MAX ||= '10000';

const { migrate, q, pool } = await import('../src/db.js');
const { buildApp, ensureAdmin } = await import('../src/index.js');
const { libelleEtatRapport } = await import('../src/rapports-core.js');

await q('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
await migrate();
await ensureAdmin();
const server = buildApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;

class Client {
  cookie = '';
  async call(method, path, body) {
    const r = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gmao', ...(this.cookie && { Cookie: this.cookie }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }
}

test.after(async () => { server.close(); await pool.end(); });

const admin = new Client(), tech = new Client(), anon = new Client();

test('connexion admin, changement de mot de passe obligatoire', async () => {
  let r = await admin.call('POST', '/auth/login', { id: 'admin', password: 'Initial2026pw' });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.mustChangePw, true);
  r = await admin.call('GET', '/data/equipements?unit=Alger');
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'MUST_CHANGE_PW');
  r = await admin.call('POST', '/auth/change-password', { current: 'Initial2026pw', next: 'court' });
  assert.equal(r.status, 400);
  r = await admin.call('POST', '/auth/change-password', { current: 'Initial2026pw', next: 'NouveauMdp2026!' });
  assert.equal(r.status, 200);
  assert.equal(r.body.user.mustChangePw, false);
});

test('mauvais mot de passe + verrouillage après 5 échecs', async () => {
  const c = new Client();
  for (let i = 0; i < 5; i++) {
    const r = await c.call('POST', '/auth/login', { id: 'admin', password: 'faux' });
    assert.equal(r.status, 401);
  }
  const r = await c.call('POST', '/auth/login', { id: 'admin', password: 'NouveauMdp2026!' });
  assert.equal(r.status, 423);
  await q("UPDATE users SET locked_until=NULL WHERE id='admin'");
});

test('routes protégées sans session / sans en-tête CSRF', async () => {
  assert.equal((await anon.call('GET', '/data/equipements?unit=Alger')).status, 401);
  const r = await fetch(base + '/auth/logout', { method: 'POST' });
  assert.equal(r.status, 403);
});

// (compte « tech » des tests de droits : profil Chargé système limité aux volets 0-1, pour tester le filtrage par volet)
test('création d’un compte avec droits limités (Alger, CFO, volets 0-1)', async () => {
  let r = await admin.call('POST', '/users', {
    id: 'k.belaid', nom: 'K. Belaïd', role: 'Chargé système', password: 'Tech2026motdepasse',
    droits: { Alger: { systems: ['CFO'], volets: [0, 1] } },
  });
  assert.equal(r.status, 201);
  r = await admin.call('POST', '/users', { id: 'x1', nom: 'X', password: 'Tech2026motdepasse', droits: { Paris: { systems: [], volets: [] } } });
  assert.equal(r.status, 400); // unité inconnue
  r = await tech.call('POST', '/auth/login', { id: 'k.belaid', password: 'Tech2026motdepasse' });
  assert.equal(r.body.user.mustChangePw, true);
  r = await tech.call('POST', '/auth/change-password', { current: 'Tech2026motdepasse', next: 'Technicien2026ok' });
  assert.equal(r.status, 200);
  assert.equal((await tech.call('GET', '/users')).status, 403);
});

test('le technicien ne peut écrire que dans son périmètre', async () => {
  const eq = { data: { nom: 'Transformateur T1' } };
  let r = await tech.call('PUT', '/data/equipements/EQ-1', { ...eq, unit: 'Alger', system: 'CFO' });
  assert.equal(r.status, 200);
  assert.equal((await tech.call('PUT', '/data/equipements/EQ-2', { ...eq, unit: 'Oran', system: 'CFO' })).status, 403);   // autre unité
  assert.equal((await tech.call('PUT', '/data/equipements/EQ-3', { ...eq, unit: 'Alger', system: 'VOIE' })).status, 403); // autre système
  assert.equal((await tech.call('PUT', '/data/bts/OT-1', { data: {}, unit: 'Alger', system: 'CFO' })).status, 403);       // volet 2 non accordé
  assert.equal((await tech.call('PUT', '/data/pieces/P-1', { data: { nom: 'x' }, unit: 'Alger' })).status, 403);           // volet 4 (magasin) non accordé
  assert.equal((await tech.call('PUT', '/data/pieces/P-1', { data: { nom: 'x' } })).status, 400);                         // magasin par unité : unité obligatoire
  assert.equal((await tech.call('PUT', '/data/intervenants/MT-1', { data: { nom: 'x' } })).status, 403);                  // volet 5 non accordé
  assert.equal((await tech.call('PUT', '/data/systemes/main', { data: { list: [] } })).status, 403);                     // systèmes : super administrateur seul (organigramme)
  assert.equal((await tech.call('PUT', '/data/arborescence/CFO.TST', { data: { system: 'CFO', code: 'TST', sub: 'Test' } })).status, 200);   // sous-système : volet 0 suffit
  assert.equal((await tech.call('POST', '/data/equipements/bulk', { items: [] })).status, 403);
  assert.equal((await tech.call('GET', '/data/inconnue')).status, 404);
});

test('création : un code déjà pris par un autre utilisateur est refusé (EXISTS)', async () => {
  const r = await tech.call('PUT', '/data/equipements/EQ-1', { data: { nom: 'doublon' }, unit: 'Alger', system: 'CFO' });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'EXISTS');
});

test('lecture filtrée côté serveur', async () => {
  await admin.call('PUT', '/data/equipements/EQ-VOIE', { data: { nom: 'Aiguillage' }, unit: 'Alger', system: 'VOIE' });
  await admin.call('PUT', '/data/equipements/EQ-ORAN', { data: { nom: 'Oran T' }, unit: 'Oran', system: 'CFO' });
  const a = await admin.call('GET', '/data/equipements');
  assert.equal(a.body.items.length, 3);
  const t = await tech.call('GET', '/data/equipements');
  assert.deepEqual(t.body.items.map(i => i.id), ['EQ-1']);
});

test('verrou optimiste : conflit 409 si version périmée', async () => {
  const cur = (await tech.call('GET', '/data/equipements?unit=Alger')).body.items[0];
  let r = await tech.call('PUT', '/data/equipements/EQ-1', { data: { nom: 'v2' }, unit: 'Alger', system: 'CFO', version: cur.version });
  assert.equal(r.status, 200);
  r = await tech.call('PUT', '/data/equipements/EQ-1', { data: { nom: 'v3' }, unit: 'Alger', system: 'CFO', version: cur.version });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'CONFLICT');
});

test('suppression logique + synchronisation par since', async () => {
  const before = (await tech.call('GET', '/data/equipements?unit=Alger')).body.serverTime;
  assert.equal((await tech.call('DELETE', '/data/equipements/EQ-1')).status, 200);
  const list = (await tech.call('GET', '/data/equipements?unit=Alger')).body.items;
  assert.equal(list.length, 0);
  const delta = (await tech.call('GET', '/data/equipements?unit=Alger&since=' + encodeURIComponent(before))).body.items;
  assert.equal(delta[0].deleted, true);
});

test('désactivation d’un compte : session coupée immédiatement', async () => {
  await admin.call('PUT', '/users/k.belaid', { actif: false });
  assert.equal((await tech.call('GET', '/auth/me')).status, 401);
});

test('import en masse + journal d’audit', async () => {
  let r = await admin.call('POST', '/data/organismes/bulk', { items: [{ id: 'ORG-01', data: { nom: 'VERITAS' } }] });
  assert.equal(r.body.imported, 1);
  r = await admin.call('GET', '/users/audit/log?limit=500');
  const actions = new Set(r.body.entries.map(e => e.action));
  for (const a of ['login', 'login_failed', 'user_created', 'create', 'update', 'delete', 'bulk_import', 'password_changed'])
    assert.ok(actions.has(a), 'audit manquant : ' + a);
});

// ───────────────────────── Numérotation par le serveur ─────────────────────────
const { formatCode, currentYear, SEQUENCES, unitAbbr } = await import('../src/numbering.js');
const YEAR = currentYear();

// comptes des tests de droits par volet : profil « Chargé système » (volets 0, 1, 2, 3, 5, 6 possibles), sauf profil précisé
async function newUser(id, droits, password = 'Motdepasse2026ok', role = 'Chargé système') {
  const r = await admin.call('POST', '/users', { id, nom: id, role, password: 'Provisoire2026ok', droits });
  assert.equal(r.status, 201);
  const c = new Client();
  assert.equal((await c.call('POST', '/auth/login', { id, password: 'Provisoire2026ok' })).status, 200);
  assert.equal((await c.call('POST', '/auth/change-password', { current: 'Provisoire2026ok', next: password })).status, 200);
  return c;
}

test('numérotation : format, séquence par unité, lot', async () => {
  let r = await admin.call('POST', '/data/dis/next-code', { unit: 'Alger' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.codes, [`DI-ALG-${YEAR}-0001`]);
  r = await admin.call('POST', '/data/dis/next-code', { unit: 'Alger' });
  assert.deepEqual(r.body.codes, [`DI-ALG-${YEAR}-0002`]);
  r = await admin.call('POST', '/data/dis/next-code', { unit: 'Oran' });          // compteur propre à chaque unité
  assert.deepEqual(r.body.codes, [`DI-ORN-${YEAR}-0001`]);
  r = await admin.call('POST', '/data/dis/next-code', { unit: 'Alger', count: 3 });
  assert.deepEqual(r.body.codes, [`DI-ALG-${YEAR}-0003`, `DI-ALG-${YEAR}-0004`, `DI-ALG-${YEAR}-0005`]);
});

test('numérotation : OT, OT préventif, plan, magasin et articles', async () => {
  const code = async (col, body) => (await admin.call('POST', `/data/${col}/next-code`, body)).body.codes[0];
  assert.equal(await code('bts', { unit: 'Sétif' }), `OT-SET-${YEAR}-0001`);
  assert.equal(await code('bts', { unit: 'Sétif', variant: 'prev' }), `OT-PREV-SET-${YEAR}-0001`);
  assert.equal(await code('bts', { unit: 'Sétif', variant: 'prev' }), `OT-PREV-SET-${YEAR}-0002`);
  assert.equal(await code('planning', { unit: 'Sidi Bel Abbès' }), 'PREV-SBA-0001');
  // magasin par unité : l'unité est dans le code et chaque unité a son compteur (comme les DI et les OT)
  assert.equal(await code('dss', { unit: 'Alger' }), `DS-ALG-${YEAR}-0001`);
  assert.equal(await code('bs', { unit: 'Alger' }), `BS-ALG-${YEAR}-0001`);
  assert.equal(await code('brs', { unit: 'Alger' }), `BR-ALG-${YEAR}-0001`);
  assert.equal(await code('decharges', { unit: 'Alger' }), `DCH-ALG-${YEAR}-0001`);
  assert.equal(await code('dss', { unit: 'Oran' }), `DS-ORN-${YEAR}-0001`);
  assert.equal(await code('dss', { unit: 'Alger' }), `DS-ALG-${YEAR}-0002`);
  assert.equal(await code('pieces', { unit: 'Alger', variant: 'P' }), 'P-ALG-001');
  assert.equal(await code('pieces', { unit: 'Oran', variant: 'O' }), 'O-ORN-001');
  assert.equal(await code('pieces', { unit: 'Oran', variant: 'P' }), 'P-ORN-001');
  assert.equal(await code('pieces', { unit: 'Alger', variant: 'P' }), 'P-ALG-002');
  assert.equal((await admin.call('POST', '/data/dss/next-code', {})).status, 400);       // unité de l'élément obligatoire
});

test('numérotation : 25 demandes simultanées donnent 25 numéros distincts', async () => {
  const results = await Promise.all(Array.from({ length: 25 }, () =>
    admin.call('POST', '/data/dis/next-code', { unit: 'Mostaganem' })));
  assert.ok(results.every(r => r.status === 200));
  const codes = results.map(r => r.body.codes[0]);
  assert.equal(new Set(codes).size, 25);
  assert.equal(codes.sort()[0], `DI-MST-${YEAR}-0001`);
  assert.equal(codes.sort()[24], `DI-MST-${YEAR}-0025`);
});

test('numérotation : un code déjà utilisé est sauté', async () => {
  await admin.call('PUT', `/data/dis/DI-OUA-${YEAR}-0001`, { data: { x: 1 }, unit: 'Ouargla', system: 'CFO' });
  await admin.call('PUT', `/data/dis/DI-OUA-${YEAR}-0002`, { data: { x: 1 }, unit: 'Ouargla', system: 'CFO' });
  const r = await admin.call('POST', '/data/dis/next-code', { unit: 'Ouargla' });
  assert.deepEqual(r.body.codes, [`DI-OUA-${YEAR}-0003`]);
});

test('numérotation : droits et validations', async () => {
  const u = await newUser('num.alger', { Alger: { systems: ['CFO'], volets: [1] } });
  let r = await u.call('POST', '/data/dis/next-code', { unit: 'Alger' });
  assert.equal(r.status, 200);
  assert.match(r.body.codes[0], new RegExp(`^DI-ALG-${YEAR}-\\d{4}$`));
  assert.equal((await u.call('POST', '/data/dis/next-code', { unit: 'Oran' })).status, 403);   // autre unité
  assert.equal((await u.call('POST', '/data/bts/next-code', { unit: 'Alger' })).status, 403);  // volet OT non accordé
  assert.equal((await u.call('POST', '/data/dss/next-code', { unit: 'Alger' })).status, 403);   // volet Magasin non accordé
  assert.equal((await u.call('POST', '/data/pieces/next-code', { unit: 'Alger', variant: 'P' })).status, 403);
  assert.equal((await admin.call('POST', '/data/dis/next-code', { unit: 'Paris' })).status, 400);
  assert.equal((await admin.call('POST', '/data/dis/next-code', {})).status, 400);             // unité obligatoire
  assert.equal((await admin.call('POST', '/data/dis/next-code', { unit: 'Alger', count: 0 })).status, 400);
  assert.equal((await admin.call('POST', '/data/dis/next-code', { unit: 'Alger', count: 1001 })).status, 400);
  assert.equal((await admin.call('POST', '/data/dis/next-code', { unit: 'Alger', count: 'a' })).status, 400);
  assert.equal((await admin.call('POST', '/data/pieces/next-code', { variant: 'Z' })).status, 404);
  assert.equal((await admin.call('POST', '/data/equipements/next-code', { unit: 'Alger' })).status, 404); // pas de numérotation serveur
  assert.equal((await anon.call('POST', '/data/dis/next-code', { unit: 'Alger' })).status, 401);
});

test('magasin par unité : chaque gestionnaire de stock ne voit et ne modifie que le magasin de son unité', async () => {
  const magAlg = await newUser('mag.alger', { Alger: { systems: ['*'], volets: [4] } }, 'Motdepasse2026ok', 'Gestionnaire de stock');
  const magOrn = await newUser('mag.oran', { Oran: { systems: ['*'], volets: [4] } }, 'Motdepasse2026ok', 'Gestionnaire de stock');
  const chargeAlg = await newUser('ot.alger.mag', { Alger: { systems: ['CFO'], volets: [2] } });
  assert.equal((await magAlg.call('PUT', '/data/pieces/P-MAG-ALG', { unit: 'Alger', data: { code: 'P-MAG-ALG', unit: 'Alger', nom: 'Fusible' } })).status, 200);
  assert.equal((await magOrn.call('PUT', '/data/pieces/P-MAG-ORN', { unit: 'Oran', data: { code: 'P-MAG-ORN', unit: 'Oran', nom: 'Fusible' } })).status, 200);
  assert.equal((await magOrn.call('PUT', '/data/pieces/P-MAG-X', { unit: 'Alger', data: { nom: 'x' } })).status, 403);        // magasin d'une autre unité
  for (const col of ['dss', 'bs', 'brs', 'decharges']) {
    assert.equal((await magAlg.call('PUT', `/data/${col}/${col}-MAG-ALG`, { unit: 'Alger', data: { code: `${col}-MAG-ALG`, unit: 'Alger' } })).status, 200, col);
    assert.equal((await magAlg.call('PUT', `/data/${col}/${col}-MAG-ORN`, { unit: 'Oran', data: { unit: 'Oran' } })).status, 403, col);
  }
  const voit = async (c, col) => (await c.call('GET', `/data/${col}`)).body.items.map(i => i.id).filter(id => id.includes('-MAG-'));
  assert.deepEqual(await voit(magAlg, 'pieces'), ['P-MAG-ALG']);
  assert.deepEqual(await voit(magOrn, 'pieces'), ['P-MAG-ORN']);
  for (const col of ['dss', 'bs', 'brs', 'decharges']) {
    assert.deepEqual(await voit(magAlg, col), [`${col}-MAG-ALG`], col);
    assert.deepEqual(await voit(magOrn, col), [], col);
  }
  // déplacement d'un article vers une autre unité refusé ; numéros réservés seulement pour son unité
  const cur = (await magAlg.call('GET', '/data/pieces')).body.items.find(i => i.id === 'P-MAG-ALG');
  assert.equal((await magAlg.call('PUT', '/data/pieces/P-MAG-ALG', { unit: 'Oran', data: cur.data, version: cur.version })).status, 403);
  assert.equal((await magOrn.call('PUT', '/data/pieces/P-MAG-ALG', { unit: 'Oran', data: cur.data, version: cur.version })).status, 403);
  assert.equal((await magAlg.call('POST', '/data/dss/next-code', { unit: 'Alger' })).status, 200);
  assert.equal((await magAlg.call('POST', '/data/dss/next-code', { unit: 'Oran' })).status, 403);
  assert.equal((await magAlg.call('POST', '/data/pieces/next-code', { unit: 'Oran', variant: 'P' })).status, 403);
  // le chargé d'Alger lit les articles d'Alger (pièces de ses OT) et crée les DS de son unité, pas celles d'Oran
  assert.deepEqual(await voit(chargeAlg, 'pieces'), ['P-MAG-ALG']);
  assert.equal((await chargeAlg.call('PUT', '/data/dss/DS-MAG-OT', { unit: 'Alger', data: { code: 'DS-MAG-OT', unit: 'Alger', bt: 'OT-1' } })).status, 200);
  assert.equal((await chargeAlg.call('PUT', '/data/dss/DS-MAG-OT2', { unit: 'Oran', data: { unit: 'Oran' } })).status, 403);
  assert.deepEqual(await voit(chargeAlg, 'bs'), []);                                                                          // BS : volet magasin
  // le super administrateur voit tous les magasins
  assert.ok((await voit(admin, 'pieces')).includes('P-MAG-ALG') && (await voit(admin, 'pieces')).includes('P-MAG-ORN'));
});

test('magasin par unité : reprise des données existantes (migration 010)', async () => {
  const sql = fs.readFileSync(new URL('../src/migrations/010_magasin_par_unite.sql', import.meta.url), 'utf8');
  const ins = (col, id, unit, data) => q('INSERT INTO records (collection, id, unit, system, data) VALUES ($1,$2,$3,NULL,$4)', [col, id, unit, JSON.stringify(data)]);
  await ins('equipements', 'MIG.ORN.SST.01', 'Oran', { code: 'MIG.ORN.SST.01' });
  await ins('bts', 'OT-MIG-CST', 'Constantine', { code: 'OT-MIG-CST', pieces: [{ code: 'P-MIG-3', qte: 1 }] });
  await ins('pieces', 'P-MIG-1', '', { code: 'P-MIG-1', nom: 'demandé par Oran' });
  await ins('pieces', 'P-MIG-2', '', { code: 'P-MIG-2', nom: 'demandé par Constantine' });
  await ins('pieces', 'P-MIG-3', '', { code: 'P-MIG-3', nom: 'utilisé dans un OT de Constantine' });
  await ins('pieces', 'P-MIG-4', '', { code: 'P-MIG-4', nom: 'jamais utilisé' });
  await ins('dss', 'DS-MIG-1', '', { code: 'DS-MIG-1', eq: 'MIG.ORN.SST.01.02', lignes: [{ piece: 'P-MIG-1', qte: 2 }] });   // sous-équipement d'Oran
  await ins('dss', 'DS-MIG-2', '', { code: 'DS-MIG-2', eq: 'MIG.ORN.SST.01', bt: 'OT-MIG-CST', piece: 'P-MIG-2', qte: 1 }); // l'OT prime
  await ins('bs', 'BS-MIG-1', '', { code: 'BS-MIG-1', ds: 'DS-MIG-1' });
  await ins('brs', 'BR-MIG-1', '', { code: 'BR-MIG-1', piece: 'P-MIG-3' });
  await ins('decharges', 'DCH-MIG-1', '', { code: 'DCH-MIG-1', piece: 'P-MIG-1' });
  await ins('decharges', 'DCH-MIG-2', '', { code: 'DCH-MIG-2', piece: 'P-MIG-1', bt: 'OT-MIG-CST' });
  const cx = await pool.connect();
  try { await cx.query('BEGIN'); await cx.query(sql); await cx.query('COMMIT'); } catch (e) { await cx.query('ROLLBACK'); throw e; } finally { cx.release(); }
  const defaut = (await q("SELECT unit FROM records WHERE unit <> '' AND NOT deleted GROUP BY unit ORDER BY count(*) DESC, unit LIMIT 1")).rows[0].unit;
  const attendu = { 'pieces|P-MIG-1': 'Oran', 'pieces|P-MIG-2': 'Constantine', 'pieces|P-MIG-3': 'Constantine', 'pieces|P-MIG-4': defaut,
    'dss|DS-MIG-1': 'Oran', 'dss|DS-MIG-2': 'Constantine', 'bs|BS-MIG-1': 'Oran', 'brs|BR-MIG-1': 'Constantine',
    'decharges|DCH-MIG-1': 'Oran', 'decharges|DCH-MIG-2': 'Constantine' };
  const { rows } = await q("SELECT collection, id, unit, data, version FROM records WHERE id LIKE '%-MIG-%' AND collection IN ('pieces','dss','bs','brs','decharges')");
  assert.equal(rows.length, Object.keys(attendu).length);
  for (const r of rows) {
    assert.equal(r.unit, attendu[`${r.collection}|${r.id}`], `${r.collection} ${r.id}`);
    assert.equal(r.data.unit, r.unit, `${r.id} : unité aussi dans la donnée`);
    assert.equal(r.version, 2, `${r.id} : version avancée (les postes connectés se resynchronisent)`);
  }
  assert.equal((await q("SELECT count(*)::int AS n FROM records WHERE collection IN ('pieces','dss','bs','brs','decharges') AND unit = ''")).rows[0].n, 0);
  await q("DELETE FROM records WHERE id LIKE '%-MIG-%' OR id = 'MIG.ORN.SST.01'");
});

test('compteurs d’équipement : relevés autorisés au volet OT ou Préventif, lecture par les indicateurs', async () => {
  const cpt = { data: { code: 'MR.ALG.BOG.01-KM', eq: 'MR.ALG.BOG.01', unite: 'km', releves: [{ date: '2026-10-01', valeur: 1000 }] }, unit: 'Alger', system: 'MR' };
  const ot = await newUser('cpt.ot', { Alger: { systems: ['MR'], volets: [2] } });
  const prev = await newUser('cpt.prev', { Alger: { systems: ['MR'], volets: [3] } });
  const expl = await newUser('cpt.expl', { Alger: { systems: ['MR'], volets: [1] } });
  const kpi = await newUser('cpt.kpi', { Alger: { systems: ['MR'], volets: [6] } });
  assert.equal((await prev.call('PUT', '/data/compteurs_eq/MR.ALG.BOG.01-KM', cpt)).status, 200);
  const lu = await ot.call('GET', '/data/compteurs_eq');
  assert.equal(lu.status, 200); assert.equal(lu.body.items.length, 1);
  const v = lu.body.items[0].version;
  assert.equal((await ot.call('PUT', '/data/compteurs_eq/MR.ALG.BOG.01-KM', { ...cpt, version: v, data: { ...cpt.data, releves: [...cpt.data.releves, { date: '2026-10-10', valeur: 2500 }] } })).status, 200);
  assert.equal((await ot.call('PUT', '/data/compteurs_eq/MR.ORN.BOG.01-KM', { ...cpt, unit: 'Oran' })).status, 403);          // autre unité
  assert.equal((await ot.call('PUT', '/data/compteurs_eq/CFO.ALG.SST.01-H', { ...cpt, system: 'CFO' })).status, 403);         // autre système
  assert.equal((await expl.call('PUT', '/data/compteurs_eq/MR.ALG.BOG.02-KM', cpt)).status, 403);                             // volet DI seul
  assert.equal((await expl.call('GET', '/data/compteurs_eq')).body.items.length, 0);
  assert.equal((await kpi.call('GET', '/data/compteurs_eq')).body.items.length, 1);
  assert.equal((await kpi.call('PUT', '/data/compteurs_eq/MR.ALG.BOG.02-KM', cpt)).status, 403);                              // lecture seule
});

test('fenêtre de chargement : OT clos anciens laissés de côté, ouverts toujours chargés, historique sur demande', async () => {
  const mk = (id, etat) => admin.call('PUT', `/data/bts/${id}`, { data: { code: id, etat }, unit: 'Sétif', system: 'CFO' });
  for (const [id, etat] of [['OT-F-1', 'Clôturé'], ['OT-F-2', 'En cours'], ['OT-F-3', 'Clôturé']]) assert.equal((await mk(id, etat)).status, 200);
  await q("UPDATE records SET updated_at = now() - interval '30 months' WHERE collection='bts' AND id IN ('OT-F-1','OT-F-2')");
  const ids = async (qs) => (await admin.call('GET', '/data/bts' + qs)).body.items.map((r) => r.id).filter((x) => x.startsWith('OT-F-')).sort();
  assert.deepEqual(await ids('?fenetre=24'), ['OT-F-2', 'OT-F-3']);      // ancien mais ouvert : chargé ; ancien et clos : laissé de côté
  assert.deepEqual(await ids(''), ['OT-F-1', 'OT-F-2', 'OT-F-3']);         // historique complet
  assert.deepEqual(await ids('?fenetre=48'), ['OT-F-1', 'OT-F-2', 'OT-F-3']);
  assert.equal((await admin.call('GET', '/data/bts?fenetre=abc')).status, 400);
  assert.equal((await admin.call('GET', '/data/bts?fenetre=1')).status, 400);
  // pré-filtre par unité : un utilisateur d'Alger ne reçoit rien de Sétif
  const alg = await newUser('fen.alg', { Alger: { systems: ['CFO'], volets: [2] } });
  assert.deepEqual((await alg.call('GET', '/data/bts')).body.items.filter((r) => r.id.startsWith('OT-F-')), []);
});

test('erreurs : format unique { error: { code, message, requestId } }, identifiant de requête repris', async () => {
  const r = await fetch(base + '/data/inconnue', { headers: { 'X-Requested-With': 'gmao', Cookie: admin.cookie, 'X-Request-Id': 'test-req-123456' } });
  assert.equal(r.status, 404);
  assert.equal(r.headers.get('x-request-id'), 'test-req-123456');
  const b = await r.json();
  assert.deepEqual(b, { error: { code: 'NOT_FOUND', message: 'Collection inconnue.', requestId: 'test-req-123456' } });
  const sans = await anon.call('GET', '/auth/me');
  assert.equal(sans.status, 401); assert.equal(sans.body.error.code, 'UNAUTHENTICATED'); assert.match(sans.body.error.requestId, /^[0-9a-f-]{36}$/);
  const piege = await fetch(base + '/live', { headers: { 'X-Request-Id': 'x<script>' } });                         // identifiant malsain : remplacé
  assert.match(piege.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
});

test('supervision : /live, /ready et /health répondent sans session', async () => {
  for (const p of ['/live', '/ready', '/health']) { const r = await anon.call('GET', p); assert.equal(r.status, 200, p); assert.equal(r.body.ok, true); }
});

test('limitation de débit : 429 + Retry-After + en-têtes RateLimit, limites lues dans la configuration, supervision exemptée', async () => {
  const lim = { windowSec: 60, globalMax: 10, writeMax: 100, costlyMax: 2, authWindowMin: 15, authMax: 3 };
  const srv = buildApp({ rateLimit: lim }).listen(0);
  const b2 = `http://127.0.0.1:${srv.address().port}/api`;
  const h = { 'Content-Type': 'application/json', 'X-Requested-With': 'gmao' };
  try {
    // connexion : la 4e tentative depuis la même adresse est refusée
    const essais = [];
    for (let i = 0; i < 4; i++) essais.push(await fetch(b2 + '/auth/login', { method: 'POST', headers: h, body: JSON.stringify({ id: 'personne', password: 'faux' }) }));
    assert.deepEqual(essais.map((r) => r.status), [401, 401, 401, 429]);
    const bloque = essais[3];
    assert.ok(Number(bloque.headers.get('retry-after')) > 0);
    assert.equal(bloque.headers.get('ratelimit-limit'), '3');
    assert.equal((await bloque.json()).error.code, 'RATE_LIMITED');
    // global : 10 requêtes par minute et par adresse (utilisateur non connecté) ; /live, /ready, /health jamais limités
    let derniere;
    for (let i = 0; i < 12; i++) derniere = await fetch(b2 + '/config', { headers: h });
    assert.equal(derniere.status, 429);
    for (const p of ['/live', '/ready', '/health']) assert.equal((await fetch(b2 + p)).status, 200, p);
    // X-Forwarded-For envoyé par le client est ignoré sans TRUST_PROXY : même adresse, toujours bloquée
    const login = await fetch(b2 + '/auth/login', { method: 'POST', headers: { ...h, 'X-Forwarded-For': '9.9.9.9' }, body: JSON.stringify({ id: 'admin', password: 'x' }) });
    assert.equal(login.status, 429);
  } finally { srv.close(); }
  // une limite plus haute (configuration) laisse passer les mêmes requêtes
  const srv2 = buildApp({ rateLimit: { ...lim, globalMax: 100, authMax: 50 } }).listen(0);
  try {
    const b3 = `http://127.0.0.1:${srv2.address().port}/api`;
    const st = [];
    for (let i = 0; i < 12; i++) st.push((await fetch(b3 + '/auth/login', { method: 'POST', headers: h, body: JSON.stringify({ id: 'personne', password: 'faux' }) })).status);
    assert.ok(st.every((x) => x === 401));
  } finally { srv2.close(); }
});

test('limitation de débit : écritures comptées par utilisateur connecté', async () => {
  const srv = buildApp({ rateLimit: { windowSec: 60, globalMax: 1000, writeMax: 3, costlyMax: 2, authWindowMin: 15, authMax: 50 } }).listen(0);
  const b2 = `http://127.0.0.1:${srv.address().port}/api`;
  try {
    const st = [];
    for (let i = 0; i < 4; i++) {
      const r = await fetch(b2 + `/data/pieces/LIM-${i}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gmao', Cookie: admin.cookie }, body: JSON.stringify({ data: { nom: 'x' }, unit: 'Alger' }) });
      st.push(r.status);
    }
    assert.deepEqual(st, [200, 200, 200, 429]);
    // un autre utilisateur n'est pas bloqué par le compteur du premier
    const r = await fetch(b2 + '/data/pieces', { headers: { 'X-Requested-With': 'gmao', Cookie: tech.cookie } });
    assert.notEqual(r.status, 429);
  } finally { srv.close(); }
});

test('numérotation : le millésime suit l’année civile d’Alger', () => {
  assert.equal(currentYear(new Date('2026-12-31T22:30:00Z')), 2026);   // 23h30 à Alger
  assert.equal(currentYear(new Date('2026-12-31T23:30:00Z')), 2027);   // 00h30 le 1er janvier à Alger
  assert.equal(formatCode(SEQUENCES.dis, { abbr: 'ALG', year: 2027, n: 42 }), 'DI-ALG-2027-0042');
  assert.equal(formatCode(SEQUENCES['pieces:C'], { abbr: 'ORN', year: 2027, n: 7 }), 'C-ORN-007');
  assert.equal(formatCode(SEQUENCES.dss, { abbr: 'ALG', year: 2027, n: 12 }), 'DS-ALG-2027-0012');
  assert.equal(unitAbbr('Sidi Bel Abbès'), 'SBA');
  assert.equal(unitAbbr('Tizi Ouzou'), 'TIZ');                          // unité ajoutée via UNITS
});

test('journal d’audit : avant / après sur les modifications et suppressions', async () => {
  await admin.call('PUT', '/data/pieces/P-AUDIT', { data: { nom: 'Fusible', stock: 10, prix: 5 }, unit: 'Alger' });
  const cur = (await admin.call('GET', '/data/pieces')).body.items.find(i => i.id === 'P-AUDIT');
  await admin.call('PUT', '/data/pieces/P-AUDIT', { data: { nom: 'Fusible', stock: 7, prix: 5 }, unit: 'Alger', version: cur.version });
  await admin.call('DELETE', '/data/pieces/P-AUDIT');
  const log = (await admin.call('GET', '/users/audit/log?limit=500')).body.entries.filter(e => e.record_id === 'P-AUDIT');
  const upd = log.find(e => e.action === 'update');
  assert.deepEqual(upd.detail.changes, { stock: [10, 7] });          // seule la rubrique modifiée est conservée
  assert.equal(upd.detail.version, 2);
  const del = log.find(e => e.action === 'delete');
  assert.equal(del.detail.before.nom, 'Fusible');
  assert.equal(log.find(e => e.action === 'create').detail.version, 1);
});

// ───────────────────────── Import Excel (route /api/import) ─────────────────────────
const imp = (c, body) => c.call('POST', '/import', body);
const count = async (col) => (await q('SELECT count(*)::int AS n FROM records WHERE collection=$1 AND deleted=false', [col])).rows[0].n;

test('import : réservé au super administrateur', async () => {
  const u = await newUser('imp.tech', { Alger: { systems: ['CFO'], volets: [0, 4, 5] } });
  const n0 = await count('pieces');
  assert.equal((await imp(u, { collections: { pieces: [{ id: 'P-X', unit: 'Alger', data: { nom: 'x' } }] } })).status, 403);
  assert.equal((await imp(anon, { collections: {} })).status, 401);
  assert.equal(await count('pieces'), n0);                                  // rien écrit
});

test('import : création, puis rejeu = tout ignoré (idempotent), puis mise à jour', async () => {
  const body = (nom) => ({ onConflict: 'skip', collections: {
    equipements: [
      { id: 'CFO.ALG.SST.01', unit: 'Alger', system: 'CFO', data: { code: 'CFO.ALG.SST.01', nom, sousEquip: [] } },
      { id: 'CFO.ORN.SST.01', unit: 'Oran', system: 'CFO', data: { code: 'CFO.ORN.SST.01', nom: 'T Oran', sousEquip: [] } },
    ],
    pieces: [{ id: 'P-IMP-1', unit: 'Alger', data: { code: 'P-IMP-1', nom: 'Fusible 10A', stock: 5 } }],
    organismes: [{ id: 'ORG-IMP', data: { code: 'ORG-IMP', nom: 'APAVE' } }],
  } });
  let r = await imp(admin, body('Transformateur'));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.totals, { created: 4, updated: 0, skipped: 0 });
  assert.deepEqual(r.body.collections.equipements, { created: 2, updated: 0, skipped: 0 });

  r = await imp(admin, body('Transformateur MODIFIÉ'));                  // même fichier rejoué
  assert.deepEqual(r.body.totals, { created: 0, updated: 0, skipped: 4 });
  const stored = (await admin.call('GET', '/data/equipements?unit=Alger')).body.items.find(i => i.id === 'CFO.ALG.SST.01');
  assert.equal(stored.data.nom, 'Transformateur');                         // rien n'a été écrasé
  assert.equal(stored.version, 1);

  r = await imp(admin, { ...body('Transformateur MODIFIÉ'), onConflict: 'update' });
  assert.deepEqual(r.body.totals, { created: 0, updated: 4, skipped: 0 });
  const after = (await admin.call('GET', '/data/equipements?unit=Alger')).body.items.find(i => i.id === 'CFO.ALG.SST.01');
  assert.equal(after.data.nom, 'Transformateur MODIFIÉ');
  assert.equal(after.version, 2);                                          // la version avance : les postes connectés se resynchronisent
  assert.equal(after.unit, 'Alger');
  assert.equal(after.system, 'CFO');
});

test('import : simulation (dryRun) sans aucune écriture', async () => {
  const before = await count('mesures');
  const r = await imp(admin, { dryRun: true, collections: { mesures: [{ id: 'M-S1', data: { nom: 'a' } }, { id: 'M-S2', data: { nom: 'b' } }] } });
  assert.equal(r.status, 200);
  assert.equal(r.body.dryRun, true);
  assert.deepEqual(r.body.totals, { created: 2, updated: 0, skipped: 0 });
  assert.equal(await count('mesures'), before);
});

test('import : tout ou rien — une ligne invalide annule tout', async () => {
  const before = { p: await count('pieces'), e: await count('equipements') };
  const bad = [
    { collections: { pieces: [{ id: 'P-OK', unit: 'Alger', data: { nom: 'ok' } }], equipements: [{ id: 'EQ-BAD', unit: 'Paris', data: {} }] } },   // unité inconnue
    { collections: { pieces: [{ id: 'P-OK2', unit: 'Alger', data: { nom: 'ok' } }, { id: 'P-OK2', unit: 'Alger', data: { nom: 'doublon' } }] } },                 // doublon dans le fichier
    { collections: { pieces: [{ id: 'P-OK3', unit: 'Alger', data: 'pas un objet' }] } },
    { collections: { pieces: [{ id: '', unit: 'Alger', data: {} }] } },
    { collections: { inconnue: [{ id: 'x', data: {} }] } },
    { collections: {} },
    { onConflict: 'écraser', collections: { pieces: [{ id: 'P-OK4', unit: 'Alger', data: {} }] } },
  ];
  for (const b of bad) assert.equal((await imp(admin, b)).status, 400, JSON.stringify(b).slice(0, 80));
  assert.equal(await count('pieces'), before.p);
  assert.equal(await count('equipements'), before.e);
  assert.equal((await q("SELECT count(*)::int AS n FROM records WHERE id IN ('P-OK','P-OK2','P-OK3','EQ-BAD')")).rows[0].n, 0);
});

test('import : un élément supprimé est recréé ; échec en cours de route = rien écrit', async () => {
  await imp(admin, { collections: { organismes: [{ id: 'ORG-DEL', data: { nom: 'Ancien' } }] } });
  await admin.call('DELETE', '/data/organismes/ORG-DEL');
  let r = await imp(admin, { collections: { organismes: [{ id: 'ORG-DEL', data: { nom: 'Nouveau' } }] } });
  assert.deepEqual(r.body.totals, { created: 1, updated: 0, skipped: 0 });
  assert.equal((await admin.call('GET', '/data/organismes')).body.items.find(i => i.id === 'ORG-DEL').data.nom, 'Nouveau');

  // échec SQL au milieu (donnée non sérialisable en base) : la transaction est annulée
  const n0 = await count('pieces');
  r = await imp(admin, { collections: { pieces: [
    { id: 'P-A', unit: 'Alger', data: { nom: 'a' } },
    { id: 'P-B', unit: 'Alger', data: { nom: 'b\u0000c' } },        // caractère NUL : refusé par PostgreSQL (jsonb)
  ] } });
  assert.equal(r.status, 500);
  assert.equal(await count('pieces'), n0);
});

test('import : gros volume (100 000 lignes en une feuille), mise à jour groupée, journal d’audit', async () => {
  const N = 100000;
  const items = Array.from({ length: N }, (_, i) => ({ id: `P-BIG-${i}`, unit: 'Alger', data: { nom: `Article ${i}`, stock: i } }));
  const t0 = Date.now();
  const r = await imp(admin, { collections: { pieces: items } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.totals.created, N);
  const duree = Date.now() - t0;
  assert.ok(duree < 120000, 'import trop lent : ' + duree + ' ms');
  const n = (await q("SELECT count(*)::int AS n FROM records WHERE collection='pieces' AND id LIKE 'P-BIG-%' AND NOT deleted")).rows[0].n;
  assert.equal(n, N);
  const log = (await admin.call('GET', '/users/audit/log?limit=50')).body.entries.find(e => e.action === 'import_excel' && e.detail.collections.pieces?.created === N);
  assert.ok(log, 'import absent du journal');
  assert.equal(log.detail.onConflict, 'skip');
  // second passage : 2 000 mises à jour + 1 000 créations, en lots
  const maj = Array.from({ length: 2000 }, (_, i) => ({ id: `P-BIG-${i}`, unit: 'Alger', data: { nom: `Article ${i} bis`, stock: 0 } }))
    .concat(Array.from({ length: 1000 }, (_, i) => ({ id: `P-BIG2-${i}`, unit: 'Alger', data: { nom: 'Nouveau' } })));
  const r2 = await imp(admin, { onConflict: 'update', collections: { pieces: maj } });
  assert.deepEqual(r2.body.totals, { created: 1000, updated: 2000, skipped: 0 });
  const p = (await q("SELECT data, version FROM records WHERE collection='pieces' AND id='P-BIG-1999'")).rows[0];
  assert.equal(p.data.nom, 'Article 1999 bis'); assert.equal(p.version, 2);
  await q("DELETE FROM records WHERE collection='pieces' AND (id LIKE 'P-BIG-%' OR id LIKE 'P-BIG2-%')");
});

test('import : au-delà de la limite (IMPORT_MAX_LIGNES) la feuille est refusée sans rien écrire', async () => {
  const { config: cfgImp } = await import('../src/config.js');
  const avant = cfgImp.importMaxLignes; cfgImp.importMaxLignes = 1000;
  try {
    const items = Array.from({ length: 1001 }, (_, i) => ({ id: `P-LIM-${i}`, unit: 'Alger', data: { nom: 'x' } }));
    const r = await imp(admin, { collections: { pieces: items } });
    assert.equal(r.status, 400); assert.match(r.body.error.message || r.body.error, /max 1000/);
    assert.equal((await q("SELECT count(*)::int AS n FROM records WHERE id LIKE 'P-LIM-%'")).rows[0].n, 0);
  } finally { cfgImp.importMaxLignes = avant; }
  assert.deepEqual((await admin.call('GET', '/config')).body.import, { maxLignes: avant, maxMo: 100 });
});

test('numérotation : lot de 1 000 numéros en une requête, codes déjà pris sautés', async () => {
  await admin.call('PUT', `/data/dis/DI-CST-${YEAR}-0003`, { data: { x: 1 }, unit: 'Constantine', system: 'CFO' });
  const r = await admin.call('POST', '/data/dis/next-code', { unit: 'Constantine', count: 1000 });
  assert.equal(r.status, 200);
  assert.equal(r.body.codes.length, 1000); assert.equal(new Set(r.body.codes).size, 1000);
  assert.ok(!r.body.codes.includes(`DI-CST-${YEAR}-0003`));
  assert.equal(r.body.codes.at(-1), `DI-CST-${YEAR}-1001`);
});

// ───────────────────────── Migration 003 : référentiels en une ligne par élément ─────────────────────────
import fs from 'node:fs';
const SQL_003 = fs.readFileSync(new URL('../src/migrations/003_referentiels_en_lignes.sql', import.meta.url), 'utf8');

test('migration 003 : anciennes fiches « main » converties en lignes, puis rejouable', async () => {
  await q(`DELETE FROM records WHERE collection IN ('systemes','arborescence','feries')`);
  const old = (collection, data) => q(`INSERT INTO records (collection, id, unit, data) VALUES ($1,'main','',$2)`, [collection, JSON.stringify(data)]);
  await old('systemes', { list: [['CFO', 'Courants Forts'], ['MR', 'Matériel Roulant'], ['VOIE', 'Voie ferrée']] });
  await old('arborescence', { CFO: [{ code: 'SST', sub: 'Sous-Station' }, { code: 'LAC', sub: 'Caténaire' }], MR: [{ code: 'BOG', sub: 'Bogies' }], VOIE: [] });
  await old('feries', { list: [{ nom: 'Nouvel An', md: '01-01' }, { nom: 'Aïd', date: '2026-03-20' }, { nom: 'Doublon', date: '2026-03-20' }] });

  await q(SQL_003);

  const rows = async (c) => (await q('SELECT id, data, deleted FROM records WHERE collection=$1 ORDER BY id', [c])).rows;
  const sys = (await rows('systemes')).filter(r => !r.deleted);
  assert.deepEqual(sys.map(r => r.id), ['CFO', 'MR', 'VOIE']);
  assert.deepEqual(sys.find(r => r.id === 'MR').data, { code: 'MR', nom: 'Matériel Roulant', ordre: 1 });

  const arb = (await rows('arborescence')).filter(r => !r.deleted);
  assert.deepEqual(arb.map(r => r.id), ['CFO', 'CFO.LAC', 'CFO.SST', 'MR', 'MR.BOG', 'VOIE']);   // en-têtes + sous-systèmes (VOIE : en-tête seul)
  assert.deepEqual(arb.find(r => r.id === 'CFO.LAC').data, { system: 'CFO', code: 'LAC', sub: 'Caténaire', ordre: 1 });
  assert.equal(arb.find(r => r.id === 'VOIE').data.header, true);

  const fer = (await rows('feries')).filter(r => !r.deleted);
  assert.deepEqual(fer.map(r => r.id), ['date:2026-03-20', 'md:01-01']);            // doublon exact écarté
  assert.deepEqual(fer.find(r => r.id === 'md:01-01').data, { nom: 'Nouvel An', md: '01-01' });

  for (const c of ['systemes', 'arborescence', 'feries'])
    assert.equal((await rows(c)).find(r => r.id === 'main').deleted, true, `${c} : fiche « main » non retirée`);

  // rejouable : rien n'est dupliqué ni écrasé
  await q(`UPDATE records SET data = jsonb_set(data, '{nom}', '"Renommé par l''admin"') WHERE collection='systemes' AND id='MR'`);
  await q(SQL_003);
  assert.equal((await rows('systemes')).filter(r => !r.deleted).length, 3);
  assert.equal((await rows('systemes')).find(r => r.id === 'MR').data.nom, "Renommé par l'admin");

  // et l'API les sert comme n'importe quelle collection (lecture ouverte à tout utilisateur connecté)
  const u = await newUser('lecteur.ref', { Alger: { systems: ['CFO'], volets: [1] } });
  const r = await u.call('GET', '/data/arborescence');
  assert.equal(r.status, 200);
  assert.equal(r.body.items.filter(i => !i.deleted).length, 6);
});

test('référentiels : deux modifications simultanées sur deux éléments différents ne se gênent pas', async () => {
  const get = async (c, id) => (await admin.call('GET', `/data/${c}`)).body.items.find(i => i.id === id);
  await admin.call('PUT', '/data/systemes/ELM', { data: { code: 'ELM', nom: 'Électromécanique', ordre: 3 } });
  await admin.call('PUT', '/data/systemes/ED', { data: { code: 'ED', nom: 'Équipement Dépôt', ordre: 4 } });
  const a = await get('systemes', 'ELM'), b = await get('systemes', 'ED');
  // deux administrateurs modifient CHACUN un système, à partir de la même version de départ
  const [r1, r2] = await Promise.all([
    admin.call('PUT', '/data/systemes/ELM', { data: { ...a.data, nom: 'Électromécanique (A)' }, version: a.version }),
    admin.call('PUT', '/data/systemes/ED', { data: { ...b.data, nom: 'Équipement Dépôt (B)' }, version: b.version }),
  ]);
  assert.equal(r1.status, 200); assert.equal(r2.status, 200);                      // avant : le second aurait reçu un conflit
  // le conflit subsiste, à juste titre, pour le MÊME élément
  const r3 = await admin.call('PUT', '/data/systemes/ELM', { data: { ...a.data, nom: 'périmé' }, version: a.version });
  assert.equal(r3.status, 409);
});

// ───────────────────────── Pièces jointes (photos) ─────────────────────────
import fsx from 'node:fs';
const FILES_DIR = process.env.FILES_DIR;
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from('JFIF-photo-de-test'), Buffer.alloc(40, 7)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(40, 2)]);

async function upload(c, query, buf, type = 'image/jpeg') {
  const r = await fetch(`${base}/files?${new URLSearchParams(query)}`, { method: 'POST', body: buf,
    headers: { 'Content-Type': type, 'X-Requested-With': 'gmao', ...(c.cookie && { Cookie: c.cookie }) } });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function download(c, id) {
  const r = await fetch(`${base}/files/${id}`, { headers: { ...(c.cookie && { Cookie: c.cookie }) } });
  return { status: r.status, headers: r.headers, buf: Buffer.from(await r.arrayBuffer()) };
}
const putDI = (code, unit = 'Alger', system = 'CFO') => admin.call('PUT', `/data/dis/${code}`, { unit, system, data: { code, etat: 'Transmis' } });

test('pièces jointes : envoi, liste, lecture, contenu identique, en-têtes de sécurité', async () => {
  assert.equal((await putDI('DI-F1')).status, 200);
  const q1 = { collection: 'dis', recordId: 'DI-F1', name: 'fuite.jpg' };
  const up = await upload(admin, q1, JPEG, 'text/html');                       // le type annoncé par le navigateur est ignoré
  assert.equal(up.status, 201);
  assert.deepEqual({ name: up.body.name, mime: up.body.mime, size: up.body.size, by: up.body.uploadedBy }, { name: 'fuite.jpg', mime: 'image/jpeg', size: JPEG.length, by: 'admin' });
  assert.equal((await upload(admin, q1, PNG, 'application/octet-stream')).body.mime, 'image/png');
  assert.equal((await upload(admin, q1, WEBP)).body.mime, 'image/webp');

  const list = await admin.call('GET', '/files?collection=dis&recordId=DI-F1');
  assert.equal(list.body.files.length, 3);

  const dl = await download(admin, up.body.id);
  assert.equal(dl.status, 200);
  assert.ok(dl.buf.equals(JPEG));
  assert.equal(dl.headers.get('content-type'), 'image/jpeg');
  assert.equal(dl.headers.get('x-content-type-options'), 'nosniff');
  assert.match(dl.headers.get('content-security-policy'), /sandbox/);
  assert.match(dl.headers.get('content-disposition'), /^inline; filename\*=UTF-8''fuite\.jpg$/);
  assert.ok(fsx.readdirSync(FILES_DIR).includes(`${up.body.id}.jpg`));          // sur disque, nommé par UUID (jamais par le nom d'origine)
});

test('pièces jointes : seuls JPEG, PNG et WebP sont acceptés (contrôle du contenu)', async () => {
  const q1 = { collection: 'dis', recordId: 'DI-F1' };
  const refus = [
    ['GIF', Buffer.from('GIF89a' + 'x'.repeat(30))],
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')],
    ['HTML', Buffer.from('<html><script>alert(1)</script></html>')],
    ['EXE', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(40)])],
    ['PDF', Buffer.from('%PDF-1.7' + ' '.repeat(30))],
    ['trop court', Buffer.from([0xff, 0xd8, 0xff])],
  ];
  for (const [nom, buf] of refus) assert.equal((await upload(admin, { ...q1, name: 'x.jpg' }, buf, 'image/jpeg')).status, 415, nom);   // même déguisé en image/jpeg
  assert.equal((await upload(admin, q1, Buffer.alloc(0))).status, 400);
  assert.equal((await upload(admin, { collection: 'profils', recordId: 'X' }, JPEG)).status, 400);       // pas de pièce jointe sur ce type
  assert.equal((await upload(admin, { collection: 'dis' }, JPEG)).status, 400);
  assert.equal((await upload(admin, { collection: 'dis', recordId: 'DI-INCONNU' }, JPEG)).status, 404);
});

test('pièces jointes : taille maximale et nombre maximal par élément', async () => {
  await putDI('DI-F2');
  const gros = Buffer.concat([JPEG, Buffer.alloc(10 * 1024 * 1024 + 10, 1)]);
  const r = await fetch(`${base}/files?collection=dis&recordId=DI-F2`, { method: 'POST', body: gros, headers: { 'Content-Type': 'image/jpeg', 'X-Requested-With': 'gmao', Cookie: admin.cookie } });
  assert.equal(r.status, 413);
  assert.match((await r.json()).error.message, /trop volumineux/);
  for (let i = 0; i < 12; i++) assert.equal((await upload(admin, { collection: 'dis', recordId: 'DI-F2' }, JPEG)).status, 201, `envoi ${i + 1}`);
  const r13 = await upload(admin, { collection: 'dis', recordId: 'DI-F2' }, JPEG);
  assert.equal(r13.status, 409); assert.match(r13.body.error.message, /Maximum 12/);
});

test('pièces jointes : mêmes droits que la DI / l’OT correspondant', async () => {
  const f = (await upload(admin, { collection: 'dis', recordId: 'DI-F1' }, JPEG)).body;
  const alger = await newUser('pj.alger', { Alger: { systems: ['CFO'], volets: [1] } });
  const oran = await newUser('pj.oran', { Oran: { systems: ['CFO'], volets: [1] } });
  const btSeul = await newUser('pj.bt', { Alger: { systems: ['CFO'], volets: [2] } });
  const autreSys = await newUser('pj.mr', { Alger: { systems: ['MR'], volets: [1] } });

  assert.equal((await upload(alger, { collection: 'dis', recordId: 'DI-F1' }, JPEG)).status, 201);
  assert.equal((await download(alger, f.id)).status, 200);
  assert.equal((await alger.call('GET', '/files?collection=dis&recordId=DI-F1')).status, 200);

  for (const [nom, u] of [['autre unité', oran], ['autre volet', btSeul], ['autre système', autreSys]]) {
    assert.equal((await upload(u, { collection: 'dis', recordId: 'DI-F1' }, JPEG)).status, 403, `envoi : ${nom}`);
    assert.equal((await download(u, f.id)).status, 403, `lecture : ${nom}`);
    assert.equal((await u.call('GET', '/files?collection=dis&recordId=DI-F1')).status, 403, `liste : ${nom}`);
    assert.equal((await u.call('DELETE', `/files/${f.id}`)).status, 403, `suppression : ${nom}`);
  }
  assert.equal((await anon.call('GET', '/files?collection=dis&recordId=DI-F1')).status, 401);
  assert.equal((await download(anon, f.id)).status, 401);
  assert.equal((await upload(anon, { collection: 'dis', recordId: 'DI-F1' }, JPEG)).status, 401);
});

test('pièces jointes : suppression, journal d’audit, identifiants piégés', async () => {
  const f = (await upload(admin, { collection: 'dis', recordId: 'DI-F1', name: '../../etc/passwd<x>.jpg' }, JPEG)).body;
  assert.equal(f.name, 'passwdx.jpg');                                          // chemin et caractères interdits retirés
  for (const id of ['..%2f..%2fetc%2fpasswd', 'abc', '00000000-0000-0000-0000-000000000000', "x'%20OR%201=1"]) {
    assert.equal((await download(admin, id)).status, 404, id);
  }
  assert.equal((await admin.call('DELETE', `/files/${f.id}`)).status, 200);
  assert.equal((await download(admin, f.id)).status, 404);
  assert.ok(!fsx.readdirSync(FILES_DIR).some(n => n.startsWith(f.id)));
  assert.ok(!(await admin.call('GET', '/files?collection=dis&recordId=DI-F1')).body.files.some(x => x.id === f.id));
  const log = (await admin.call('GET', '/users/audit/log?limit=500')).body.entries.filter(e => e.detail?.id === f.id);
  assert.deepEqual(log.map(e => e.action).sort(), ['file_added', 'file_deleted']);
  // DI supprimée : ses pièces jointes ne sont plus servies
  const g = (await upload(admin, { collection: 'dis', recordId: 'DI-F1' }, JPEG)).body;
  await admin.call('DELETE', '/data/dis/DI-F1');
  assert.equal((await download(admin, g.id)).status, 404);
});

test('repartir de zéro par périmètre : une seule unité, un seul système, arborescence seule', async () => {
  const corps = (o) => ({ confirmation: 'REPARTIR DE ZERO', sauvegardeFaite: true, ...o });
  const vivant = async (c, id) => (await q('SELECT count(*)::int AS n FROM records WHERE collection=$1 AND id=$2 AND NOT deleted', [c, id])).rows[0].n;
  const put = (c, id, unit, system) => admin.call('PUT', `/data/${c}/${id}`, { data: { code: id }, ...(unit ? { unit, system } : {}) });
  const suivant = async (unit) => (await admin.call('POST', '/data/dis/next-code', { unit })).body.codes[0];
  const A = `DI-SET-${YEAR}-7001`, B = `DI-SET-${YEAR}-7002`, C = `DI-MST-${YEAR}-7001`;
  for (const [id, u, sy] of [[A, 'Sétif', 'CFO'], [B, 'Sétif', 'CFA'], [C, 'Mostaganem', 'CFO']]) assert.equal((await put('dis', id, u, sy)).status, 200);

  // refus : rien n'est modifié
  for (const o of [{ unit: 'Mars', collections: ['dis'] }, { unit: 'Sétif', collections: ['arborescence'] }, { collections: [] },
                   { system: 'CFO', collections: ['feries'] }, { collections: ['users'] }])
    assert.equal((await admin.call('POST', '/admin/reinitialiser', corps(o))).status, 400, JSON.stringify(o));
  assert.equal(await vivant('dis', A) + await vivant('dis', B) + await vivant('dis', C), 3);

  // une seule unité : les autres unités et les autres catégories restent ; seuls les compteurs de cette unité repartent de 1
  // (indépendant de l'ordre des tests : d'autres tests ont pu consommer des numéros avant)
  const mst = (k) => `DI-MST-${YEAR}-${String(k).padStart(4, '0')}`;
  assert.match(await suivant('Sétif'), new RegExp(`^DI-SET-${YEAR}-\\d{4}$`));
  const m0 = Number((await suivant('Mostaganem')).slice(-4));
  let r = await admin.call('POST', '/admin/reinitialiser', corps({ collections: ['dis'], unit: 'Sétif' }));
  assert.equal(r.status, 200);
  assert.equal(r.body.unit, 'Sétif');
  assert.equal(r.body.collections.dis, 2);
  assert.deepEqual([await vivant('dis', A), await vivant('dis', B), await vivant('dis', C)], [0, 0, 1]);
  const op = (await q('SELECT unite, systeme, collections FROM reinitialisations WHERE id=$1', [r.body.reinitialisation])).rows[0];
  assert.deepEqual({ unite: op.unite, systeme: op.systeme, collections: op.collections }, { unite: 'Sétif', systeme: null, collections: ['dis'] });
  assert.equal(await suivant('Sétif'), `DI-SET-${YEAR}-0001`, 'compteur de l\'unité remis à 1');
  assert.equal(await suivant('Mostaganem'), mst(m0 + 1), 'compteur des autres unités conservé');

  // un seul système : les autres systèmes restent, la numérotation n'est jamais touchée
  for (const [id, u, sy] of [[A, 'Sétif', 'CFO'], [B, 'Sétif', 'CFA']]) assert.equal((await put('dis', id, u, sy)).status, 200);
  r = await admin.call('POST', '/admin/reinitialiser', corps({ collections: ['dis'], system: 'CFO', numerotation: true }));
  assert.equal(r.status, 200);
  assert.equal(r.body.numerotation, false);
  assert.ok(r.body.collections.dis >= 2);
  assert.deepEqual([await vivant('dis', A), await vivant('dis', B), await vivant('dis', C)], [0, 1, 0]);
  assert.equal(await suivant('Mostaganem'), mst(m0 + 2));

  // arborescence d'un seul système : l'en-tête « ZZ1 » et « ZZ1.xxx », pas « ZZ10 » ; systèmes et autres catégories conservés
  for (const id of ['ZZ1', 'ZZ1.SST', 'ZZ10', 'ZZ10.SST']) assert.equal((await put('arborescence', id)).status, 200);
  const sys = (await q("SELECT count(*)::int AS n FROM records WHERE collection='systemes' AND NOT deleted")).rows[0].n;
  r = await admin.call('POST', '/admin/reinitialiser', corps({ collections: ['arborescence'], system: 'ZZ1' }));
  assert.equal(r.status, 200);
  assert.equal(r.body.collections.arborescence, 2);
  assert.deepEqual([await vivant('arborescence', 'ZZ1'), await vivant('arborescence', 'ZZ1.SST'), await vivant('arborescence', 'ZZ10'), await vivant('arborescence', 'ZZ10.SST')], [0, 0, 1, 1]);
  assert.equal((await q("SELECT count(*)::int AS n FROM records WHERE collection='systemes' AND NOT deleted")).rows[0].n, sys);
  assert.equal(await vivant('dis', B), 1);
});

// ───────────────────────── Profils, circuit de clôture, notifications, validation DG ─────────────────────────
const { _definirTransport } = await import('../src/mail.js');
const attendreQue = async (f, ms = 3000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 30)); } return false; };

test('profils : exploitation = DI seulement, technicien sans création ni clôture, chargé clôture, notifications GMAO + e-mail', async () => {
  const mails = [];
  _definirTransport({ sendMail: async (m) => { mails.push(m); } });
  try {
    const U = 'Constantine';
    const expl = await newUser('p.expl', { [U]: { systems: ['CFO'], volets: [1] } }, undefined, 'Exploitation');
    const tec = await newUser('p.tech', { [U]: { systems: ['CFO'], volets: [2] } }, undefined, 'Technicien');
    const chg = await newUser('p.charge', { [U]: { systems: ['CFO'], volets: [0, 1, 2, 3, 5, 6] } }, undefined, 'Chargé système');
    const resp = await newUser('p.resp', { [U]: { systems: ['CFO'], volets: [0, 1, 2, 3, 5, 6] } }, undefined, 'Responsable système');
    const autre = await newUser('p.resp.mr', { [U]: { systems: ['MR'], volets: [0, 1, 2, 3, 5, 6] } }, undefined, 'Responsable système');
    await admin.call('PUT', '/users/p.charge', { email: 'charge@setram.dz' });
    await admin.call('PUT', '/users/p.resp', { email: 'resp@setram.dz' });
    assert.equal((await admin.call('PUT', '/users/p.resp', { email: 'pas une adresse' })).status, 400);
    // les volets sont limités au profil : un technicien ne reçoit pas le magasin même si on le coche
    const t = (await admin.call('GET', '/users')).body.users.find((u) => u.id === 'p.tech');
    assert.deepEqual(t.droits[U].volets, [2]);
    assert.equal((await admin.call('POST', '/users', { id: 'p.inconnu', nom: 'x', role: 'Pilote', password: 'Provisoire2026ok', droits: {} })).status, 400);

    // exploitation : crée une DI, ne la fait pas avancer, ne crée pas d'OT
    const di = { data: { code: 'DI-CST-P1', eq: 'CFO.CST.SST.01', etat: 'À Transmettre' }, unit: U, system: 'CFO' };
    assert.equal((await expl.call('PUT', '/data/dis/DI-CST-P1', di)).status, 200);
    let r = await expl.call('PUT', '/data/dis/DI-CST-P1', { ...di, version: 1, data: { ...di.data, etat: 'Transmis' } });
    assert.equal(r.status, 403); assert.equal(r.body.error.code, 'PROFIL');
    assert.equal((await expl.call('PUT', '/data/bts/OT-CST-P1', { data: { code: 'OT-CST-P1' }, unit: U, system: 'CFO' })).status, 403);

    // technicien : pas de création d'OT ; remplit, « termine la saisie » ; ne clôture pas
    const ot = { code: 'OT-CST-P1', eq: 'CFO.CST.SST.01', etat: 'En cours' };
    assert.equal((await tec.call('PUT', '/data/bts/OT-CST-P1', { data: ot, unit: U, system: 'CFO' })).status, 403);
    r = await chg.call('PUT', '/data/bts/OT-CST-P1', { data: ot, unit: U, system: 'CFO' });
    assert.equal(r.status, 200);
    r = await tec.call('PUT', '/data/bts/OT-CST-P1', { data: { ...ot, etat: 'Clôturé' }, unit: U, system: 'CFO', version: 1 });
    assert.equal(r.status, 403); assert.match(r.body.error.message, /clôture est faite par le chargé/);
    r = await tec.call('PUT', '/data/bts/OT-CST-P1', { data: { ...ot, etat: 'À clôturer', panne: 'x' }, unit: U, system: 'CFO', version: 1 });
    assert.equal(r.status, 200);
    // notification au chargé et au responsable du système (pas à celui d'un autre système, pas à l'auteur)
    const nb = async (c) => (await c.call('GET', '/notifications')).body;
    assert.ok(await attendreQue(async () => (await nb(chg)).nonLues === 1 && (await nb(resp)).nonLues === 1));
    assert.equal((await nb(autre)).nonLues, 0); assert.equal((await nb(tec)).nonLues, 0);
    const n = (await nb(chg)).items[0];
    assert.match(n.texte, /OT OT-CST-P1 — CFO\.CST\.SST\.01 à clôturer : saisie terminée par p\.tech/);
    assert.equal(n.recordId, 'OT-CST-P1');
    assert.ok(await attendreQue(() => mails.length === 1));
    assert.deepEqual(mails[0].bcc.sort(), ['charge@setram.dz', 'resp@setram.dz']);
    assert.ok(!/panne|cause/i.test(mails[0].text), 'aucun détail technique dans l\'e-mail');
    // lu / tout lu
    assert.equal((await chg.call('POST', '/notifications/lues', { ids: [n.id] })).status, 200);
    assert.equal((await nb(chg)).nonLues, 0);
    assert.equal((await chg.call('POST', '/notifications/lues', {})).status, 400);

    // le chargé clôture : le responsable est prévenu ; l'OT passe « À valider » par la DG
    r = await chg.call('PUT', '/data/bts/OT-CST-P1', { data: { ...ot, etat: 'Clôturé', panne: 'x' }, unit: U, system: 'CFO', version: 2 });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.validationDG.etat, 'À valider');
    assert.ok(await attendreQue(async () => (await nb(resp)).items.some((x) => x.type === 'ot_cloture')));
    assert.ok(!(await nb(chg)).items.some((x) => x.type === 'ot_cloture'));
    // le technicien ne modifie plus un OT clôturé
    assert.equal((await tec.call('PUT', '/data/bts/OT-CST-P1', { data: { ...ot, etat: 'Clôturé', panne: 'y' }, unit: U, system: 'CFO', version: 3 })).status, 403);
  } finally { _definirTransport(null); }
});

test('validation des OT : le responsable maintenance valide ou fait reprendre (motif) ; l\'expert DG ne valide plus les OT ; personne d\'autre ne se valide', async () => {
  const U = 'Constantine';
  const droitsToutes = Object.fromEntries(['Alger', 'Oran', 'Constantine'].map((u) => [u, { systems: ['CFO'], volets: [0, 1, 2, 3, 6] }]));
  const exp = await newUser('p.expert', droitsToutes, undefined, 'Expert DG');
  const connecter = async (id) => { const c = new Client(); assert.equal((await c.call('POST', '/auth/login', { id, password: 'Motdepasse2026ok' })).status, 200); return c; };
  const chg = await connecter('p.charge');
  const resp = await connecter('p.resp');
  const autre = await connecter('p.resp.mr');
  const lire = async () => (await admin.call('GET', '/data/bts?unit=Constantine')).body.items.find((i) => i.id === 'OT-CST-P1');
  let cur = await lire();
  // l'expert DG ne touche plus aux OT (ni saisie, ni validation, ni création)
  let r = await exp.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, panne: 'modifiée' }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 403);
  r = await exp.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, validationDG: { etat: 'Validé' } }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 403); assert.match(r.body.error.message, /responsable maintenance/);
  assert.equal((await exp.call('PUT', '/data/bts/OT-NEW', { data: { code: 'OT-NEW' }, unit: U, system: 'CFO' })).status, 403);
  // responsable d'un autre système : pas d'accès à l'OT
  assert.equal((await autre.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, validationDG: { etat: 'Validé' } }, unit: U, system: 'CFO', version: cur.version })).status, 403);
  // à reprendre sans motif : refusé ; avec motif : l'OT revient « À clôturer » et le chargé est prévenu
  r = await resp.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, etat: 'À clôturer', validationDG: { etat: 'À reprendre' } }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 403);
  r = await resp.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, validationDG: { etat: 'À reprendre', motif: 'x' } }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 403);                                         // doit revenir « À clôturer »
  r = await resp.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, etat: 'À clôturer', validationDG: { etat: 'À reprendre', motif: 'Cause non renseignée', par: 'quelqu\'un' } }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.validationDG.parId, 'p.resp');                // signé par le serveur
  assert.ok(await attendreQue(async () => (await chg.call('GET', '/notifications')).body.items.some((x) => x.type === 'ot_a_reprendre' && /Cause non renseignée/.test(x.texte))));
  // un OT non clôturé ne se valide pas
  cur = await lire();
  assert.equal((await resp.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, validationDG: { etat: 'Validé' } }, unit: U, system: 'CFO', version: cur.version })).status, 403);
  // le chargé ne peut pas se valider lui-même : la validation est recalculée par le serveur
  r = await chg.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, etat: 'Clôturé', cause: 'Ventilation', validationDG: { etat: 'Validé' } }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 200); assert.equal(r.body.data.validationDG.etat, 'À valider');
  cur = await lire();
  r = await resp.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data, validationDG: { etat: 'Validé' } }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.validationDG.etat, 'Validé'); assert.equal(r.body.data.validationDG.parId, 'p.resp');
  // une saisie ultérieure qui ne touche pas la validation la conserve
  cur = await lire();
  r = await chg.call('PUT', '/data/bts/OT-CST-P1', { data: { ...cur.data }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.body.data.validationDG.etat, 'Validé');
  // référentiel : création / modification par le chargé -> « À valider » ; l'avancement d'un plan ne la remet pas en cause
  r = await chg.call('PUT', '/data/planning/PREV-CST-P1', { data: { code: 'PREV-CST-P1', eq: 'CFO.CST.SST.01', periode: 'Mensuel', date: '2026-11-01' }, unit: U, system: 'CFO' });
  assert.equal(r.body.data.validationDG.etat, 'À valider');
  r = await exp.call('PUT', '/data/planning/PREV-CST-P1', { data: { ...r.body.data, validationDG: { etat: 'Validé' } }, unit: U, system: 'CFO', version: 1 });
  assert.equal(r.status, 200);
  r = await chg.call('PUT', '/data/planning/PREV-CST-P1', { data: { ...r.body.data, date: '2026-12-01', dernier: '2026-11-01' }, unit: U, system: 'CFO', version: 2 });
  assert.equal(r.body.data.validationDG.etat, 'Validé');
  r = await chg.call('PUT', '/data/planning/PREV-CST-P1', { data: { ...r.body.data, periode: 'Trimestriel' }, unit: U, system: 'CFO', version: 3 });
  assert.equal(r.body.data.validationDG.etat, 'À valider');
  // l'expert voit son système sur toutes les unités, pas les autres systèmes
  await admin.call('PUT', '/data/equipements/EQ-EXP-MR', { data: { code: 'EQ-EXP-MR' }, unit: 'Oran', system: 'MR' });
  await admin.call('PUT', '/data/equipements/EQ-EXP-CFO', { data: { code: 'EQ-EXP-CFO' }, unit: 'Oran', system: 'CFO' });
  const vus = (await exp.call('GET', '/data/equipements')).body.items.map((i) => i.id);
  assert.ok(vus.includes('EQ-EXP-CFO') && !vus.includes('EQ-EXP-MR'));
});

test('administrateur UO : tous les systèmes de son unité, pas d\'import ; comptes seulement si le super admin lui donne la main', async () => {
  const uo = await newUser('p.admin.uo', { Oran: { systems: ['CFO'], volets: [0, 1, 2, 3, 4, 5, 6] } }, undefined, 'Administrateur UO');
  const moi = (await uo.call('GET', '/auth/me')).body.user;
  assert.deepEqual(moi.droits.Oran.systems, ['*']); assert.equal(moi.gestionComptes, false);
  assert.equal((await uo.call('PUT', '/data/equipements/EQ-UO-1', { data: { code: 'EQ-UO-1' }, unit: 'Oran', system: 'VOIE' })).status, 200);  // tout système
  assert.equal((await uo.call('PUT', '/data/equipements/EQ-UO-2', { data: { code: 'EQ-UO-2' }, unit: 'Alger', system: 'VOIE' })).status, 403); // autre unité
  assert.equal((await uo.call('POST', '/import', { collections: { pieces: [] } })).status, 403);
  assert.equal((await uo.call('GET', '/users')).status, 403);                       // pas la main
  // le super admin lui donne la main
  assert.equal((await admin.call('PUT', '/users/p.admin.uo', { gestionComptes: true })).status, 200);
  const liste = (await uo.call('GET', '/users')).body.users.map((u) => u.id);
  assert.ok(liste.includes('p.admin.uo') && !liste.includes('admin') && !liste.includes('p.charge'));   // ses unités seulement
  const nouveau = { id: 'p.tech.oran', nom: 'Tech Oran', role: 'Technicien', password: 'Provisoire2026ok', droits: { Oran: { systems: ['CFO'], volets: [2] } } };
  assert.equal((await uo.call('POST', '/users', nouveau)).status, 201);
  assert.equal((await uo.call('POST', '/users', { ...nouveau, id: 'p.x1', droits: { Alger: { systems: ['CFO'], volets: [2] } } })).status, 403);  // autre unité
  assert.equal((await uo.call('POST', '/users', { ...nouveau, id: 'p.x2', role: 'Expert DG' })).status, 400);                                     // profil réservé
  assert.equal((await uo.call('POST', '/users', { ...nouveau, id: 'p.x3', superAdmin: true })).status, 201);                                     // ignoré : pas super admin
  assert.equal((await admin.call('GET', '/users')).body.users.find((u) => u.id === 'p.x3').superAdmin, false);
  assert.equal((await uo.call('PUT', '/users/p.admin.uo', { gestionComptes: true })).status, 403);   // pas sur lui-même
  assert.equal((await uo.call('PUT', '/users/p.charge', { nom: 'x' })).status, 403);                 // hors périmètre
  assert.equal((await uo.call('GET', '/users/audit/log')).status, 403);
  // le super admin lui retire la main : effet immédiat
  assert.equal((await admin.call('PUT', '/users/p.admin.uo', { gestionComptes: false })).status, 200);
  assert.equal((await uo.call('GET', '/users')).status, 403);
  const audit = (await admin.call('GET', '/users/audit/log?limit=50')).body.entries.find((e) => e.action === 'user_updated' && e.detail.id === 'p.admin.uo' && e.detail.gestionComptes === false);
  assert.ok(audit, 'retrait de la main tracé');
});

test('migration des codes : LAC devient un système, BILLETTIQUE devient BIL (simulation, puis application en une transaction)', async () => {
  const { migrerCodes } = await import('../src/migrer-codes.js');
  const put = (c, id, unit, system, data) => q(`INSERT INTO records (collection, id, unit, system, data) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (collection, id) DO UPDATE SET unit=EXCLUDED.unit, system=EXCLUDED.system, data=EXCLUDED.data, deleted=false`, [c, id, unit, system, JSON.stringify(data)]);
  await put('systemes', 'CFO', '', null, { code: 'CFO', nom: 'Courants Forts', ordre: 0 });
  await put('systemes', 'BILLETTIQUE', '', null, { code: 'BILLETTIQUE', nom: 'Billettique', ordre: 3 });
  await put('arborescence', 'CFO', '', null, { system: 'CFO', header: true, ordre: 0 });
  await put('arborescence', 'CFO.LAC', '', null, { system: 'CFO', code: 'LAC', sub: 'LAC / Caténaire', ordre: 1 });
  await put('arborescence', 'BILLETTIQUE', '', null, { system: 'BILLETTIQUE', header: true, ordre: 3 });
  await put('arborescence', 'BILLETTIQUE.PTL', '', null, { system: 'BILLETTIQUE', code: 'PTL', sub: 'Portillons', ordre: 0 });
  await put('equipements', 'CFO.MST.LAC.01', 'Mostaganem', 'CFO', { code: 'CFO.MST.LAC.01', system: 'CFO', subCode: 'LAC', unit: 'Mostaganem', nom: 'Fil de contact', sousEquip: [{ code: 'CFO.MST.LAC.01.SE01', nom: 'Console' }] });
  await put('equipements', 'CFO.MST.SST.01', 'Mostaganem', 'CFO', { code: 'CFO.MST.SST.01', system: 'CFO', subCode: 'SST', nom: 'Transformateur' });
  await put('equipements', 'BILLETTIQUE.MST.PTL.01', 'Mostaganem', 'BILLETTIQUE', { code: 'BILLETTIQUE.MST.PTL.01', system: 'BILLETTIQUE', subCode: 'PTL', nom: 'Portillon' });
  await put('dis', 'DI-MST-MIG-1', 'Mostaganem', 'CFO', { code: 'DI-MST-MIG-1', eq: 'CFO.MST.LAC.01', nom: 'Fil de contact — CFO.MST.LAC.01.SE01', designation: 'Usure' });
  await put('bts', 'OT-MST-MIG-1', 'Mostaganem', 'BILLETTIQUE', { code: 'OT-MST-MIG-1', eq: 'BILLETTIQUE.MST.PTL.01', consigne: 'Voir BILLETTIQUE.MST.PTL.01' });
  await put('planning', 'PREV-MST-MIG', 'Mostaganem', 'CFO', { code: 'PREV-MST-MIG', eq: 'CFO.MST.LAC.01', sys: 'CFO' });
  await put('prestataires', 'EXT-MIG', '', null, { nom: 'Billet-Tech', systemes: ['BILLETTIQUE'] });
  await admin.call('POST', '/users', { id: 'mig.cfo', nom: 'Mig', role: 'Chargé système', password: 'Provisoire2026ok', droits: { Mostaganem: { systems: ['CFO', 'BILLETTIQUE'], volets: [0, 1, 2] } } });
  const lire = async (c, id) => (await q('SELECT system, data, deleted FROM records WHERE collection=$1 AND id=$2', [c, id])).rows[0];

  // simulation : rapport, rien d'écrit
  const sim = await migrerCodes({ appliquer: false });
  assert.equal(sim.applique, false); assert.deepEqual(sim.conflits, []);
  assert.ok(sim.idsRenommes.includes('equipements : CFO.MST.LAC.01 -> LAC.MST.CAT.01'));
  assert.equal((await lire('equipements', 'CFO.MST.LAC.01')).deleted, false);
  assert.equal(await lire('equipements', 'LAC.MST.CAT.01'), undefined);

  // application
  const r = await migrerCodes({ appliquer: true });
  assert.equal(r.applique, true);
  const lac = await lire('equipements', 'LAC.MST.CAT.01');
  assert.equal(lac.system, 'LAC'); assert.equal(lac.data.system, 'LAC'); assert.equal(lac.data.subCode, 'CAT');
  assert.equal(lac.data.sousEquip[0].code, 'LAC.MST.CAT.01.SE01');
  assert.equal((await lire('equipements', 'CFO.MST.LAC.01')).deleted, true);                      // ancien code conservé, supprimé logiquement
  assert.equal((await lire('equipements', 'CFO.MST.SST.01')).system, 'CFO');                      // le reste de CFO ne bouge pas
  assert.equal((await lire('equipements', 'BIL.MST.PTL.01')).system, 'BIL');
  const di = await lire('dis', 'DI-MST-MIG-1');
  assert.equal(di.system, 'LAC'); assert.equal(di.data.eq, 'LAC.MST.CAT.01'); assert.equal(di.data.nom, 'Fil de contact — LAC.MST.CAT.01.SE01');
  const ot = await lire('bts', 'OT-MST-MIG-1');
  assert.equal(ot.system, 'BIL'); assert.equal(ot.data.consigne, 'Voir BIL.MST.PTL.01');
  const pl = await lire('planning', 'PREV-MST-MIG');
  assert.equal(pl.system, 'LAC'); assert.equal(pl.data.sys, 'LAC');
  assert.deepEqual((await lire('prestataires', 'EXT-MIG')).data.systemes, ['BIL']);
  assert.equal((await lire('systemes', 'BIL')).data.code, 'BIL');
  assert.equal((await lire('systemes', 'LAC')).data.nom, 'Ligne Aérienne de Contact');
  assert.equal((await lire('arborescence', 'CFO.LAC')).deleted, true);
  assert.equal((await lire('arborescence', 'LAC.CAT')).data.system, 'LAC');
  assert.equal((await lire('arborescence', 'BIL.PTL')).data.system, 'BIL');
  const u = (await q("SELECT droits FROM users WHERE id='mig.cfo'")).rows[0];
  assert.deepEqual(u.droits.Mostaganem.systems.sort(), ['BIL', 'CFO', 'LAC']);                   // qui avait CFO garde la LAC
  assert.equal((await q("SELECT 1 FROM audit_log WHERE action='migration_codes'")).rows.length, 1);
  // rejouable : plus rien à changer
  const encore = await migrerCodes({ appliquer: true });
  assert.deepEqual(encore.idsRenommes, []); assert.equal(encore.comptes, 0);
});

test('profils créés par le super administrateur ; profils de consultation (Directeur UO / DG)', async () => {
  // un « Coordinateur méthodes » : DI + OT + préventif, clôture, sans validation
  let r = await admin.call('PUT', '/data/profils/Coordinateur méthodes', { data: { libelle: 'Méthodes', volets: [1, 2, 3, 9], cloture: true, rapports: 'pirate' } });
  assert.equal(r.status, 200);
  const coord = await newUser('p.coord', { Oran: { systems: ['CFO'], volets: [1, 2, 3, 4] } }, undefined, 'Coordinateur méthodes');
  const moi = (await coord.call('GET', '/auth/me')).body.user;
  assert.deepEqual(moi.droits.Oran.volets, [1, 2, 3]);                                      // volets limités au profil (9 et 4 écartés)
  assert.equal((await coord.call('PUT', '/data/bts/OT-ORN-C1', { data: { code: 'OT-ORN-C1', etat: 'Clôturé' }, unit: 'Oran', system: 'CFO' })).status, 200);
  assert.equal((await coord.call('PUT', '/data/profils/X', { data: { volets: [0] } })).status, 403);      // organigramme : super admin seul
  assert.equal((await coord.call('PUT', '/data/systemes/NOUV', { data: { code: 'NOUV' } })).status, 403);
  // retiré du catalogue : le compte n'a plus de capacités particulières mais garde ses droits par volet
  assert.equal((await admin.call('DELETE', '/data/profils/Coordinateur méthodes')).status, 200);
  assert.equal((await admin.call('POST', '/users', { id: 'p.coord2', nom: 'x', role: 'Coordinateur méthodes', password: 'Provisoire2026ok', droits: {} })).status, 400);
  // Directeur UO : voit son unité, ne modifie rien
  const dir = await newUser('p.dir.uo', { Oran: { systems: ['CFO'], volets: [0, 1, 2] } }, undefined, 'Directeur UO');
  assert.deepEqual((await dir.call('GET', '/auth/me')).body.user.droits.Oran.systems, ['*']);
  assert.ok((await dir.call('GET', '/data/bts')).body.items.some((i) => i.id === 'OT-ORN-C1'));
  r = await dir.call('PUT', '/data/dis/DI-ORN-DIR', { data: { code: 'DI-ORN-DIR', etat: 'À Transmettre' }, unit: 'Oran', system: 'CFO' });
  assert.equal(r.status, 403); assert.match(r.body.error.message, /consultation uniquement/);
});

test('rapports d\'activité : UO -> experts DG (erreurs, commentaire) -> responsable DG -> correction -> nouvelle revue -> clôture', async () => {
  const U = 'Ouargla';
  const tous = (v) => Object.fromEntries(['Alger', 'Oran', 'Ouargla'].map((u) => [u, { systems: ['CFO'], volets: v }]));
  const uo = await newUser('r.uo', { [U]: { systems: ['*'], volets: [0, 1, 2, 3, 4, 5, 6, 7] } }, undefined, 'Administrateur UO');
  const e1 = await newUser('r.exp1', tous([0, 1, 2, 3, 6, 7]), undefined, 'Expert DG');
  const e2 = await newUser('r.exp2', tous([0, 1, 2, 3, 6, 7]), undefined, 'Expert DG');
  const rdg = await newUser('r.resp.dg', tous([0, 1, 2, 3, 4, 5, 6, 7]), undefined, 'Responsable DG');
  const chg = await newUser('r.charge', { [U]: { systems: ['CFO'], volets: [0, 1, 2] } }, undefined, 'Chargé système');
  const XLSX = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....[Content_Types].xml xl/workbook.xml xl/worksheets/sheet1.xml')]);
  const DOCX = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....word/document.xml')]);
  const XLSM = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....xl/workbook.xml xl/vbaProject.bin')]);
  const id = (await uo.call('POST', '/data/rapports/next-code', { unit: U })).body.codes[0];
  assert.match(id, new RegExp(`^RAP-OUA-${YEAR}-\\d{3}$`));
  const lire = async () => (await admin.call('GET', `/data/rapports?unit=${U}`)).body.items.find((i) => i.id === id);
  const ecrire = async (c, data) => { const cur = await lire(); return c.call('PUT', `/data/rapports/${id}`, { data, unit: U, version: cur?.version }); };
  // 1. brouillon, fichiers contrôlés par leur contenu, pas d'envoi sans fichier
  let r = await uo.call('PUT', `/data/rapports/${id}`, { data: { code: id, unit: U, titre: 'Rapport septembre', periode: '2026-09', fichiers: [] }, unit: U });
  assert.equal(r.status, 200); assert.equal(r.body.data.etat, 'Brouillon');
  assert.equal((await chg.call('GET', '/data/rapports')).body.items.length, 0);                 // le chargé n'a pas le volet rapports
  assert.equal((await upload(uo, { collection: 'rapports', recordId: id, name: 'macro.xlsm' }, XLSM, 'application/octet-stream')).status, 415);
  assert.equal((await upload(e1, { collection: 'rapports', recordId: id, name: 'x.xlsx' }, XLSX, 'application/octet-stream')).status, 403);   // l'expert ne dépose pas
  const f1 = await upload(uo, { collection: 'rapports', recordId: id, name: 'Rapport.xlsx' }, XLSX, 'application/octet-stream');
  assert.equal(f1.status, 201); assert.equal(f1.body.mime, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const f2 = await upload(uo, { collection: 'rapports', recordId: id, name: 'Rapport.docx' }, DOCX, 'application/octet-stream');
  assert.equal(f2.status, 201);
  const dl = await download(e1, f1.body.id);
  assert.equal(dl.status, 200); assert.match(dl.headers.get('content-disposition'), /^attachment/);
  let cur = (await lire()).data;
  assert.equal((await ecrire(uo, { ...cur, etat: 'Envoyé' })).status, 403);                     // pas de fichier déclaré dans le rapport
  const fichiers = [f1.body, f2.body].map((f) => ({ id: f.id, nom: f.name, mime: f.mime, tour: 1 }));
  // 2. envoi : les experts ayant le volet rapports sur l'unité sont attendus et notifiés
  r = await ecrire(uo, { ...cur, fichiers, etat: 'Envoyé' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.attendus.sort(), ['r.exp1', 'r.exp2']);
  const notifs = async (c) => (await c.call('GET', '/notifications')).body.items;
  assert.ok(await attendreQue(async () => (await notifs(e1)).some((n) => n.type === 'rapport_a_revoir' && n.recordId === id)));
  assert.equal(libelleEtatRapport(r.body.data), 'Envoyé aux experts DG pour validation');
  assert.equal((await upload(uo, { collection: 'rapports', recordId: id, name: 'tard.xlsx' }, XLSX, 'application/octet-stream')).status, 403);   // entre les mains de la DG
  assert.equal((await ecrire(uo, { ...(await lire()).data, titre: 'modifié' })).status, 403);
  // 3. revues : chacun la sienne ; le responsable DG ne décide qu'après toutes les revues
  cur = (await lire()).data;
  assert.equal((await ecrire(e1, { ...cur, revues: { 1: { 'r.exp2': { erreurs: 0, terminee: true } } } })).status, 403);
  // l'expert 1 commence son analyse (sans la terminer) : « En cours d'analyse par les experts DG »
  r = await ecrire(e1, { ...cur, revues: { 1: { 'r.exp1': { nom: 'Expert 1', erreurs: 0, commentaire: '', terminee: false } } } });
  assert.equal(r.status, 200); assert.equal(r.body.data.etat, 'Envoyé');
  assert.equal(libelleEtatRapport(r.body.data), 'En cours d\'analyse par les experts DG');
  assert.ok(r.body.data.historique.some((x) => x.action === 'Analyse commencée (Expert 1)'));
  cur = (await lire()).data;
  r = await ecrire(e1, { ...cur, revues: { 1: { 'r.exp1': { nom: 'Expert 1', erreurs: 2, commentaire: 'MTBF CFO faux ; OT non clôturés comptés', terminee: true } } } });
  assert.equal(r.status, 200); assert.equal(r.body.data.etat, 'Envoyé');
  assert.equal(libelleEtatRapport(r.body.data), 'En cours d\'analyse par les experts DG');   // le 2e expert n'a pas fini
  cur = (await lire()).data;
  assert.equal((await ecrire(rdg, { ...cur, etat: 'Clôturé' })).status, 403);
  r = await ecrire(e2, { ...cur, revues: { 1: { ...cur.revues[1], 'r.exp2': { nom: 'Expert 2', erreurs: 0, commentaire: '', terminee: true } } } });
  assert.equal(r.status, 200); assert.equal(r.body.data.etat, 'À valider DG');
  assert.equal(libelleEtatRapport(r.body.data), 'En attente de validation du responsable ingénierie DG');
  assert.ok(await attendreQue(async () => (await notifs(rdg)).some((n) => n.type === 'rapport_a_valider' && /2 erreur/.test(n.texte))));
  // 4. responsable DG : clôture refusée (erreurs) ; renvoi pour correction -> l'UO est notifiée
  cur = (await lire()).data;
  r = await ecrire(rdg, { ...cur, etat: 'Clôturé' });
  assert.equal(r.status, 403); assert.match(r.body.error.message, /renvoyez le rapport/);
  r = await ecrire(rdg, { ...cur, etat: 'À corriger', decision: { motif: 'Corriger le MTBF CFO' } });
  assert.equal(r.status, 200); assert.equal(r.body.data.decision.etat, 'À corriger');
  assert.equal(libelleEtatRapport(r.body.data), 'Envoyé à l\'UO pour correction');
  assert.ok(await attendreQue(async () => (await notifs(uo)).some((n) => n.type === 'rapport_a_corriger')));
  // 5. l'UO corrige (nouveau fichier) et renvoie : tour 2, les experts sont de nouveau notifiés et revoient
  const f3 = await upload(uo, { collection: 'rapports', recordId: id, name: 'Rapport_v2.xlsx' }, XLSX, 'application/octet-stream');
  assert.equal(f3.status, 201);
  cur = (await lire()).data;
  r = await ecrire(uo, { ...cur, fichiers: [...cur.fichiers, { id: f3.body.id, nom: f3.body.name, mime: f3.body.mime, tour: 2 }], etat: 'Envoyé' });
  assert.equal(r.status, 200); assert.equal(r.body.data.tour, 2); assert.equal(r.body.data.etat, 'Envoyé');
  assert.ok(await attendreQue(async () => (await notifs(e2)).filter((n) => n.type === 'rapport_a_revoir' && n.recordId === id).length === 2));
  for (const [c, nom] of [[e1, 'r.exp1'], [e2, 'r.exp2']]) {
    cur = (await lire()).data;
    r = await ecrire(c, { ...cur, revues: { ...cur.revues, 2: { ...(cur.revues[2] || {}), [nom]: { nom, erreurs: 0, commentaire: '', terminee: true } } } });
    assert.equal(r.status, 200);
  }
  cur = (await lire()).data;
  assert.equal(cur.etat, 'À valider DG');
  r = await ecrire(rdg, { ...cur, etat: 'Clôturé' });
  assert.equal(r.status, 200); assert.equal(r.body.data.etat, 'Clôturé');
  const h = r.body.data.historique.map((x) => x.action);
  assert.ok(h.includes('Envoyé aux experts DG pour validation') && h.includes('Correction renvoyée aux experts DG pour validation') && h.includes('Clôturé par le responsable DG'));
  assert.ok(await attendreQue(async () => (await notifs(uo)).some((n) => n.type === 'rapport_cloture')));
  // super administrateur : statut modifiable à la main (réouverture)
  r = await admin.call('PUT', `/data/rapports/${id}`, { data: { ...r.body.data, etat: 'À corriger' }, unit: U, version: r.body.version });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.historique.some((x) => x.action === 'Statut : Clôturé → Envoyé à l\'UO pour correction'));

  // suppression : réservée au super administrateur, sauf main donnée à un profil par le super administrateur
  const del = (c) => c.call('DELETE', `/data/rapports/${id}`);
  assert.equal((await del(e1)).status, 403);                                     // expert : non
  assert.equal((await del(rdg)).status, 403);                                    // responsable DG : non, tant que la main n'est pas donnée
  assert.equal((await del(uo)).status, 403);                                     // UO : brouillon seulement
  assert.equal((await admin.call('PUT', '/data/profils/Responsable%20DG', { data: { surcharge: true, supprimerRapports: true } })).status, 200);
  assert.equal((await del(e1)).status, 403);                                     // le droit est donné au profil choisi, pas aux autres
  assert.equal((await del(rdg)).status, 200);                                    // profil à qui la main est donnée : oui, à tout statut
  assert.equal((await lire()), undefined);
  assert.equal((await admin.call('DELETE', '/data/profils/Responsable%20DG')).status, 200);   // main retirée
});

// ───────────────────────── Mode démonstration ─────────────────────────
const { seedDemo, resetDemo, demoDejaPresente } = await import('../src/demo/seed.js');
const { genererDemo } = await import('../src/demo/donnees.js');
const { lignesReferentiels } = await import('../src/demo/referentiels.js');
const { config: cfg } = await import('../src/config.js');

test('repartir de zéro : réservé au super administrateur, confirmation + sauvegarde exigées, archivage, numérotation à 0001', async () => {
  const vivants = async (c) => (await q('SELECT count(*)::int AS n FROM records WHERE collection=$1 AND NOT deleted', [c])).rows[0].n;
  await admin.call('PUT', '/data/systemes/SYS-RZ', { data: { code: 'SYS-RZ' } });
  await admin.call('PUT', `/data/dis/DI-OUA-${YEAR}-0042`, { data: { code: `DI-OUA-${YEAR}-0042` }, unit: 'Ouargla', system: 'CFO' });
  await admin.call('PUT', '/data/pieces/P-RZ', { data: { code: 'P-RZ' }, unit: 'Alger' });
  const avantSys = await vivants('systemes');
  const avantDis = await vivants('dis');
  assert.ok(avantDis > 0);

  await admin.call('POST', '/users', { id: 'resp.rz', nom: 'Resp RZ', role: 'Responsable', password: 'Resp2026motdepasse', droits: { Alger: { systems: ['CFO'], volets: [0, 1, 2, 3, 4, 5, 6] } } });
  await q("UPDATE users SET must_change_pw=false WHERE id='resp.rz'");
  const resp = new Client();
  assert.equal((await resp.call('POST', '/auth/login', { id: 'resp.rz', password: 'Resp2026motdepasse' })).status, 200);
  assert.equal((await resp.call('POST', '/admin/reinitialiser', { confirmation: 'REPARTIR DE ZERO', sauvegardeFaite: true })).status, 403, 'même avec tous les volets, réservé au super administrateur');
  let r = await admin.call('POST', '/admin/reinitialiser', { confirmation: 'oui', sauvegardeFaite: true });
  assert.equal(r.status, 400);
  r = await admin.call('POST', '/admin/reinitialiser', { confirmation: 'REPARTIR DE ZERO' });
  assert.equal(r.status, 400);
  assert.equal(await vivants('dis'), avantDis, 'refus = rien de modifié');

  const depuis = new Date(Date.now() - 1000).toISOString();
  r = await admin.call('POST', '/admin/reinitialiser', { confirmation: 'repartir de zero', sauvegardeFaite: true });
  assert.equal(r.status, 200);
  assert.equal(r.body.collections.dis, avantDis);
  assert.ok(r.body.collections.pieces >= 1);
  assert.equal(r.body.numerotation, true);
  for (const c of ['dis', 'bts', 'equipements', 'pieces', 'intervenants']) assert.equal(await vivants(c), 0, c);
  assert.equal(await vivants('systemes'), avantSys, 'référentiels conservés par défaut');
  assert.ok((await admin.call('GET', '/users')).body.users.length >= 2, 'comptes conservés');
  // archivage complet, restaurable
  const arch = (await q('SELECT count(*)::int AS n FROM records_archive WHERE reinitialisation=$1', [r.body.reinitialisation])).rows[0].n;
  assert.equal(arch, r.body.total);
  // les autres navigateurs voient les suppressions à la synchronisation suivante
  const sync = (await admin.call('GET', `/data/dis?since=${encodeURIComponent(depuis)}`)).body.items;
  assert.ok(sync.length >= avantDis && sync.every(i => i.deleted));
  // numérotation repartie de 1, et le numéro réattribué s'enregistre (recréation sur l'élément archivé)
  const n = await admin.call('POST', '/data/dis/next-code', { unit: 'Ouargla' });
  assert.deepEqual(n.body.codes, [`DI-OUA-${YEAR}-0001`]);
  assert.equal((await admin.call('PUT', `/data/dis/DI-OUA-${YEAR}-0001`, { data: { x: 2 }, unit: 'Ouargla', system: 'CFO' })).status, 200);
  const a = (await q("SELECT detail FROM audit_log WHERE action='reinitialisation' ORDER BY id DESC LIMIT 1")).rows[0];
  assert.equal(a.detail.total, r.body.total);

  // référentiels inclus sur demande, numérotation conservée sur demande
  r = await admin.call('POST', '/admin/reinitialiser', { confirmation: 'REPARTIR DE ZERO', sauvegardeFaite: true, referentiels: true, numerotation: false });
  assert.equal(r.status, 200);
  assert.equal(await vivants('systemes'), 0);
  assert.deepEqual((await admin.call('POST', '/data/dis/next-code', { unit: 'Ouargla' })).body.codes, [`DI-OUA-${YEAR}-0002`]);
});

test('démo : la route des comptes publics n\'existe que si DEMO=1', async () => {
  cfg.demo = false;
  assert.equal((await anon.call('GET', '/demo')).status, 404);
  cfg.demo = true;
  try {
    const r = await anon.call('GET', '/demo');
    assert.equal(r.status, 200); assert.equal(r.body.demo, true);
    assert.ok(r.body.comptes.length >= 5 && r.body.comptes.every(c => c.id.startsWith('demo.') && c.motDePasse.length >= 10 && c.description));
  } finally { cfg.demo = false; }
});

test('démo : données créées, comptes utilisables, périmètres respectés, numérotation qui continue', async () => {
  await q(`DELETE FROM records WHERE collection NOT IN ('x')`); await q('DELETE FROM counters');
  assert.equal(await demoDejaPresente(), false);
  const d = await seedDemo(new Date());
  assert.equal(await demoDejaPresente(), true);
  const n = async (c) => (await q('SELECT count(*)::int AS n FROM records WHERE collection=$1 AND NOT deleted', [c])).rows[0].n;
  assert.equal(await n('dis'), d.collections.dis.length); assert.equal(await n('equipements'), d.collections.equipements.length);
  assert.equal(await n('systemes'), lignesReferentiels().systemes.length); assert.ok(await n('arborescence') > 20);

  const login = async (id, password) => { const c = new Client(); const r = await c.call('POST', '/auth/login', { id, password }); assert.equal(r.status, 200, id); assert.equal(r.body.user.mustChangePw, false); return c; };
  const comptes = Object.fromEntries(d.users.map(u => [u.id, u]));
  const tech = await login('demo.technicien', comptes['demo.technicien'].password);
  const ots = (await tech.call('GET', '/data/bts')).body.items;          // profil Technicien : volet OT seulement
  assert.ok(ots.length > 5 && ots.every(i => i.unit === 'Alger' && ['CFO', 'CFA', 'BIL'].includes(i.system)), 'le technicien ne voit que son périmètre');
  const dir = await login('demo.direction', comptes['demo.direction'].password);
  assert.ok(new Set((await dir.call('GET', '/data/dis')).body.items.map(i => i.unit)).size >= 4, 'la direction voit toutes les unités');
  assert.equal((await dir.call('PUT', '/data/dis/DI-X', { unit: 'Alger', system: 'CFO', data: { code: 'DI-X' } })).status, 403);   // lecture seule en pratique
  const expl = await login('demo.exploitation', comptes['demo.exploitation'].password);
  assert.equal((await expl.call('GET', '/data/bts')).body.items.length, 0);
  const mag = await login('demo.magasin', comptes['demo.magasin'].password);
  const piecesMag = (await mag.call('GET', '/data/pieces')).body.items;
  assert.ok(piecesMag.length >= 15);
  assert.ok(piecesMag.every(i => i.unit === 'Alger'), 'le magasinier d\'Alger ne voit que le magasin d\'Alger');
  await login('demo.admin', comptes['demo.admin'].password);

  // la numérotation continue après les données de démonstration (pas de doublon avec les DI existantes)
  const max = Math.max(...d.collections.dis.filter(r => r.id.startsWith(`DI-ALG-${new Date().getFullYear()}-`)).map(r => Number(r.id.slice(-4))));
  const r = await expl.call('POST', '/data/dis/next-code', { unit: 'Alger' });
  assert.equal(r.status, 200); assert.equal(Number(r.body.codes[0].slice(-4)), max + 1);
});

test('démo : gestion des comptes et mots de passe verrouillés ; reste du site utilisable', async () => {
  const c = new Client(); await c.call('POST', '/auth/login', { id: 'demo.admin', password: 'Demo2026-Admin' });
  cfg.demo = true;
  try {
    for (const [m, p, b] of [['POST', '/users', { id: 'intrus', nom: 'x', role: 'Technicien', password: 'Motdepasse2026ok', droits: {} }], ['PUT', '/users/demo.technicien', { actif: false }], ['DELETE', '/users/demo.technicien'], ['POST', '/auth/change-password', { current: 'Demo2026-Admin', next: 'Autre2026-mdp-ok' }]]) {
      const r = await c.call(m, p, b); assert.equal(r.status, 403, `${m} ${p}`); assert.match(r.body.error.message, /démonstration/);
    }
    assert.equal((await c.call('GET', '/users')).status, 200);                               // consultation toujours possible
    assert.equal((await c.call('GET', '/data/dis')).status, 200);
    assert.equal((await c.call('POST', '/auth/login', { id: 'demo.admin', password: 'Demo2026-Admin' })).status, 200);
  } finally { cfg.demo = false; }
  assert.equal((await q("SELECT count(*)::int AS n FROM users WHERE id='intrus'")).rows[0].n, 0);
});

test('démo : remise à zéro = retour exact à l\'état initial (modifications, photos et comptes retirés)', async () => {
  const c = new Client(); await c.call('POST', '/auth/login', { id: 'demo.admin', password: 'Demo2026-Admin' });
  const avant = (await c.call('GET', '/data/dis')).body.items.length;
  await c.call('DELETE', `/data/dis/${(await c.call('GET', '/data/dis')).body.items[0].id}`);
  await c.call('PUT', '/data/pieces/P-VISITEUR', { data: { code: 'P-VISITEUR', nom: 'Ajouté par un visiteur' }, unit: 'Alger' });
  const dis0 = (await c.call('GET', '/data/dis')).body.items[0].id;
  await upload(c, { collection: 'dis', recordId: dis0 }, JPEG);
  assert.ok(fsx.readdirSync(FILES_DIR).length > 0);
  await resetDemo(new Date());
  const c2 = new Client(); assert.equal((await c2.call('POST', '/auth/login', { id: 'demo.admin', password: 'Demo2026-Admin' })).status, 200);
  assert.equal((await c2.call('GET', '/data/dis')).body.items.length, avant);
  assert.ok(!(await c2.call('GET', '/data/pieces')).body.items.some(i => i.id === 'P-VISITEUR'));
  assert.equal((await q('SELECT count(*)::int AS n FROM files')).rows[0].n, 0);
  assert.equal(fsx.existsSync(FILES_DIR) ? fsx.readdirSync(FILES_DIR).length : 0, 0);
  assert.equal((await q("SELECT count(*)::int AS n FROM users WHERE id='admin'")).rows[0].n, 1);   // le vrai compte admin n'est jamais touché
});

test('démo : jeu de données cohérent (références, formats, dates, droits)', () => {
  const d = genererDemo(new Date(2026, 9, 8)); const c = d.collections;
  const eqParCode = new Map(c.equipements.map(r => [r.id, r]));
  assert.ok(c.equipements.length >= 60);
  for (const r of c.dis) { const e = eqParCode.get(r.data.eq); assert.ok(e, r.id); assert.equal(r.unit, e.unit); assert.equal(r.system, e.system); assert.match(r.id, /^DI-[A-Z]{3}-20\d\d-\d{4}$/); }
  const disParCode = new Map(c.dis.map(r => [r.id, r]));
  for (const r of c.bts) {
    const e = eqParCode.get(r.data.eq); assert.ok(e, r.id); assert.equal(r.unit, e.unit);
    if (r.data.di) { assert.ok(disParCode.has(r.data.di), `${r.id} → ${r.data.di}`); assert.equal(disParCode.get(r.data.di).data.eq, r.data.eq); assert.match(r.id, /^OT-[A-Z]{3}-20\d\d-\d{4}$/); }
    else assert.match(r.id, /^OT-PREV-[A-Z]{3}-20\d\d-\d{4}$/);
    if (r.data.etat === 'Clôturé') assert.ok(r.data.dateCloture > r.data.dateGeneration, r.id);
  }
  const traites = c.dis.filter(r => r.data.etat === 'Traité'); assert.ok(traites.every(r => c.bts.some(b => b.data.di === r.id && b.data.etat === 'Clôturé')));
  assert.ok(c.dis.some(r => r.data.etat === 'À Transmettre') && c.dis.some(r => r.data.etat === 'Transmis'), 'DI ouvertes présentes');
  for (const p of c.planning) assert.ok(eqParCode.has(p.data.eq) && p.data.date >= d.aujourdhui.slice(0, 0));
  const pcs = new Map(c.pieces.map(r => [r.id, r]));
  for (const b of c.bts) for (const it of [...b.data.pieces, ...b.data.outillage]) { assert.ok(pcs.has(it.code), `${b.id} → ${it.code}`); assert.equal(pcs.get(it.code).unit, b.unit, `${b.id} → ${it.code} : article d'une autre unité`); }
  for (const p of c.pieces) { assert.ok(p.unit, p.id); assert.equal(p.data.unit, p.unit); }
  assert.ok(new Set(c.pieces.map(p => p.unit)).size >= 3, 'un magasin par unité');
  assert.ok(c.pieces.some(p => p.data.stock < p.data.min), 'des articles sous le seuil (alertes)');
  assert.ok(c.intervenants.some(i => i.data.habs.some(h => h.date)), 'habilitations');
  assert.ok(c.prestataires.some(p => p.data.dateFin < d.aujourdhui) && c.prestataires.some(p => p.data.cdc === 'À préparer'), 'alertes de contrats');
  // même date => mêmes données ; autre jour => dates décalées mais mêmes volumes
  assert.deepEqual(genererDemo(new Date(2026, 9, 8)).collections.dis.map(r => r.id), c.dis.map(r => r.id));
  assert.equal(genererDemo(new Date(2026, 11, 20)).collections.dis.length, c.dis.length);
});

// ───────────────────────── Configuration de production : refus des valeurs d'exemple ─────────────────────────
import { spawnSync } from 'node:child_process';
const configAvec = (env) => spawnSync(process.execPath, ['-e', "import('./src/config.js').then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(3)})"],
  { cwd: new URL('..', import.meta.url).pathname, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8', timeout: 20000 });

test('configuration : les secrets et mots de passe d\'exemple sont refusés en production', () => {
  const bon = { NODE_ENV: 'production', DATABASE_URL: 'postgres://gmao:UnVraiMotDePasse-2026@db:5432/gmao', JWT_SECRET: 'x'.repeat(48) };
  assert.equal(configAvec(bon).status, 0, 'une configuration correcte doit être acceptée');
  let r = configAvec({ ...bon, DATABASE_URL: 'postgres://gmao:changez-moi-mot-de-passe@db:5432/gmao' });
  assert.equal(r.status, 3); assert.match(r.stderr, /mot de passe d'exemple/);
  r = configAvec({ ...bon, JWT_SECRET: 'changez-moi-cle-aleatoire-de-48-caracteres-minimum-xx' });
  assert.equal(r.status, 3);
  r = configAvec({ ...bon, JWT_SECRET: 'trop-court' });
  assert.equal(r.status, 3);
  r = configAvec({ NODE_ENV: 'production', DATABASE_URL: bon.DATABASE_URL });                  // secret absent
  assert.equal(r.status, 3);
});

test('profil modifié par le super administrateur : répercuté sur les droits des comptes de ce profil', async () => {
  const expl = await newUser('p.expl.prop', { Oran: { systems: ['CFO'], volets: [1] }, Alger: { systems: ['CFO'], volets: [1] } }, undefined, 'Exploitation');
  assert.deepEqual((await expl.call('GET', '/auth/me')).body.user.droits.Oran.volets, [1]);
  // ajout du module Arborescence (0) au profil de base Exploitation : donné sur chaque unité du compte, sans le modifier à la main
  assert.equal((await admin.call('PUT', '/data/profils/Exploitation', { data: { surcharge: true, volets: [1, 0] } })).status, 200);
  let d = (await expl.call('GET', '/auth/me')).body.user.droits;
  assert.deepEqual(d.Oran.volets, [0, 1]); assert.deepEqual(d.Alger.volets, [0, 1]);
  // réglage retiré : retour aux modules d'origine
  assert.equal((await admin.call('DELETE', '/data/profils/Exploitation')).status, 200);
  d = (await expl.call('GET', '/auth/me')).body.user.droits;
  assert.deepEqual(d.Oran.volets, [1]); assert.deepEqual(d.Alger.volets, [1]);
});


test('demandes d\'expertise / d\'assistance : le chargé décrit et joint son rapport, l\'expert DG du système prend en charge et répond', async () => {
  const U = 'Constantine';
  const connecter = async (id) => { const c = new Client(); assert.equal((await c.call('POST', '/auth/login', { id, password: 'Motdepasse2026ok' })).status, 200); return c; };
  const chg = await connecter('p.charge');
  const exp = await connecter('p.expert');
  const tec = await connecter('p.tech');
  const code = (await chg.call('POST', '/data/demandes/next-code', { unit: U, variant: 'EXP' })).body.codes[0];
  assert.match(code, /^DEX-CST-\d{4}-001$/);
  assert.match((await chg.call('POST', '/data/demandes/next-code', { unit: U, variant: 'ASS' })).body.codes[0], /^DAS-CST-\d{4}-001$/);
  const d = { code, unit: U, system: 'CFO', type: 'Expertise', objet: 'Échauffement redresseur', probleme: 'Température 85 °C en charge', etat: 'Envoyée', demandeur: 'p.charge', fichiers: [] };
  assert.equal((await chg.call('PUT', '/data/demandes/' + code, { data: { ...d, probleme: '' }, unit: U, system: 'CFO' })).status, 403);   // problème obligatoire
  assert.equal((await chg.call('PUT', '/data/demandes/' + code, { data: { ...d, etat: 'Traitée' }, unit: U, system: 'CFO' })).status, 403);
  assert.equal((await tec.call('PUT', '/data/demandes/' + code, { data: d, unit: U, system: 'CFO' })).status, 403);                       // technicien : non
  assert.equal((await exp.call('PUT', '/data/demandes/' + code, { data: d, unit: U, system: 'CFO' })).status, 403);                       // l'expert ne crée pas
  let r = await chg.call('PUT', '/data/demandes/' + code, { data: d, unit: U, system: 'CFO' });
  assert.equal(r.status, 200);
  // l'expert DG du système est prévenu
  assert.ok(await attendreQue(async () => (await exp.call('GET', '/notifications')).body.items.some((x) => x.type === 'demande_envoyee' && x.recordId === code)));
  // rapport joint : PDF, Word ou Excel ; pas d'image ni d'ancien format
  const PDF = Buffer.from('%PDF-1.7\n' + ' '.repeat(40));
  const q1 = { collection: 'demandes', recordId: code, name: 'rapport.pdf' };
  const f = await upload(chg, q1, PDF, 'application/pdf');
  assert.equal(f.status, 201); assert.equal(f.body.mime, 'application/pdf');
  assert.equal((await upload(chg, q1, JPEG)).status, 415);
  assert.equal((await upload(tec, q1, PDF, 'application/pdf')).status, 403);
  // l'expert : prend en charge ; ne modifie pas la demande elle-même ; réponse obligatoire pour clore
  r = await exp.call('PUT', '/data/demandes/' + code, { data: { ...r.body.data, objet: 'autre' }, unit: U, system: 'CFO', version: 1 });
  assert.equal(r.status, 403);
  let cur = (await admin.call('GET', '/data/demandes?unit=Constantine')).body.items.find((i) => i.id === code);
  r = await exp.call('PUT', '/data/demandes/' + code, { data: { ...cur.data, etat: 'En cours' }, unit: U, system: 'CFO', version: cur.version });
  assert.equal(r.status, 200);
  assert.ok(await attendreQue(async () => (await chg.call('GET', '/notifications')).body.items.some((x) => x.type === 'demande_en_cours')));
  // prise en charge : le demandeur ne modifie plus, ne joint plus de fichier, n'annule plus
  assert.equal((await chg.call('PUT', '/data/demandes/' + code, { data: { ...r.body.data, probleme: 'modifié' }, unit: U, system: 'CFO', version: r.body.version })).status, 403);
  assert.equal((await chg.call('PUT', '/data/demandes/' + code, { data: { ...r.body.data, etat: 'Annulée' }, unit: U, system: 'CFO', version: r.body.version })).status, 403);
  assert.equal((await upload(chg, q1, PDF, 'application/pdf')).status, 403);
  assert.equal((await upload(exp, { ...q1, name: 'avis.pdf' }, PDF, 'application/pdf')).status, 201);   // pièce jointe à la réponse
  assert.equal((await exp.call('PUT', '/data/demandes/' + code, { data: { ...r.body.data, etat: 'Traitée' }, unit: U, system: 'CFO', version: r.body.version })).status, 403);
  r = await exp.call('PUT', '/data/demandes/' + code, { data: { ...r.body.data, etat: 'Traitée', reponse: 'Remplacer le ventilateur V2', reponduPar: 'p.expert' }, unit: U, system: 'CFO', version: r.body.version });
  assert.equal(r.status, 200);
  assert.ok(await attendreQue(async () => (await chg.call('GET', '/notifications')).body.items.some((x) => x.type === 'demande_traitee')));
  assert.equal((await upload(exp, q1, PDF, 'application/pdf')).status, 403);                          // demande close
  // l'expert d'un autre système ne la voit pas
  const expMR = await newUser('p.expert.mr', { [U]: { systems: ['MR'], volets: [0, 1, 2, 3, 6] } }, undefined, 'Expert DG');
  assert.ok(!(await expMR.call('GET', '/data/demandes')).body.items.some((i) => i.id === code));
});

test('paramètres des indicateurs et de l\'AMDEC : lus par tous, modifiés par le super administrateur seul', async () => {
  const valeurs = { objectifs: { anciennes: { tmp: 0.95 } }, amdec: { ndDefaut: 3 } };
  const u = await newUser('p.kpi', { Oran: { systems: ['CFO'], volets: [1, 2, 3, 6] } });
  assert.equal((await u.call('PUT', '/data/parametres_kpi/KPI', { data: { code: 'KPI', valeurs } })).status, 403);   // même avec le volet Indicateurs
  assert.equal((await admin.call('PUT', '/data/parametres_kpi/KPI', { data: { code: 'KPI', valeurs, modifiePar: 'Super admin' } })).status, 200);
  const lu = await u.call('GET', '/data/parametres_kpi');                                                            // lecture ouverte à tous les comptes
  assert.equal(lu.status, 200);
  const rec = (lu.body.items || lu.body).find((x) => (x.data || x).code === 'KPI');
  assert.ok(rec);
  assert.equal((await u.call('DELETE', '/data/parametres_kpi/KPI')).status, 403);
  assert.equal((await admin.call('DELETE', '/data/parametres_kpi/KPI')).status, 200);
});

// ───────────────────────── Contrôles réglementaires et étalonnages (v1.20) ─────────────────────────
import cryptoT from 'node:crypto';
import nodeFs from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath as fup } from 'node:url';
const CTRL = await import('../src/controles-core.js');
const { verifierEtats } = await import('../src/controles.js');
const PDF_C = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(60, 0x20)]);
const auj = () => CTRL.aujourdhui(new Date(), 'Africa/Algiers');
const decaler = (n) => CTRL.ajouterJours(auj(), n);
const upCertif = (c, parent, id, buf = PDF_C, name = 'certificat.pdf') => upload(c, { collection: 'certificats', recordId: id, parent, name }, buf, 'application/octet-stream');
const nouveauCertif = (extra = {}) => ({ id: cryptoT.randomUUID(), dateRealisation: auj(), organisme: 'APAVE', numero: 'CERT-' + Math.random().toString(36).slice(2, 8), resultat: 'conforme', ...extra });
const putCtrl = (c, code, extra = {}, collection = 'controles') => c.call('PUT', `/data/${collection}/${code}`, { data: { code, nom: 'Équipement ' + code, organisme: 'APAVE', periodicite: 'Annuelle', ...extra } });
const lireEq = async (code, collection = 'controles') => (await admin.call('GET', `/data/${collection}`)).body.items.find((i) => i.id === code);
const etatsJournal = async (code, collection = 'controles') => (await q('SELECT ancien_etat, nouvel_etat, cause, user_id FROM controle_journal WHERE collection=$1 AND equip_code=$2 ORDER BY id', [collection, code])).rows;

test('contrôles : règles pures (périodicité, état, délais, taux)', () => {
  assert.equal(CTRL.prochaineEcheance('2026-01-31', 'Mensuelle'), '2026-02-28');          // fin de mois respectée
  assert.equal(CTRL.prochaineEcheance('2026-03-10', 'Annuelle'), '2027-03-10');
  assert.equal(CTRL.prochaineEcheance('2026-03-10', 'Semestriel'), '2026-09-10');
  assert.equal(CTRL.prochaineEcheance('2026-03-10', 'Biennale'), '2028-03-10');            // ancien libellé toujours reconnu
  assert.equal(CTRL.prochaineEcheance('2026-03-10', 'Bisannuelle'), '2028-03-10');
  assert.equal(CTRL.prochaineEcheance('2026-03-10', 'Trisannuelle'), '2029-03-10');
  assert.equal(CTRL.prochaineEcheance('2026-03-10', 'Quinquennale'), '2031-03-10');
  assert.equal(CTRL.prochaineEcheance('2026-03-10', 'inconnue'), '');
  const e = (j, extra = {}) => CTRL.etatControle({ prochainControle: '2026-06-10', aujourdhui: j, tolerance: 30, ...extra })?.etat;
  assert.equal(e('2026-06-09'), 'Conforme');
  assert.equal(e('2026-06-10'), 'À contrôler');                  // à partir de la date de contrôle (minuit)
  assert.equal(e('2026-07-10'), 'À contrôler');                  // dernier jour de tolérance
  assert.equal(e('2026-07-11'), 'Contrôle expiré');              // tolérance dépassée
  assert.equal(e('2026-06-01', { dernier: { resultat: 'conforme', dateValidite: '2026-05-31' } }), 'Contrôle expiré');   // validité du certificat terminée
  assert.equal(e('2026-06-01', { dernier: { resultat: 'non_conforme', dateValidite: '' } }), 'Non conforme');
  assert.equal(CTRL.etatControle({ prochainControle: '', aujourdhui: '2026-06-01' }), null);
  const s = (p, r, j = '2026-06-20') => CTRL.suiviDelai({ echeancePrevue: p, dateRealisation: r, aujourdhui: j });
  assert.equal(s('2026-06-10', '2026-06-10').libelle, 'Réalisé dans les délais');
  assert.equal(s('2026-06-10', '2026-06-01').code, 'dans_les_delais');
  assert.deepEqual([s('2026-06-10', '2026-06-13').code, s('2026-06-10', '2026-06-13').joursRetard, s('2026-06-10', '2026-06-13').libelle], ['en_retard', 3, 'Réalisé en retard de 3 jours']);
  assert.equal(s('2026-06-10', '2026-06-11').libelle, 'Réalisé en retard de 1 jour');
  assert.equal(s('2026-06-10', null).code, 'non_realise');
  assert.equal(s('2026-06-20', null).code, 'a_venir');            // le jour même : pas encore « non réalisé »
  const lignes = CTRL.echeancesSuivies({
    certificats: [{ collection: 'controles', equipCode: 'A', echeancePrevue: '2026-01-10', dateRealisation: '2026-01-05' }, { collection: 'mesures', equipCode: 'B', echeancePrevue: '2026-02-10', dateRealisation: '2026-02-20' }],
    equipements: [{ collection: 'controles', code: 'C', prochainControle: '2026-03-01' }, { collection: 'controles', code: 'D', prochainControle: '2026-12-01' }], aujourdhui: '2026-06-01' });
  const k = CTRL.indicateurDelais(lignes);
  assert.deepEqual([k.global.dansLesDelais, k.global.enRetard, k.global.nonRealise, k.global.total, k.global.taux], [1, 1, 1, 3, 33.3]);
  assert.equal(k.mesures.taux, 0); assert.equal(k.controles.total, 2);
  assert.equal(CTRL.indicateurDelais(lignes, { du: '2026-02-01', au: '2026-02-28' }).global.total, 1);
  assert.equal(CTRL.indicateurDelais([]).global.taux, null);
  assert.equal(CTRL.normaliserControle('controles', { statut: 'Périmé' }).statut, 'Contrôle expiré');
  assert.equal(CTRL.normaliserControle('mesures', { peremption: '2027-03-10' }).prochainControle, '2027-03-10');
  assert.equal(CTRL.palierAlerte('2026-06-30', '2026-06-01'), 30); assert.equal(CTRL.palierAlerte('2026-06-30', '2026-06-15'), 15);
  assert.equal(CTRL.palierAlerte('2026-06-30', '2026-06-23'), 7); assert.equal(CTRL.palierAlerte('2026-06-30', '2026-05-01'), null);
  assert.equal(CTRL.palierAlerte('2026-06-30', '2026-06-30'), null);
});

test('contrôles : état calculé par le serveur, date de prochain contrôle obligatoire', async () => {
  assert.equal((await putCtrl(admin, 'R-SANS-DATE')).status, 400);                                         // date obligatoire
  let r = await putCtrl(admin, 'R-E1', { prochainControle: decaler(60), statut: 'Contrôle expiré' });      // l'état envoyé est ignoré
  assert.equal(r.status, 200); assert.equal(r.body.data.statut, 'Conforme');
  r = await putCtrl(admin, 'R-E2', { prochainControle: decaler(-5), statut: 'Conforme' });
  assert.equal(r.body.data.statut, 'À contrôler');
  r = await putCtrl(admin, 'R-E3', { prochainControle: decaler(-45) });
  assert.equal(r.body.data.statut, 'Contrôle expiré');
  assert.equal((await etatsJournal('R-E3'))[0].nouvel_etat, 'Contrôle expiré');
  // appareil de mesure : la date de « péremption » devient la date du prochain étalonnage
  r = await putCtrl(admin, 'M-E1', { peremption: decaler(10), etalonnage: decaler(-355) }, 'mesures');
  assert.equal(r.status, 200); assert.equal(r.body.data.prochainControle, decaler(10)); assert.equal(r.body.data.statut, 'Conforme');
  // changement de date par un utilisateur : l'état suit et le journal l'inscrit avec sa cause
  const cur = await lireEq('R-E1');
  r = await admin.call('PUT', '/data/controles/R-E1', { data: { ...cur.data, prochainControle: decaler(-1) }, version: cur.version });
  assert.equal(r.body.data.statut, 'À contrôler');
  const j = await etatsJournal('R-E1');
  assert.deepEqual(j.map((x) => [x.ancien_etat, x.nouvel_etat]), [[null, 'Conforme'], ['Conforme', 'À contrôler']]);
  assert.match(j[1].cause, /Date de contrôle atteinte/);
});

test('contrôles : certificat joint à chaque périodicité, historique conservé, état « Conforme » automatique', async () => {
  const resp = await newUser('c.resp', { Alger: { systems: ['CFO'], volets: [0, 8] } }, undefined, 'Responsable système');
  await putCtrl(admin, 'R-C1', { prochainControle: decaler(-12), periodicite: 'Annuelle' });           // échéance dépassée de 12 jours
  assert.equal((await lireEq('R-C1')).data.statut, 'À contrôler');
  const c1 = nouveauCertif({ dateValidite: decaler(300) });
  // sans fichier : refusé
  assert.equal((await resp.call('POST', '/certificats', { ...c1, collection: 'controles', code: 'R-C1' })).status, 400);
  // fichiers : contenu vérifié (jamais le type annoncé), taille limitée
  assert.equal((await upCertif(resp, 'controles', c1.id, Buffer.from('<html>pas un pdf</html>'.padEnd(40)))).status, 415);
  assert.equal((await upCertif(resp, 'controles', c1.id, Buffer.concat([PDF_C, Buffer.alloc(11 * 1024 * 1024)]))).status, 413);
  assert.equal((await upCertif(resp, 'controles', c1.id, WEBP)).status, 415);                          // ni WebP ni autre : PDF, JPG, PNG
  const f1 = await upCertif(resp, 'controles', c1.id); assert.equal(f1.status, 201); assert.equal(f1.body.mime, 'application/pdf');
  assert.equal((await upCertif(resp, 'controles', c1.id, JPEG, 'scan.jpg')).status, 201);
  assert.equal((await upCertif(resp, 'controles', c1.id, PNG, 'scan.png')).status, 201);
  // champs obligatoires
  for (const [champ, valeur] of [['numero', ''], ['organisme', ' '], ['resultat', 'peut-être'], ['dateRealisation', '10/03/2026'], ['dateRealisation', decaler(3)]])
    assert.equal((await resp.call('POST', '/certificats', { ...c1, collection: 'controles', code: 'R-C1', [champ]: valeur })).status, 400, champ);
  const r = await resp.call('POST', '/certificats', { ...c1, collection: 'controles', code: 'R-C1' });
  assert.equal(r.status, 201);
  const cert = r.body.certificat;
  assert.equal(cert.fichiers.length, 3);
  assert.equal(cert.ajoutePar.id, 'c.resp'); assert.ok(Date.now() - new Date(cert.ajouteLe).getTime() < 60_000);   // qui et quand
  assert.equal(cert.echeancePrevue, decaler(-12));
  assert.equal(cert.suivi.code, 'en_retard'); assert.equal(cert.suivi.joursRetard, 12);
  assert.equal(cert.suivi.libelle, 'Réalisé en retard de 12 jours');
  // retour automatique à « Conforme » et nouvelle échéance selon la périodicité
  assert.equal(cert.dateProchainControle, CTRL.ajouterMois(auj(), 12));
  const eq = await lireEq('R-C1');
  assert.equal(eq.data.statut, 'Conforme'); assert.equal(eq.data.prochainControle, CTRL.ajouterMois(auj(), 12)); assert.equal(eq.data.dernierControle, auj());
  assert.equal(r.body.equipement.version, eq.version);
  const j = await etatsJournal('R-C1');
  assert.deepEqual(j.at(-1) && [j.at(-1).ancien_etat, j.at(-1).nouvel_etat, j.at(-1).user_id], ['À contrôler', 'Conforme', 'c.resp']);
  assert.match(j.at(-1).cause, new RegExp('Certificat n° ' + c1.numero));
  // même identifiant : pas de doublon
  assert.equal((await resp.call('POST', '/certificats', { ...c1, collection: 'controles', code: 'R-C1' })).status, 409);
  // 2e périodicité : l'historique s'ajoute, rien n'est écrasé ; réalisée dans les délais cette fois
  await q("UPDATE records SET data = jsonb_set(data, '{prochainControle}', to_jsonb($1::text)) WHERE collection='controles' AND id='R-C1'", [decaler(5)]);
  const c2 = nouveauCertif({ resultat: 'non_conforme', commentaire: 'Réserve sur le frein' });
  await upCertif(resp, 'controles', c2.id);
  const r2 = await resp.call('POST', '/certificats', { ...c2, collection: 'controles', code: 'R-C1' });
  assert.equal(r2.status, 201); assert.equal(r2.body.certificat.suivi.code, 'dans_les_delais');
  assert.equal(r2.body.equipement.data.statut, 'Non conforme');
  const h = await resp.call('GET', '/certificats?collection=controles&code=R-C1');
  assert.equal(h.status, 200); assert.equal(h.body.certificats.length, 2);
  assert.deepEqual(h.body.certificats.map((x) => x.numero).sort(), [c1.numero, c2.numero].sort());
  assert.equal(h.body.certificats.find((x) => x.numero === c1.numero).fichiers.length, 3);              // le 1er est intact
  assert.equal(h.body.echeanceEnCours.suivi.code, 'a_venir');
  // consultation et téléchargement depuis la fiche
  const dl = await download(resp, cert.fichiers[0].id);
  assert.equal(dl.status, 200); assert.equal(dl.headers.get('content-type'), 'application/pdf'); assert.match(dl.headers.get('content-disposition'), /^attachment/);
  const img = cert.fichiers.find((f) => f.mime === 'image/jpeg');
  assert.match((await download(resp, img.id)).headers.get('content-disposition'), /^inline/);
  const fo = await fetch(`${base}/files/${img.id}?telecharger=1`, { headers: { Cookie: resp.cookie } });
  assert.match(fo.headers.get('content-disposition'), /^attachment/);
});

test('contrôles : historique non modifiable (API, fichiers, base de données)', async () => {
  const resp = await newUser('c.resp2', { Alger: { systems: ['CFO'], volets: [8] } }, undefined, 'Responsable système');
  await putCtrl(admin, 'R-I1', { prochainControle: decaler(20) });
  const c = nouveauCertif(); await upCertif(resp, 'controles', c.id);
  const ok = await resp.call('POST', '/certificats', { ...c, collection: 'controles', code: 'R-I1' });
  assert.equal(ok.status, 201);
  const fid = ok.body.certificat.fichiers[0].id;
  // aucune route de modification / suppression des certificats
  for (const m of ['PUT', 'PATCH', 'DELETE']) assert.ok([404, 405].includes((await admin.call(m, '/certificats/' + c.id, { numero: 'X' })).status), m);
  // fichiers figés une fois le certificat enregistré (même pour le super administrateur)
  assert.equal((await upCertif(admin, 'controles', c.id)).status, 403);
  assert.equal((await admin.call('DELETE', '/files/' + fid)).status, 403);
  assert.equal((await download(admin, fid)).status, 200);
  // et même par un accès direct à la base
  await assert.rejects(q("UPDATE certificats SET numero='falsifié' WHERE id=$1", [c.id]), /non modifiable/);
  await assert.rejects(q('DELETE FROM certificats WHERE id=$1', [c.id]), /non modifiable/);
  await assert.rejects(q('UPDATE controle_journal SET cause=$1', ['x']), /non modifiable/);
  await assert.rejects(q('DELETE FROM controle_journal'), /non modifiable/);
  // un fichier déposé mais pas encore enregistré peut être retiré par son auteur seul
  const brouillon = cryptoT.randomUUID();
  const f = await upCertif(resp, 'controles', brouillon); assert.equal(f.status, 201);
  assert.equal((await admin.call('DELETE', '/files/' + f.body.id)).status, 403);
  assert.equal((await download(admin, f.body.id)).status, 403);
  assert.equal((await resp.call('DELETE', '/files/' + f.body.id)).status, 200);
});

test('contrôles : le super administrateur corrige ou annule un certificat saisi par erreur (historique tracé)', async () => {
  const resp = await newUser('c.corr1', { Alger: { systems: ['CFO'], volets: [8] } }, undefined, 'Responsable système');
  await putCtrl(admin, 'R-X1', { prochainControle: decaler(20) });
  const c1 = nouveauCertif({ dateRealisation: decaler(-3) }); await upCertif(resp, 'controles', c1.id);
  assert.equal((await resp.call('POST', '/certificats', { ...c1, collection: 'controles', code: 'R-X1' })).status, 201);
  const prevu1 = CTRL.ajouterMois(decaler(-3), 12);
  // réservé au super administrateur : le responsable maintenance n'a ni la correction ni l'annulation
  assert.equal((await resp.call('POST', `/certificats/${c1.id}/corriger`, { ...c1, numero: 'Z', motif: 'erreur de saisie' })).status, 403);
  assert.equal((await resp.call('POST', `/certificats/${c1.id}/annuler`, { motif: 'erreur de saisie' })).status, 403);
  // motif obligatoire, mêmes règles de saisie, aucune modification identique
  const corps = { ...c1, collection: undefined, code: undefined, dateProchainControle: prevu1 };
  assert.equal((await admin.call('POST', `/certificats/${c1.id}/corriger`, { ...corps, numero: 'CORRIGE-1' })).status, 400);
  assert.equal((await admin.call('POST', `/certificats/${c1.id}/corriger`, { ...corps, numero: 'CORRIGE-1', motif: 'abc' })).status, 400);
  assert.equal((await admin.call('POST', `/certificats/${c1.id}/corriger`, { ...corps, organisme: '', motif: 'organisme manquant' })).status, 400);
  assert.equal((await admin.call('POST', `/certificats/${c1.id}/corriger`, { ...corps, motif: 'rien ne change' })).status, 400);
  assert.equal((await admin.call('POST', '/certificats/pas-un-uuid/corriger', { ...corps, motif: 'motif valable' })).status, 400);
  assert.equal((await admin.call('POST', `/certificats/${cryptoT.randomUUID()}/corriger`, { ...corps, motif: 'motif valable' })).status, 404);
  // correction : résultat et numéro faux -> l'état et la fiche suivent le certificat
  const ok = await admin.call('POST', `/certificats/${c1.id}/corriger`, { ...corps, numero: 'CORRIGE-1', resultat: 'non_conforme', motif: 'résultat mal saisi' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.certificat.numero, 'CORRIGE-1'); assert.equal(ok.body.certificat.resultat, 'non_conforme');
  assert.equal(ok.body.equipement.data.statut, 'Non conforme'); assert.equal(ok.body.equipement.data.dernierCertificat.numero, 'CORRIGE-1');
  const cor = ok.body.certificat.corrections;
  assert.equal(cor.length, 1); assert.equal(cor[0].type, 'correction'); assert.equal(cor[0].motif, 'résultat mal saisi');
  assert.equal(cor[0].avant.numero, c1.numero); assert.equal(cor[0].apres.numero, 'CORRIGE-1'); assert.equal(cor[0].avant.resultat, 'conforme');
  const j = await etatsJournal('R-X1');
  assert.match(j.at(-1).cause, /corrigé par .*résultat mal saisi/); assert.equal(j.at(-1).nouvel_etat, 'Non conforme');
  assert.equal((await q("SELECT count(*)::int AS n FROM audit_log WHERE action='certificat_corrige'")).rows[0].n >= 1, true);
  // le certificat n'est jamais supprimé ; la base refuse toujours toute modification hors correction du serveur
  await assert.rejects(q("UPDATE certificats SET numero='falsifié' WHERE id=$1", [c1.id]), /non modifiable/);
  await assert.rejects(q('DELETE FROM certificats WHERE id=$1', [c1.id]), /non modifiable/);
  await assert.rejects(q('UPDATE certificat_corrections SET motif=$1', ['x']), /non modifiable/);
  // 2e certificat, puis annulation du dernier : la fiche revient au certificat précédent et à l'échéance qu'il clôturait
  const c2 = nouveauCertif({ dateRealisation: decaler(-1) }); await upCertif(resp, 'controles', c2.id);
  const r2 = await resp.call('POST', '/certificats', { ...c2, collection: 'controles', code: 'R-X1' }); assert.equal(r2.status, 201);
  assert.equal(r2.body.equipement.data.statut, 'Conforme');
  const avantAnnulation = (await admin.call('GET', '/certificats/synthese')).body.indicateur.controles.total;
  const an = await admin.call('POST', `/certificats/${c2.id}/annuler`, { motif: 'doublon saisi par erreur' });
  assert.equal(an.status, 200); assert.equal(an.body.certificat.annule, true); assert.equal(an.body.certificat.corrections[0].type, 'annulation');
  assert.equal(an.body.equipement.data.dernierCertificat.numero, 'CORRIGE-1'); assert.equal(an.body.equipement.data.prochainControle, prevu1);
  assert.equal(an.body.equipement.data.statut, 'Non conforme');
  assert.equal((await admin.call('POST', `/certificats/${c2.id}/annuler`, { motif: 'encore une fois' })).status, 409);
  assert.equal((await admin.call('POST', `/certificats/${c2.id}/corriger`, { ...c2, motif: 'certificat annulé' })).status, 409);
  assert.equal((await admin.call('POST', `/certificats/${c1.id}/annuler`, {})).status, 400);           // motif obligatoire
  const h = (await admin.call('GET', '/certificats?collection=controles&code=R-X1')).body;
  assert.equal(h.certificats.length, 2); assert.equal(h.certificats.find((x) => x.id === c2.id).annule, true);   // l'annulé reste visible
  // un certificat annulé ne compte plus dans l'indicateur de délais
  assert.equal((await admin.call('GET', '/certificats/synthese')).body.indicateur.controles.total, avantAnnulation - 1);
  // annuler le seul certificat restant : plus de dernier contrôle, l'échéance prévue à l'époque redevient l'échéance en cours
  const an1 = await admin.call('POST', `/certificats/${c1.id}/annuler`, { motif: 'certificat d\'un autre appareil' });
  assert.equal(an1.status, 200); assert.equal(an1.body.equipement.data.dernierCertificat, undefined); assert.equal(an1.body.equipement.data.dernierControle, undefined);
  assert.equal(an1.body.equipement.data.prochainControle, decaler(20));
  assert.equal(an1.body.equipement.data.statut, 'Conforme');
});

test('contrôles : le super administrateur force l\'état à la main (motif, durée, levée, nouveau certificat)', async () => {
  const resp = await newUser('c.force1', { Alger: { systems: ['CFO'], volets: [8] } }, undefined, 'Responsable système');
  await putCtrl(admin, 'R-F1', { prochainControle: decaler(40) });
  assert.equal((await lireEq('R-F1')).data.statut, 'Conforme');
  const corps = { collection: 'controles', code: 'R-F1', etat: 'Contrôle expiré', motif: 'équipement hors service en attente de pièces' };
  assert.equal((await resp.call('POST', '/certificats/forcer-etat', corps)).status, 403);                      // super administrateur seul
  assert.equal((await resp.call('POST', '/certificats/lever-forcage', { collection: 'controles', code: 'R-F1' })).status, 403);
  assert.equal((await admin.call('POST', '/certificats/forcer-etat', { ...corps, motif: '' })).status, 400);
  assert.equal((await admin.call('POST', '/certificats/forcer-etat', { ...corps, etat: 'Périmé' })).status, 400);
  assert.equal((await admin.call('POST', '/certificats/forcer-etat', { ...corps, jusqua: decaler(-1) })).status, 400);
  assert.equal((await admin.call('POST', '/certificats/forcer-etat', { ...corps, etat: 'Conforme' })).status, 400);   // identique à l'état calculé
  assert.equal((await admin.call('POST', '/certificats/forcer-etat', { ...corps, code: 'INCONNU' })).status, 404);
  assert.equal((await admin.call('POST', '/certificats/lever-forcage', { collection: 'controles', code: 'R-F1' })).status, 409);   // rien à lever
  const f = await admin.call('POST', '/certificats/forcer-etat', { ...corps, jusqua: decaler(10) });
  assert.equal(f.status, 200); assert.equal(f.body.equipement.data.statut, 'Contrôle expiré');
  assert.equal(f.body.equipement.data.forcage.motif, corps.motif); assert.equal(f.body.equipement.data.forcage.jusqua, decaler(10));
  const j = await etatsJournal('R-F1');
  assert.match(j.at(-1).cause, /État forcé à « Contrôle expiré » par .*état calculé : Conforme/); assert.equal(j.at(-1).user_id, 'admin');
  const hist = (await resp.call('GET', '/certificats?collection=controles&code=R-F1')).body;
  assert.equal(hist.etat, 'Contrôle expiré'); assert.equal(hist.etatCalcule, 'Conforme'); assert.equal(hist.forcage.etat, 'Contrôle expiré');
  // l'état forcé résiste à l'enregistrement de la fiche (même par le super administrateur) et à la tâche quotidienne
  const put = await admin.call('PUT', '/data/controles/R-F1', { version: (await lireEq('R-F1')).version, data: { code: 'R-F1', nom: 'Renommé', organisme: 'APAVE', periodicite: 'Annuelle', prochainControle: decaler(40), forcage: null, statut: 'Conforme' } });
  assert.equal(put.status, 200);
  assert.equal((await lireEq('R-F1')).data.statut, 'Contrôle expiré'); assert.equal((await lireEq('R-F1')).data.forcage.etat, 'Contrôle expiré');
  await verifierEtats(); assert.equal((await lireEq('R-F1')).data.statut, 'Contrôle expiré');
  // forçage arrivé à échéance : la tâche quotidienne rend la main au calcul
  await q("UPDATE records SET data = jsonb_set(data, '{forcage,jusqua}', to_jsonb($1::text)) WHERE collection='controles' AND id='R-F1'", [decaler(-1)]);
  const bilan = await verifierEtats();
  assert.ok(bilan.changements.some((x) => x.code === 'R-F1' && x.nouveau === 'Conforme'));
  assert.equal((await lireEq('R-F1')).data.statut, 'Conforme'); assert.equal((await lireEq('R-F1')).data.forcage, undefined);
  assert.match((await etatsJournal('R-F1')).at(-1).cause, /Forçage arrivé à échéance/);
  // forçage sans date, puis levée manuelle
  assert.equal((await admin.call('POST', '/certificats/forcer-etat', { ...corps, etat: 'Non conforme' })).status, 200);
  const lev = await admin.call('POST', '/certificats/lever-forcage', { collection: 'controles', code: 'R-F1' });
  assert.equal(lev.status, 200); assert.equal(lev.body.equipement.data.statut, 'Conforme'); assert.equal(lev.body.equipement.data.forcage, undefined);
  assert.match((await etatsJournal('R-F1')).at(-1).cause, /Forçage de l'état levé par/);
  // un nouveau certificat est une information nouvelle : il lève le forçage
  assert.equal((await admin.call('POST', '/certificats/forcer-etat', corps)).status, 200);
  const c = nouveauCertif(); await upCertif(resp, 'controles', c.id);
  const ajout = await resp.call('POST', '/certificats', { ...c, collection: 'controles', code: 'R-F1' });
  assert.equal(ajout.status, 201); assert.equal(ajout.body.equipement.data.statut, 'Conforme'); assert.equal(ajout.body.equipement.data.forcage, undefined);
  assert.match((await etatsJournal('R-F1')).at(-1).cause, /forçage de l'état levé/);
  // un équipement sans date de contrôle n'a pas d'état calculé : rien à forcer
  assert.equal((await q("SELECT count(*)::int AS n FROM audit_log WHERE action IN ('etat_force','etat_force_leve')")).rows[0].n >= 3, true);
});

test('contrôles : droits (responsable maintenance et technicien habilité ajoutent, la Direction consulte)', async () => {
  // technicien « habilité » = profil Technicien auquel le super administrateur a donné le module Matériaux
  assert.equal((await admin.call('PUT', '/data/profils/Technicien', { data: { nom: 'Technicien', volets: [2, 8] } })).status, 200);
  const resp = await newUser('c.resp3', { Alger: { systems: ['CFO'], volets: [8] } }, undefined, 'Responsable système');
  const habilite = await newUser('c.tech.ok', { Alger: { systems: ['CFO'], volets: [2, 8] } }, undefined, 'Technicien');
  const sans = await newUser('c.tech.non', { Alger: { systems: ['CFO'], volets: [2] } }, undefined, 'Technicien');
  const dir = await newUser('c.dir', { Alger: { systems: ['*'], volets: [0, 8] } }, undefined, 'Directeur UO');
  const dg = await newUser('c.dg', { Alger: { systems: ['*'], volets: [0, 6, 8] } }, undefined, 'Directeur DG');
  const expert = await newUser('c.exp', { Alger: { systems: ['CFO'], volets: [0, 8] } }, undefined, 'Expert DG');
  await putCtrl(admin, 'R-D1', { prochainControle: decaler(40) });
  const tentative = async (c, expected) => {
    const x = nouveauCertif(); const up = await upCertif(c, 'controles', x.id);
    if (up.status !== 201) return up.status;
    const r = await c.call('POST', '/certificats', { ...x, collection: 'controles', code: 'R-D1' });
    return r.status;
  };
  assert.equal(await tentative(resp), 201);
  assert.equal(await tentative(habilite), 201);
  assert.equal(await tentative(sans), 403);          // module Matériaux non accordé
  assert.equal(await tentative(dir), 403);           // consultation seule
  assert.equal(await tentative(dg), 403);
  assert.equal(await tentative(expert), 403);        // l'expert valide, il ne saisit pas
  // la POST directe est aussi refusée (pas seulement le dépôt de fichier)
  const x = nouveauCertif(); await upCertif(resp, 'controles', x.id);
  assert.equal((await dir.call('POST', '/certificats', { ...x, collection: 'controles', code: 'R-D1' })).status, 403);
  assert.equal((await sans.call('POST', '/certificats', { ...x, collection: 'controles', code: 'R-D1' })).status, 403);
  // consultation : la Direction lit l'historique et télécharge les certificats ; le technicien sans module n'a rien
  for (const c of [dir, dg, resp, habilite]) assert.equal((await c.call('GET', '/certificats?collection=controles&code=R-D1')).status, 200);
  assert.equal((await sans.call('GET', '/certificats?collection=controles&code=R-D1')).status, 403);
  const hist = (await dg.call('GET', '/certificats?collection=controles&code=R-D1')).body.certificats;
  assert.equal(hist.length, 2);
  assert.equal((await download(dg, hist[0].fichiers[0].id)).status, 200);
  assert.equal((await download(sans, hist[0].fichiers[0].id)).status, 403);
  assert.equal((await dg.call('GET', '/certificats/journal?collection=controles&code=R-D1')).status, 200);
  assert.equal((await sans.call('GET', '/certificats/synthese')).status, 403);
  assert.equal((await dir.call('POST', '/certificats/verifier')).status, 403);
  // paramètres invalides
  assert.equal((await admin.call('GET', '/certificats?collection=pieces&code=X')).status, 400);
  assert.equal((await admin.call('GET', '/certificats?collection=controles')).status, 400);
  assert.equal((await admin.call('POST', '/certificats', { ...nouveauCertif(), id: 'pas-un-uuid', collection: 'controles', code: 'R-D1' })).status, 400);
  assert.equal((await admin.call('POST', '/certificats', { ...nouveauCertif(), collection: 'controles', code: 'INCONNU' })).status, 404);
  assert.equal((await upload(admin, { collection: 'certificats', recordId: 'pas-un-uuid', parent: 'controles' }, PDF_C)).status, 400);
  assert.equal((await upload(admin, { collection: 'certificats', recordId: cryptoT.randomUUID(), parent: 'dis' }, PDF_C)).status, 400);
});

test('contrôles : tâche planifiée quotidienne (À contrôler à minuit, Contrôle expiré, journal, alertes)', async () => {
  const resp = await newUser('c.resp4', { Alger: { systems: ['CFO'], volets: [8] } }, undefined, 'Responsable système');
  const sansMat = await newUser('c.resp5', { Alger: { systems: ['CFO'], volets: [0] } }, undefined, 'Responsable système');   // pas le module Matériaux : pas d'alerte
  const D = '2031-03-10';
  await putCtrl(admin, 'R-J1', { prochainControle: D });
  assert.equal((await lireEq('R-J1')).data.statut, 'Conforme');
  const seul = async (now) => (await verifierEtats({ now: new Date(now) })).changements.filter((c) => c.code === 'R-J1');
  const notifs = async (c, type) => (await c.call('GET', '/notifications')).body.items.filter((n) => n.type === type && n.recordId === 'R-J1');
  // 30 jours avant : une alerte, une seule (relancer la tâche ne la double pas)
  assert.deepEqual(await seul('2031-02-08T12:00:00Z'), []);
  await verifierEtats({ now: new Date('2031-02-08T13:00:00Z') });
  assert.equal((await notifs(resp, 'controle_echeance')).length, 1);
  assert.match((await notifs(resp, 'controle_echeance'))[0].texte, /dans 30 jour/);
  assert.equal((await notifs(sansMat, 'controle_echeance')).length, 0);
  // 15 puis 7 jours avant
  await verifierEtats({ now: new Date('2031-02-23T12:00:00Z') });
  await verifierEtats({ now: new Date('2031-03-03T12:00:00Z') });
  assert.equal((await notifs(resp, 'controle_echeance')).length, 3);
  // la veille à 23 h 30 (heure d'Alger, UTC+1) : toujours « Conforme »
  assert.deepEqual(await seul('2031-03-09T22:30:00Z'), []);
  assert.equal((await lireEq('R-J1')).data.statut, 'Conforme');
  // à minuit passé (00 h 30 le 10 mars à Alger = 23 h 30 UTC le 9) : « À contrôler », sans aucune action de l'utilisateur
  const ch = await seul('2031-03-09T23:30:00Z');
  assert.deepEqual(ch.map((c) => [c.ancien, c.nouveau]), [['Conforme', 'À contrôler']]);
  const eq = await lireEq('R-J1');
  assert.equal(eq.data.statut, 'À contrôler'); assert.equal(eq.data.version ?? eq.version, eq.version);
  assert.deepEqual(await seul('2031-03-09T23:45:00Z'), []);                    // idempotent : pas de 2e changement
  assert.ok(await attendreQue(async () => (await notifs(resp, 'controle_a_controler')).length === 1));
  assert.equal((await notifs(sansMat, 'controle_a_controler')).length, 0);
  // tolérance dépassée (30 jours par défaut) : « Contrôle expiré » + alerte
  assert.deepEqual((await seul('2031-04-09T12:00:00Z')).map((c) => c.nouveau), []);          // 30 jours après : encore dans la tolérance
  assert.deepEqual((await seul('2031-04-10T12:00:00Z')).map((c) => [c.ancien, c.nouveau]), [['À contrôler', 'Contrôle expiré']]);
  assert.ok(await attendreQue(async () => (await notifs(resp, 'controle_expire')).length === 1));
  // journal : ancien état, nouvel état, date, cause
  const j = await etatsJournal('R-J1');
  assert.deepEqual(j.map((x) => [x.ancien_etat, x.nouvel_etat]), [[null, 'Conforme'], ['Conforme', 'À contrôler'], ['À contrôler', 'Contrôle expiré']]);
  assert.match(j[1].cause, /Date de contrôle atteinte/); assert.match(j[2].cause, /tolérance/);
  assert.equal(j[1].user_id, null);                                                           // tâche planifiée
  const hj = (await admin.call('GET', '/certificats/journal?collection=controles&code=R-J1')).body.journal;
  assert.equal(hj[0].nouvelEtat, 'Contrôle expiré'); assert.equal(hj[0].par, 'Tâche planifiée (système)');
  // le poste voit le changement (synchronisation par « since »)
  const sync = await admin.call('GET', '/data/controles?since=' + encodeURIComponent(new Date(Date.now() - 60_000).toISOString()));
  assert.equal(sync.body.items.find((i) => i.id === 'R-J1').data.statut, 'Contrôle expiré');
  // nouveau contrôle enregistré avec son certificat : retour à « Conforme » et nouvelle échéance
  const c = nouveauCertif({ dateRealisation: auj() }); await upCertif(resp, 'controles', c.id);
  const r = await resp.call('POST', '/certificats', { ...c, collection: 'controles', code: 'R-J1' });
  assert.equal(r.status, 201);
  assert.equal(r.body.equipement.data.statut, 'Conforme'); assert.equal(r.body.equipement.data.prochainControle, CTRL.ajouterMois(auj(), 12));
  // validité du certificat terminée : « Contrôle expiré » même avant la date de contrôle
  await putCtrl(admin, 'R-J2', { prochainControle: '2031-09-01' });
  const c2 = nouveauCertif({ dateValidite: '2027-01-15', dateProchainControle: '2031-09-01' }); await upCertif(resp, 'controles', c2.id);
  assert.equal((await resp.call('POST', '/certificats', { ...c2, collection: 'controles', code: 'R-J2' })).status, 201);
  const ch2 = (await verifierEtats({ now: new Date('2027-01-16T12:00:00Z') })).changements.filter((x) => x.code === 'R-J2');
  assert.deepEqual(ch2.map((x) => x.nouveau), ['Contrôle expiré']); assert.match(ch2[0].cause, /Validité du certificat terminée/);
  // fichiers déposés mais jamais rattachés : purgés après 24 h
  const orphelin = cryptoT.randomUUID(); const fo = (await upCertif(resp, 'controles', orphelin)).body;
  await q("UPDATE files SET created_at = now() - interval '2 days' WHERE id=$1", [fo.id]);
  assert.equal((await verifierEtats()).fichiersPurges, 1);
  assert.equal((await download(resp, fo.id)).status, 404);
});

test('contrôles : indicateur « réalisés dans les délais » pour la Direction', async () => {
  const dg = await newUser('c.dg2', { Alger: { systems: ['*'], volets: [0, 6, 8] } }, undefined, 'Directeur DG');
  await q("DELETE FROM records WHERE collection IN ('controles','mesures')");
  const resp = await newUser('c.resp6', { Alger: { systems: ['CFO'], volets: [8] } }, undefined, 'Responsable système');
  const fait = async (code, prevu, realise, collection = 'controles') => {
    await putCtrl(admin, code, { prochainControle: prevu }, collection);
    const c = nouveauCertif({ dateRealisation: realise }); await upCertif(resp, collection, c.id);
    assert.equal((await resp.call('POST', '/certificats', { ...c, collection, code })).status, 201);
  };
  await fait('R-K1', decaler(-10), decaler(-10));                    // dans les délais
  await fait('R-K2', decaler(-10), decaler(-4));                     // 6 jours de retard
  await fait('M-K1', decaler(-3), decaler(-3), 'mesures');           // dans les délais (étalonnage)
  await putCtrl(admin, 'R-K3', { prochainControle: decaler(-2) });   // échéance dépassée, aucun certificat : non réalisé
  await putCtrl(admin, 'R-K4', { prochainControle: decaler(90) });   // à venir : ne compte pas
  const r = await dg.call('GET', '/certificats/synthese');
  assert.equal(r.status, 200);
  const k = r.body.indicateur;
  assert.deepEqual([k.global.dansLesDelais, k.global.enRetard, k.global.nonRealise, k.global.total, k.global.taux], [2, 1, 1, 4, 50]);
  assert.deepEqual([k.controles.total, k.controles.taux, k.mesures.total, k.mesures.taux], [3, 33.3, 1, 100]);
  assert.equal(k.global.retardMoyenJours, 6);
  assert.deepEqual(r.body.nonRealises.map((x) => [x.code, x.joursRetard]), [['R-K3', 2]]);
  assert.equal((await dg.call('GET', `/certificats/synthese?du=${decaler(-5)}&au=${decaler(0)}`)).body.indicateur.global.total, 2);
  assert.equal((await dg.call('GET', '/certificats/synthese?du=hier')).status, 400);
  assert.equal(r.body.parEtat['Conforme'] >= 2, true);
  // pour un équipement précis, l'échéance non réalisée est signalée dans sa fiche
  const h = (await dg.call('GET', '/certificats?collection=controles&code=R-K3')).body;
  assert.equal(h.echeanceEnCours.suivi.code, 'non_realise'); assert.match(h.echeanceEnCours.suivi.libelle, /^Non réalisé/);
});

test('contrôles : « Périmé » migré en « Contrôle expiré » sans perte', async () => {
  const sql = nodeFs.readFileSync(nodePath.join(nodePath.dirname(fup(import.meta.url)), '..', 'src', 'migrations', '012_certificats_controles.sql'), 'utf8');
  const maj = sql.slice(sql.indexOf('UPDATE records'));                       // les deux UPDATE de données de la migration
  await q("INSERT INTO records (collection, id, unit, data) VALUES ('mesures','M-PERIME','',$1), ('controles','R-PERIME','',$2)",
    [JSON.stringify({ code: 'M-PERIME', nom: 'Ancien appareil', etalonnage: '2025-01-10', peremption: '2026-01-10', organisme: 'APAVE', statut: 'Périmé' }),
      JSON.stringify({ code: 'R-PERIME', nom: 'Ancien contrôle', organisme: 'VERITAS', periodicite: 'Annuelle', statut: 'Périmé' })]);
  await q(maj);
  const m = (await q("SELECT data FROM records WHERE collection='mesures' AND id='M-PERIME'")).rows[0].data;
  const c = (await q("SELECT data FROM records WHERE collection='controles' AND id='R-PERIME'")).rows[0].data;
  assert.equal(m.statut, 'Contrôle expiré'); assert.equal(c.statut, 'Contrôle expiré');
  assert.deepEqual([m.nom, m.etalonnage, m.peremption, m.organisme], ['Ancien appareil', '2025-01-10', '2026-01-10', 'APAVE']);   // rien n'est perdu
  assert.equal(m.prochainControle, '2026-01-10');
  assert.equal(c.nom, 'Ancien contrôle');
  // des données importées avec l'ancien libellé sont corrigées par la tâche quotidienne
  await q("UPDATE records SET data = data || '{\"statut\":\"Périmé\"}' WHERE collection='mesures' AND id='M-PERIME'");
  await verifierEtats();
  assert.notEqual((await q("SELECT data->>'statut' AS s FROM records WHERE collection='mesures' AND id='M-PERIME'")).rows[0].s, 'Périmé');
  assert.equal((await q("SELECT count(*)::int AS n FROM records WHERE data::text LIKE '%Périmé%' AND collection IN ('controles','mesures')")).rows[0].n, 0);
});

// ───────────────────────── Fiches techniques des pièces et des équipements ─────────────────────────
const zip = (nom) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(nom), Buffer.alloc(60, 3)]);
const DOCX = zip('word/document.xml');
const XLSX = zip('xl/workbook.xml');
const PDF = Buffer.from('%PDF-1.7\n' + 'x'.repeat(60));
const putPiece = (code, unit = 'Alger') => admin.call('PUT', `/data/pieces/${code}`, { unit, system: null, data: { code, unit, nom: 'Roulement', categorie: 'Pièce' } });

test('fiches techniques : Word, Excel, PDF et image sur une pièce, classés par rubrique', async () => {
  assert.equal((await putPiece('P-FT1')).status, 200);
  const qp = (rubrique, name) => ({ collection: 'pieces', recordId: 'P-FT1', ...(rubrique && { rubrique }), name });
  const d = await upload(admin, qp('fiche', 'fiche.docx'), DOCX, 'text/html');
  assert.equal(d.status, 201); assert.equal(d.body.rubrique, 'fiche');
  assert.match(d.body.mime, /wordprocessingml/);
  assert.match((await upload(admin, qp('fiche', 'fiche.xlsx'), XLSX)).body.mime, /spreadsheetml/);
  assert.equal((await upload(admin, qp('', 'fiche.pdf'), PDF)).body.rubrique, 'fiche');        // rubrique omise = fiche technique
  assert.equal((await upload(admin, qp('fiche', 'plan.png'), PNG)).body.mime, 'image/png');
  assert.equal((await upload(admin, qp('obsolescence', 'rapport.pdf'), PDF)).body.rubrique, 'obsolescence');
  assert.equal((await upload(admin, qp('remplacante', 'nouvelle.pdf'), PDF)).body.rubrique, 'remplacante');
  const list = (await admin.call('GET', '/files?collection=pieces&recordId=P-FT1')).body.files;
  const parRub = (r) => list.filter((f) => f.rubrique === r).length;
  assert.deepEqual([parRub('fiche'), parRub('obsolescence'), parRub('remplacante')], [4, 1, 1]);
  assert.equal(list.length, 6);
  // un document se télécharge (jamais ouvert dans la page), une image s'affiche
  const dl = await download(admin, d.body.id);
  assert.ok(dl.buf.equals(DOCX)); assert.match(dl.headers.get('content-disposition'), /^attachment;/);
});

test('fiches techniques : rubrique invalide, formats refusés (macros, ancien Office, exécutable, SVG), équipement inconnu', async () => {
  const qp = { collection: 'pieces', recordId: 'P-FT1' };
  assert.equal((await upload(admin, { ...qp, rubrique: 'autre' }, PDF)).status, 400);
  assert.equal((await upload(admin, qp, zip('xl/workbook.xml vbaProject.bin'))).status, 415);                // macros
  assert.equal((await upload(admin, qp, Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]))).status, 415);   // .doc / .xls
  assert.equal((await upload(admin, qp, Buffer.concat([Buffer.from('MZ'), Buffer.alloc(40)]))).status, 415);
  assert.equal((await upload(admin, qp, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'))).status, 415);
  assert.equal((await upload(admin, { collection: 'equipements', recordId: 'INCONNU' }, PDF)).status, 404);
});

test('fiches techniques : équipement, limite par rubrique, droits et suppression de la fiche', async () => {
  assert.equal((await admin.call('PUT', '/data/equipements/CFO.ALG.01.01', { unit: 'Alger', system: 'CFO', data: { code: 'CFO.ALG.01.01', nom: 'Transfo', unit: 'Alger', system: 'CFO' } })).status, 200);
  const qe = (rubrique) => ({ collection: 'equipements', recordId: 'CFO.ALG.01.01', rubrique });
  for (let i = 0; i < 10; i++) assert.equal((await upload(admin, qe('fiche'), PDF)).status, 201, `envoi ${i + 1}`);
  const r11 = await upload(admin, qe('fiche'), PDF);
  assert.equal(r11.status, 409);
  assert.equal((await upload(admin, qe('obsolescence'), PDF)).status, 201);      // la limite est PAR rubrique
  // droits : stock sans l'arborescence -> ne dépose pas sur un équipement ; magasinier d'une autre unité -> pas d'accès à la pièce
  const magAlger = await newUser('ft.mag.alger', { Alger: { systems: [], volets: [4] } }, 'Motdepasse2026ok', 'Gestionnaire de stock');
  const magOran = await newUser('ft.mag.oran', { Oran: { systems: [], volets: [4] } }, 'Motdepasse2026ok', 'Gestionnaire de stock');
  assert.equal((await upload(magAlger, qe('fiche'), PDF)).status, 403);
  assert.equal((await upload(magAlger, { collection: 'pieces', recordId: 'P-FT1', rubrique: 'fiche' }, PDF)).status, 201);
  assert.equal((await upload(magOran, { collection: 'pieces', recordId: 'P-FT1', rubrique: 'fiche' }, PDF)).status, 403);
  assert.equal((await magOran.call('GET', '/files?collection=pieces&recordId=P-FT1')).status, 403);
  // suppression de la pièce : ses fichiers disparaissent (liste et disque)
  const avant = (await admin.call('GET', '/files?collection=pieces&recordId=P-FT1')).body.files;
  assert.ok(avant.length > 0);
  assert.equal((await admin.call('DELETE', '/data/pieces/P-FT1')).status, 200);
  assert.ok(avant.every((f) => !fsx.readdirSync(FILES_DIR).some((n) => n.startsWith(f.id))));
  assert.deepEqual((await admin.call('GET', '/files?collection=pieces&recordId=P-FT1')).body.files, []);
});

test('fiches techniques : nœuds de l\'arborescence (sous-équipements, niveaux profonds), limite par nœud, purge à la suppression du nœud', async () => {
  const code = 'CFO.ALG.01.02';
  const data = (enfants) => ({ code, nom: 'Transfo 2', unit: 'Alger', system: 'CFO',
    sousEquip: [{ code: code + '.01', nom: 'Moteur', fournisseurs: [], enfants }] });
  const rotor = { code: code + '.01.01', nom: 'Rotor', fournisseurs: [], enfants: [] };
  const put = (d, version) => admin.call('PUT', `/data/equipements/${code}`, { unit: 'Alger', system: 'CFO', data: d, ...(version ? { version } : {}) });
  const r0 = await put(data([rotor]));
  assert.equal(r0.status, 200);
  const qn = (noeud, rubrique = 'fiche') => ({ collection: 'equipements', recordId: code, rubrique, ...(noeud && { noeud }) });
  const a = await upload(admin, qn(code + '.01', 'fiche'), PDF);
  assert.equal(a.status, 201); assert.equal(a.body.noeud, code + '.01');
  assert.equal((await upload(admin, qn(code + '.01.01', 'obsolescence'), PDF)).status, 201);     // niveau plus profond
  assert.equal((await upload(admin, qn(null, 'fiche'), PDF)).status, 201);                          // l'équipement lui-même
  assert.equal((await upload(admin, qn(code + '.09', 'fiche'), PDF)).status, 404);                 // nœud inconnu
  assert.equal((await upload(admin, { collection: 'pieces', recordId: 'P-FT1', noeud: 'X' }, PDF)).status, 404);   // nœuds : équipements seulement
  // la limite de 10 est par rubrique ET par nœud
  for (let i = 0; i < 9; i++) assert.equal((await upload(admin, qn(code + '.01', 'fiche'), PDF)).status, 201);
  assert.equal((await upload(admin, qn(code + '.01', 'fiche'), PDF)).status, 409);
  assert.equal((await upload(admin, qn(code + '.01.01', 'fiche'), PDF)).status, 201);
  const liste = (await admin.call('GET', `/files?collection=equipements&recordId=${code}`)).body.files;
  const par = (n) => liste.filter((f) => (f.noeud || null) === n).length;
  assert.deepEqual([par(null), par(code + '.01'), par(code + '.01.01')], [1, 10, 2]);
  // le nœud « Rotor » est retiré de l'arbre : ses fichiers disparaissent (liste et disque), ceux des autres restent
  const apres = liste.filter((f) => f.noeud === code + '.01.01');
  const r1 = await put(data([]), r0.body.version);
  assert.equal(r1.status, 200);
  const liste2 = (await admin.call('GET', `/files?collection=equipements&recordId=${code}`)).body.files;
  assert.equal(liste2.filter((f) => f.noeud === code + '.01.01').length, 0);
  assert.equal(liste2.length, liste.length - apres.length);
  assert.ok(apres.every((f) => !fsx.readdirSync(FILES_DIR).some((n) => n.startsWith(f.id))));
  // un nouveau nœud reprenant le même code ne retrouve pas les anciens fichiers
  assert.equal((await put(data([rotor]), r1.body.version)).status, 200);
  assert.equal((await admin.call('GET', `/files?collection=equipements&recordId=${code}`)).body.files.filter((f) => f.noeud === code + '.01.01').length, 0);
});

test('sûreté de fonctionnement (SDF) : seul l\'ingénieur SDF de l\'unité écrit ; rapport joint ; clôture contrôlée ; autres profils en lecture', async () => {
  const U = 'Alger';
  const ing = await newUser('sdf.ing', { [U]: { systems: ['*'], volets: [9] } }, undefined, 'Ingénieur SDF');
  const ingOran = await newUser('sdf.ing.oran', { Oran: { systems: ['*'], volets: [9] } }, undefined, 'Ingénieur SDF');
  const dir = await newUser('sdf.dir', { [U]: { systems: ['*'], volets: [9] } }, undefined, 'Directeur UO');
  const sansVolet = await newUser('sdf.tech', { [U]: { systems: ['*'], volets: [2] } }, undefined, 'Technicien');
  const fiche = (code, extra = {}) => ({ code, unit: U, dateRapport: '2026-03-02', ingenieur: 'sdf.ing', ingenieurId: 'sdf.ing',
    probleme: 'Disjoncteur : déclenchements intempestifs', actionProposee: 'Remplacer les joints', responsable: 'Chef de district',
    dateAction: '2026-03-05', echeance: '2026-03-15', etat: 'En cours', fichiers: [], ...extra });
  const put = (c, code, data, unit = U, version) => c.call('PUT', `/data/sdf/${code}`, { unit, system: null, data, ...(version ? { version } : {}) });
  // numérotation par unité et par année (réservée à ceux qui ont le volet)
  const n = await ing.call('POST', '/data/sdf/next-code', { unit: U });
  assert.equal(n.status, 200); assert.match(n.body.codes[0], /^SDF-ALG-\d{4}-\d{3}$/);
  const code = n.body.codes[0];
  assert.equal((await sansVolet.call('POST', '/data/sdf/next-code', { unit: U })).status, 403);
  // création : l'ingénieur de l'unité seulement, état « En cours », ingénieur = utilisateur connecté
  assert.equal((await put(dir, code, fiche(code, { ingenieurId: 'sdf.dir' }))).status, 403);              // directeur : lecture seule
  assert.equal((await put(sansVolet, code, fiche(code))).status, 403);                                      // sans le volet 9
  assert.equal((await put(ingOran, code, fiche(code))).status, 403);                                        // ingénieur d'une autre unité
  assert.equal((await put(ing, code, fiche(code, { ingenieurId: 'autre' }))).status, 403);                 // ingénieur = utilisateur connecté
  assert.equal((await put(ing, code, fiche(code, { etat: 'Clôturée', dateCloture: '2026-03-10' }))).status, 403);   // démarre « En cours »
  assert.equal((await put(ing, code, fiche(code, { probleme: '' }))).status, 403);                           // description obligatoire
  assert.equal((await put(ing, code, fiche(code, { echeance: '2026-03-01' }))).status, 403);                 // échéance avant l'action
  assert.equal((await put(ing, code, fiche(code, { responsable: '' }))).status, 403);
  const cree = await put(ing, code, fiche(code));
  assert.equal(cree.status, 200);
  // lecture : visible de l'ingénieur et du directeur, pas des profils sans le volet
  assert.equal((await dir.call('GET', '/data/sdf')).body.items.some((r) => r.id === code), true);
  assert.equal((await sansVolet.call('GET', '/data/sdf')).body.items.some((r) => r.id === code), false);
  // rapport joint (Excel / Word / PDF) : l'ingénieur seulement, tant que l'action est en cours
  assert.equal((await upload(dir, { collection: 'sdf', recordId: code }, PDF, 'application/pdf')).status, 403);
  const f = await upload(ing, { collection: 'sdf', recordId: code }, PDF, 'application/pdf');
  assert.equal(f.status, 201);
  assert.equal((await upload(ing, { collection: 'sdf', recordId: code }, Buffer.from('MZ pas un document'), 'application/pdf')).status, 415);   // reconnu par le contenu
  assert.equal((await download(dir, f.body.id)).status, 200);
  // clôture : date de clôture obligatoire, pas avant l'action ; les champs figés ne bougent pas
  const v1 = (await ing.call('GET', '/data/sdf')).body.items.find((r) => r.id === code).version;
  const fichiers = [{ id: f.body.id, nom: 'rapport.pdf', mime: 'application/pdf', taille: 68 }];
  assert.equal((await put(ing, code, fiche(code, { fichiers, etat: 'Clôturée' }), U, v1)).status, 403);     // sans date de clôture
  assert.equal((await put(ing, code, fiche(code, { fichiers, etat: 'Clôturée', dateCloture: '2026-03-04' }), U, v1)).status, 403);   // avant l'action
  assert.equal((await put(ing, code, fiche(code, { fichiers, ingenieur: 'quelqu\'un d\'autre' }), U, v1)).status, 403);
  const clos = await put(ing, code, fiche(code, { fichiers, etat: 'Clôturée', dateCloture: '2026-03-12' }), U, v1);
  assert.equal(clos.status, 200);
  assert.equal((await upload(ing, { collection: 'sdf', recordId: code }, PDF, 'application/pdf')).status, 403);   // clôturée : fichiers figés
  // réouverture possible (la date de clôture disparaît), puis suppression : le rapport joint disparaît avec l'action
  const rouv = await put(ing, code, fiche(code, { fichiers }), U, clos.body.version);
  assert.equal(rouv.status, 200);
  assert.equal((await dir.call('DELETE', `/data/sdf/${code}`)).status, 403);
  assert.equal((await ing.call('DELETE', `/data/sdf/${code}`)).status, 200);
  assert.equal((await download(ing, f.body.id)).status, 404);
});

test('personnalisation : police système libre, polices ajoutées (fichier), suppression', async () => {
  const hdr = (c) => ({ 'Content-Type': 'application/octet-stream', 'X-Requested-With': 'gmao', Cookie: c.cookie });
  const envoyer = (c, nom, corps) => fetch(base + '/personnalisation/polices?nom=' + encodeURIComponent(nom), { method: 'POST', headers: hdr(c), body: corps });
  const WOFF2 = Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(40, 1)]);
  await admin.call('POST', '/users', { id: 'p.police', nom: 'P. Police', role: 'Chargé système', password: 'Police2026motdepasse', droits: { Alger: { systems: ['CFO'], volets: [0] } } });
  const simple = new Client();
  await q("UPDATE users SET must_change_pw = false WHERE id = 'p.police'");
  await simple.call('POST', '/auth/login', { id: 'p.police', password: 'Police2026motdepasse' });   // compte non super administrateur
  // une police système quelconque est acceptée ; un nom piégé (guillemet, point-virgule) est refusé
  assert.equal((await admin.call('PUT', '/personnalisation', { logo: null, police: 'Segoe UI' })).status, 200);
  assert.equal((await admin.call('GET', '/personnalisation')).body.police, 'Segoe UI');
  assert.equal((await admin.call('PUT', '/personnalisation', { logo: null, police: 'x"};body{display:none' })).status, 400);
  // ajout : réservé au super administrateur, format reconnu au contenu, nom unique
  assert.equal((await envoyer(simple, 'Ma Police', WOFF2)).status, 403);
  assert.equal((await envoyer(admin, 'Ma Police', Buffer.from('pas une police du tout'))).status, 400);
  assert.equal((await envoyer(admin, 'a;b', WOFF2)).status, 400);
  const ok = await envoyer(admin, 'Ma Police', WOFF2);
  assert.equal(ok.status, 201);
  const { police } = await ok.json();
  assert.equal((await envoyer(admin, 'Ma Police', WOFF2)).status, 409);
  // liste et fichier publics (écran de connexion), servis avec le bon type
  const liste = (await anon.call('GET', '/personnalisation')).body.polices;
  assert.deepEqual(liste.map((p) => p.nom), ['Ma Police']);
  const f = await fetch(base + `/personnalisation/polices/${police.id}/fichier`);
  assert.equal(f.status, 200);
  assert.equal(f.headers.get('content-type'), 'font/woff2');
  assert.deepEqual(Buffer.from(await f.arrayBuffer()), WOFF2);
  // supprimer la police active remet la police d'origine
  assert.equal((await admin.call('PUT', '/personnalisation', { logo: null, police: 'Ma Police' })).status, 200);
  assert.equal((await simple.call('DELETE', `/personnalisation/polices/${police.id}`)).status, 403);
  assert.equal((await admin.call('DELETE', `/personnalisation/polices/${police.id}`)).status, 200);
  const apres = (await anon.call('GET', '/personnalisation')).body;
  assert.equal(apres.police, null);
  assert.deepEqual(apres.polices, []);
  assert.equal((await fetch(base + `/personnalisation/polices/${police.id}/fichier`)).status, 404);
});

test('personnalisation : modèle Excel importé, lu par un compte connecté, refusé si invalide', async () => {
  const hdr = (c) => ({ 'Content-Type': 'application/octet-stream', 'X-Requested-With': 'gmao', Cookie: c.cookie });
  const envoyer = (c, corps) => fetch(base + '/personnalisation/modele?nom=modele.xlsx', { method: 'POST', headers: hdr(c), body: corps });
  const bon = Buffer.concat([Buffer.from('PK'), Buffer.from('xl/workbook.xml')]);
  const simple = new Client();   // compte créé par le test des polices
  await simple.call('POST', '/auth/login', { id: 'p.police', password: 'Police2026motdepasse' });
  assert.equal((await envoyer(admin, Buffer.from('pas un xlsx'))).status, 400);
  assert.equal((await envoyer(admin, Buffer.concat([bon, Buffer.from('xl/vbaProject.bin')]))).status, 400);
  assert.equal((await envoyer(simple, bon)).status, 403);
  assert.equal((await envoyer(admin, bon)).status, 201);
  assert.equal((await anon.call('GET', '/personnalisation')).body.modele, 'modele.xlsx');
  const lu = await fetch(base + '/personnalisation/modele', { headers: { Cookie: simple.cookie } });
  assert.equal(lu.status, 200);
  assert.deepEqual(Buffer.from(await lu.arrayBuffer()), bon);
  assert.equal((await fetch(base + '/personnalisation/modele')).status, 401);
  assert.equal((await simple.call('DELETE', '/personnalisation/modele')).status, 403);
  assert.equal((await admin.call('DELETE', '/personnalisation/modele')).status, 200);
  assert.equal((await anon.call('GET', '/personnalisation')).body.modele, null);
});

test('contrats : pièce jointe obligatoire pour un contrat actif, volet 10 requis, fichier Word / PDF seulement', async () => {
  const c = { nom: 'Contrat rames', type: 'Matériel roulant', dateDebut: '2026-01-31', dureeMois: 36, montant: 1500000, code: 'CTR-AL-1', unit: 'Alger', fichiers: [] };
  assert.equal((await admin.call('PUT', '/data/contrats/CTR-AL-1', { data: { ...c, etat: 'Actif' }, unit: 'Alger' })).status, 403);   // actif sans pièce
  assert.equal((await admin.call('PUT', '/data/contrats/CTR-AL-1', { data: { ...c, etat: 'Incomplet' }, unit: 'Alger' })).status, 200);
  const simple = new Client();   // compte créé par le test des polices (sans volet 10)
  await simple.call('POST', '/auth/login', { id: 'p.police', password: 'Police2026motdepasse' });
  assert.equal((await simple.call('PUT', '/data/contrats/CTR-AL-1', { data: { ...c, etat: 'Incomplet' }, unit: 'Alger' })).status, 403);  // volet 10 non accordé
  const r = await fetch(base + '/files?collection=contrats&recordId=CTR-AL-1&name=c.pdf', { method: 'POST', body: Buffer.from('ceci n\'est pas un pdf'),
    headers: { 'Content-Type': 'application/octet-stream', 'X-Requested-With': 'gmao', Cookie: admin.cookie } });
  assert.equal(r.status, 415);
});

test('cahiers des charges : volet 11 requis, clôture refusée avec une réserve ouverte, liste des utilisateurs réservée', async () => {
  const c = { nom: 'Rames', type: 'Matériel roulant', createurId: 'u1', createur: 'A. B.', dateRedaction: '2026-01-10', dateTransmissionAchats: '2026-01-20',
    destinataires: [{ nom: 'Externe X' }], fichiers: [], reserves: [{ numero: 1, dateRemise: '2026-02-01' }], etat: 'En cours', code: 'CDC-AL-1', unit: 'Alger' };
  const cree = await admin.call('PUT', '/data/cahiers/CDC-AL-1', { data: c, unit: 'Alger' });
  assert.equal(cree.status, 200);
  const version = cree.body.version;
  assert.equal((await admin.call('PUT', '/data/cahiers/CDC-AL-1', { data: { ...c, etat: 'Clôturé', dateSortieFinale: '2026-03-01' }, unit: 'Alger', version })).status, 403);
  const fichiers = [{ id: 'f0', version: 0 }, { id: 'f1', version: 1, nature: 'reserve' }, { id: 'f2', version: 1 }, { id: 'f3', version: 1, nature: 'final' }];
  const sansPieces = { ...c, reserves: [{ ...c.reserves[0], dateFinTraitement: '2026-02-10' }], etat: 'Clôturé', dateSortieFinale: '2026-03-01' };
  assert.equal((await admin.call('PUT', '/data/cahiers/CDC-AL-1', { version, data: sansPieces, unit: 'Alger' })).status, 403);
  assert.equal((await admin.call('PUT', '/data/cahiers/CDC-AL-1', { version, data: { ...c, fichiers, reserves: [{ ...c.reserves[0], dateFinTraitement: '2026-02-10' }], etat: 'Clôturé', dateSortieFinale: '2026-03-01' }, unit: 'Alger' })).status, 200);
  const simple = new Client();
  await simple.call('POST', '/auth/login', { id: 'p.police', password: 'Police2026motdepasse' });
  assert.equal((await simple.call('PUT', '/data/cahiers/CDC-AL-2', { data: { ...c, code: 'CDC-AL-2' }, unit: 'Alger' })).status, 403);   // volet 11 non accordé
  assert.equal((await simple.call('GET', '/annuaire')).status, 403);
  const l = await admin.call('GET', '/annuaire');
  assert.equal(l.status, 200);
  assert.ok(l.body.users.length > 0 && Object.keys(l.body.users[0]).sort().join() === 'id,nom,role');
});
