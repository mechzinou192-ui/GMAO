// Contrôles réglementaires et étalonnages : logique PURE (sans base de données ni horloge cachée),
// partagée entre le serveur, la démonstration en navigateur et l'interface.
//
// Vocabulaire :
//   équipement soumis à contrôle  = un enregistrement des collections « controles » (contrôle réglementaire)
//                                   ou « mesures » (appareil de mesure : étalonnage)
//   échéance (périodicité)        = une date de contrôle prévue ; chaque échéance réalisée donne un CERTIFICAT
//   certificat                    = enregistrement immuable (voir migration 012) : date de réalisation, organisme,
//                                   numéro, résultat, fichiers, validité, prochaine échéance
//
// Toutes les dates sont des chaînes « AAAA-MM-JJ » (jour civil, sans fuseau) : la comparaison est alphabétique.

export const COLLECTIONS_CONTROLE = { controles: 'Contrôle réglementaire', mesures: 'Étalonnage' };
export const estCollectionControle = (c) => Object.hasOwn(COLLECTIONS_CONTROLE, c);

// États d'un équipement soumis à contrôle. « Périmé » n'existe plus (remplacé par « Contrôle expiré »).
export const ETAT_CONFORME = 'Conforme';
export const ETAT_A_CONTROLER = 'À contrôler';
export const ETAT_EXPIRE = 'Contrôle expiré';
export const ETAT_NON_CONFORME = 'Non conforme';       // dernier certificat « non conforme » (tant que la date de contrôle n'est pas atteinte)
export const ETATS_CONTROLE = [ETAT_CONFORME, ETAT_A_CONTROLER, ETAT_EXPIRE, ETAT_NON_CONFORME];
// Anciens libellés rencontrés dans des données existantes ou des fichiers Excel -> libellé actuel
export const ANCIENS_ETATS = { 'Périmé': ETAT_EXPIRE, 'Perime': ETAT_EXPIRE, 'périmé': ETAT_EXPIRE, 'Réserves levées': ETAT_CONFORME };

export const RESULTATS = [['conforme', 'Conforme'], ['non_conforme', 'Non conforme']];
export const libelleResultat = (r) => (RESULTATS.find(([k]) => k === r) || [r, r])[1];

// Réglages par défaut (le serveur les surcharge par la configuration)
export const TOLERANCE_DEFAUT_JOURS = 30;             // délai de tolérance après la date de contrôle, avant « Contrôle expiré » (à fixer avec le service maintenance)
export const PALIERS_ALERTE = [30, 15, 7];            // alertes « jours avant l'échéance »
export const MAX_CERTIFICAT_MO_DEFAUT = 10;
export const MAX_FICHIERS_PAR_CERTIFICAT = 5;

// Périodicités proposées dans l'interface, en mois
export const PERIODICITES = [['Mensuelle', 1], ['Trimestrielle', 3], ['Semestrielle', 6], ['Annuelle', 12], ['Bisannuelle', 24], ['Trisannuelle', 36], ['Quinquennale', 60]];

/* ───────────── dates ───────────── */
const RE_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export function dateValide(s) {
  const m = RE_DATE.exec(String(s ?? ''));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
const enJours = (s) => { const m = RE_DATE.exec(s); return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000); };
const deJours = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
// nombre de jours de a vers b (positif si b est après a)
export const joursEntre = (a, b) => enJours(b) - enJours(a);
export const ajouterJours = (s, n) => deJours(enJours(s) + n);
// + n mois, sans dépasser la fin du mois (31 janvier + 1 mois = 28 / 29 février)
export function ajouterMois(s, n) {
  const m = RE_DATE.exec(s); if (!m) return '';
  const y = +m[1], mo = +m[2] - 1 + n, jour = +m[3];
  const premier = new Date(Date.UTC(y, mo, 1));
  const dernier = new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth(), Math.min(jour, dernier))).toISOString().slice(0, 10);
}
// Jour civil « aujourd'hui » dans le fuseau donné (le passage à « À contrôler » se fait à MINUIT HEURE LOCALE de l'entreprise)
export function aujourdhui(now = new Date(), fuseau = 'Africa/Algiers') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

// Périodicité (libellé libre ou ancien format : « Annuelle », « annuel », « Semestriel »…) -> nombre de mois, ou null
export function moisPeriodicite(p) {
  const t = String(p ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  if (!t) return null;
  if (t.startsWith('mensu')) return 1;
  if (t.startsWith('trimes')) return 3;
  if (t.startsWith('semes')) return 6;
  if (t.startsWith('annu')) return 12;
  if (t.startsWith('bienn') || t.startsWith('bisannu') || t.startsWith('bi-annu') || t.startsWith('biannu')) return 24;   // « Biennale » (ancien libellé) = Bisannuelle
  if (t.startsWith('trisannu') || t.startsWith('triennal')) return 36;
  if (t.startsWith('quinquennal')) return 60;
  const m = /^(\d{1,3})\s*mois$/.exec(t);
  return m && +m[1] > 0 ? +m[1] : null;
}
// Date de la prochaine échéance, calculée à partir de la date de réalisation et de la périodicité
export function prochaineEcheance(dateRealisation, periodicite) {
  const n = moisPeriodicite(periodicite);
  return n && dateValide(dateRealisation) ? ajouterMois(dateRealisation, n) : '';
}

/* ───────────── état d'un équipement ───────────── */
// Données d'un équipement ramenées au format commun : anciens libellés d'état migrés, appareil de mesure
// (date de « péremption » = date du prochain étalonnage) aligné sur prochainControle.
export function normaliserControle(collection, data) {
  const d = { ...(data || {}) };
  if (d.statut && ANCIENS_ETATS[d.statut]) d.statut = ANCIENS_ETATS[d.statut];
  if (collection === 'mesures') {
    if (!d.prochainControle && dateValide(d.peremption)) d.prochainControle = d.peremption;
    if (d.prochainControle) d.peremption = d.prochainControle;      // champ historique conservé (exports, import Excel)
    if (!d.periodicite) d.periodicite = 'Annuelle';
  }
  return d;
}

/*
 * État calculé d'un équipement à la date « aujourdhui ».
 *   prochainControle : date de la prochaine échéance
 *   dernier          : dernier certificat { resultat, dateValidite } ou null
 *   tolerance        : jours de tolérance après la date de contrôle
 * Règles :
 *   avant la date de contrôle                          -> Conforme (ou Non conforme si le dernier certificat l'est)
 *   à partir de la date de contrôle (minuit)           -> À contrôler
 *   tolérance dépassée OU validité du certificat finie -> Contrôle expiré
 * Sans date de prochain contrôle, l'état n'est pas calculé (null) : la donnée est à compléter.
 */
export function etatControle({ prochainControle, dernier = null, aujourdhui: jour, tolerance = TOLERANCE_DEFAUT_JOURS }) {
  if (!dateValide(prochainControle) || !dateValide(jour)) return null;
  const apres = joursEntre(prochainControle, jour);           // > 0 : la date de contrôle est dépassée de « apres » jours
  if (dernier && dateValide(dernier.dateValidite) && dernier.dateValidite < jour)
    return { etat: ETAT_EXPIRE, cause: `Validité du certificat terminée (${dernier.dateValidite})` };
  if (apres > tolerance) return { etat: ETAT_EXPIRE, cause: `Délai de tolérance de ${tolerance} jour(s) dépassé (date de contrôle : ${prochainControle})` };
  if (apres >= 0) return { etat: ETAT_A_CONTROLER, cause: `Date de contrôle atteinte (${prochainControle})` };
  if (dernier?.resultat === 'non_conforme') return { etat: ETAT_NON_CONFORME, cause: 'Dernier certificat : résultat non conforme' };
  return { etat: ETAT_CONFORME, cause: `Avant la date de contrôle (${prochainControle})` };
}

/* ───────────── corrections et forçage (super administrateur) ───────────── */
export const MOTIF_MIN = 5;
export const MOTIF_MAX = 500;
const motifValide = (m) => { const t = String(m ?? '').trim().slice(0, MOTIF_MAX); return t.length >= MOTIF_MIN ? t : null; };

// Correction d'un certificat saisi par erreur : mêmes règles que la saisie + motif obligatoire.
export function validerCorrection(b, { periodicite = '', aujourdhui: jour }) {
  const motif = motifValide(b?.motif);
  if (!motif) return { erreur: `Le motif de la correction est obligatoire (${MOTIF_MIN} caractères minimum).` };
  const v = validerCertificat(b, { periodicite, aujourdhui: jour });
  return v.erreur ? v : { valeur: v.valeur, motif };
}
export function validerAnnulation(b) {
  const motif = motifValide(b?.motif);
  return motif ? { motif } : { erreur: `Le motif de l'annulation est obligatoire (${MOTIF_MIN} caractères minimum).` };
}

// Forçage manuel de l'état : { etat, motif, jusqua? } — « jusqua » (AAAA-MM-JJ, facultatif) : date jusqu'à laquelle (incluse) l'état forcé est maintenu ;
// sans date, il est maintenu jusqu'à sa levée manuelle ou jusqu'à l'enregistrement d'un nouveau certificat.
export function validerForcage(b, { aujourdhui: jour }) {
  const etat = String(b?.etat ?? '').trim();
  if (!ETATS_CONTROLE.includes(etat)) return { erreur: `État attendu : ${ETATS_CONTROLE.join(', ')}.` };
  const motif = motifValide(b?.motif);
  if (!motif) return { erreur: `Le motif du forçage est obligatoire (${MOTIF_MIN} caractères minimum).` };
  const jusqua = String(b?.jusqua ?? '').trim();
  if (jusqua) {
    if (!dateValide(jusqua)) return { erreur: 'Date de fin du forçage invalide (format AAAA-MM-JJ).' };
    if (dateValide(jour) && jusqua < jour) return { erreur: 'La date de fin du forçage ne peut pas être dans le passé.' };
  }
  return { valeur: { etat, motif, jusqua } };
}
export const forcageActif = (forcage, jour) => !!(forcage && ETATS_CONTROLE.includes(forcage.etat) && (!forcage.jusqua || !dateValide(jour) || forcage.jusqua >= jour));

/*
 * État EFFECTIF = état calculé, sauf forçage actif du super administrateur.
 *   -> { etat, cause, force, calcule, expire } ou null (sans date de contrôle). « expire » : le forçage a pris fin, l'appelant le retire.
 */
export function etatEffectif({ prochainControle, dernier = null, aujourdhui: jour, tolerance = TOLERANCE_DEFAUT_JOURS, forcage = null }) {
  const calc = etatControle({ prochainControle, dernier, aujourdhui: jour, tolerance });
  if (!calc) return null;
  if (!forcage) return { ...calc, force: false, calcule: calc.etat, expire: false };
  if (forcageActif(forcage, jour)) {
    return { etat: forcage.etat, force: true, calcule: calc.etat, expire: false,
      cause: `État forcé par ${forcage.parNom || forcage.par || 'le super administrateur'} (${forcage.motif})${forcage.jusqua ? ` jusqu'au ${forcage.jusqua}` : ''}` };
  }
  return { ...calc, force: false, calcule: calc.etat, expire: true, cause: `Forçage arrivé à échéance (${forcage.jusqua}) — ${calc.cause}` };
}

/* ───────────── respect des délais ───────────── */
export const SUIVI = {
  dans_les_delais: 'Réalisé dans les délais',
  en_retard: 'Réalisé en retard',
  non_realise: 'Non réalisé',
  a_venir: 'À venir',
  sans_echeance: 'Réalisé (échéance non renseignée)',
};
const s = (n) => (n > 1 ? 's' : '');
// Compare la date PRÉVUE et la date de RÉALISATION d'une périodicité.
//   -> { code, libelle, joursRetard }
export function suiviDelai({ echeancePrevue, dateRealisation, aujourdhui: jour }) {
  if (dateValide(dateRealisation)) {
    if (!dateValide(echeancePrevue)) return { code: 'sans_echeance', libelle: SUIVI.sans_echeance, joursRetard: 0 };
    const retard = joursEntre(echeancePrevue, dateRealisation);
    if (retard <= 0) return { code: 'dans_les_delais', libelle: SUIVI.dans_les_delais, joursRetard: 0 };
    return { code: 'en_retard', libelle: `${SUIVI.en_retard} de ${retard} jour${s(retard)}`, joursRetard: retard };
  }
  if (dateValide(echeancePrevue) && dateValide(jour) && jour > echeancePrevue) {
    const retard = joursEntre(echeancePrevue, jour);
    return { code: 'non_realise', libelle: `${SUIVI.non_realise} (échéance dépassée de ${retard} jour${s(retard)})`, joursRetard: retard };
  }
  return { code: 'a_venir', libelle: SUIVI.a_venir, joursRetard: 0 };
}

// Échéances d'un ensemble d'équipements : une ligne par certificat enregistré + une ligne « Non réalisé » par
// équipement dont l'échéance en cours est dépassée sans certificat.
//   certificats : [{ collection, equipCode, echeancePrevue, dateRealisation }]
//   equipements : [{ collection, code, prochainControle }]
// Chaque ligne : { collection, equipCode, echeancePrevue, dateRealisation, code (statut du suivi), libelle, joursRetard }
export function echeancesSuivies({ certificats = [], equipements = [], aujourdhui: jour }) {
  const lignes = certificats.map((c) => ({
    collection: c.collection, equipCode: c.equipCode, echeancePrevue: c.echeancePrevue || '', dateRealisation: c.dateRealisation,
    ...suiviDelai({ echeancePrevue: c.echeancePrevue, dateRealisation: c.dateRealisation, aujourdhui: jour }),
  }));
  for (const e of equipements) {
    if (!dateValide(e.prochainControle)) continue;
    const r = suiviDelai({ echeancePrevue: e.prochainControle, dateRealisation: null, aujourdhui: jour });
    if (r.code === 'non_realise') lignes.push({ collection: e.collection, equipCode: e.code, echeancePrevue: e.prochainControle, dateRealisation: '', ...r });
  }
  return lignes;
}

// Indicateur pour le tableau de bord de la Direction : taux de contrôles et d'étalonnages réalisés dans les délais.
//   taux = réalisés dans les délais / (réalisés dans les délais + réalisés en retard + non réalisés)
// Les échéances à venir ne comptent pas. Période facultative : du / au portent sur la date d'échéance PRÉVUE.
export function indicateurDelais(lignes, { du = '', au = '' } = {}) {
  const dans = (l) => (!du || l.echeancePrevue >= du) && (!au || l.echeancePrevue <= au);
  const compter = (liste) => {
    const r = { dansLesDelais: 0, enRetard: 0, nonRealise: 0, total: 0, taux: null, retardMoyenJours: 0 };
    let retard = 0;
    for (const l of liste) {
      if (l.code === 'dans_les_delais' || l.code === 'sans_echeance') r.dansLesDelais++;
      else if (l.code === 'en_retard') { r.enRetard++; retard += l.joursRetard; }
      else if (l.code === 'non_realise') r.nonRealise++;
      else continue;
    }
    r.total = r.dansLesDelais + r.enRetard + r.nonRealise;
    r.taux = r.total ? Math.round((r.dansLesDelais / r.total) * 1000) / 10 : null;     // un chiffre après la virgule
    r.retardMoyenJours = r.enRetard ? Math.round(retard / r.enRetard) : 0;
    return r;
  };
  const retenues = lignes.filter((l) => l.code !== 'a_venir' && dans(l));
  return {
    global: compter(retenues),
    controles: compter(retenues.filter((l) => l.collection === 'controles')),
    mesures: compter(retenues.filter((l) => l.collection === 'mesures')),
    du, au,
  };
}

/* ───────────── saisie d'un certificat ───────────── */
// Contrôle d'une saisie de certificat -> { erreur } ou { valeur } (dates et textes nettoyés, prochaine échéance calculée si absente)
export function validerCertificat(b, { periodicite = '', aujourdhui: jour }) {
  const txt = (v, max) => String(v ?? '').trim().slice(0, max);
  const dateRealisation = txt(b?.dateRealisation, 10), organisme = txt(b?.organisme, 200), numero = txt(b?.numero, 100);
  const resultat = txt(b?.resultat, 20), dateValidite = txt(b?.dateValidite, 10);
  let dateProchainControle = txt(b?.dateProchainControle, 10);
  const commentaire = txt(b?.commentaire, 1000);
  if (!dateValide(dateRealisation)) return { erreur: 'Date de réalisation invalide (format AAAA-MM-JJ).' };
  if (dateValide(jour) && dateRealisation > jour) return { erreur: 'La date de réalisation ne peut pas être dans le futur.' };
  if (!organisme) return { erreur: "L'organisme ou le prestataire est obligatoire." };
  if (!numero) return { erreur: 'Le numéro du certificat est obligatoire.' };
  if (!RESULTATS.some(([k]) => k === resultat)) return { erreur: 'Résultat attendu : conforme ou non conforme.' };
  if (dateValidite) {
    if (!dateValide(dateValidite)) return { erreur: 'Date de validité invalide (format AAAA-MM-JJ).' };
    if (dateValidite < dateRealisation) return { erreur: 'La validité du certificat ne peut pas précéder la date de réalisation.' };
  }
  if (!dateProchainControle) dateProchainControle = prochaineEcheance(dateRealisation, periodicite);
  if (!dateProchainControle) return { erreur: 'Indiquez la date du prochain contrôle (la périodicité de l\'équipement ne permet pas de la calculer).' };
  if (!dateValide(dateProchainControle)) return { erreur: 'Date du prochain contrôle invalide (format AAAA-MM-JJ).' };
  if (dateProchainControle <= dateRealisation) return { erreur: 'Le prochain contrôle doit être postérieur à la date de réalisation.' };
  return { valeur: { dateRealisation, organisme, numero, resultat, dateValidite, dateProchainControle, commentaire } };
}

// Alerte « avant l'échéance » : palier (30, 15 ou 7 jours) à signaler aujourd'hui, ou null.
// Un seul palier par échéance et par jour : le plus proche de la date (rattrapage possible après une panne du serveur).
export function palierAlerte(prochainControle, jour, paliers = PALIERS_ALERTE) {
  if (!dateValide(prochainControle) || !dateValide(jour)) return null;
  const reste = joursEntre(jour, prochainControle);
  if (reste <= 0) return null;                                 // échéance atteinte : c'est le changement d'état qui prévient
  return [...paliers].sort((a, b) => a - b).find((p) => reste <= p) ?? null;
}

// Types de fichiers acceptés pour un certificat : reconnus par leur CONTENU (jamais par l'extension ni le type annoncé)
export function detectCertificatOctets(u8) {
  if (!u8 || u8.length < 12) return null;
  if (u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46 && u8[4] === 0x2d) return { mime: 'application/pdf', ext: 'pdf' };     // %PDF-
  if (u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => u8[i] === v)) return { mime: 'image/png', ext: 'png' };
  return null;
}
