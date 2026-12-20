import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { flushAll } from './sync.js';

// Fiche technique d'une pièce ou d'un équipement + cycle de vie (obsolescence).
//  - rubrique « fiche »        : fiche technique de l'élément (Word, Excel, PDF ou image)
//  - rubrique « obsolescence » : rapport d'obsolescence (élément déclaré obsolète)
//  - rubrique « remplacante »  : nouvelle fiche technique de l'élément qui le remplace
// La déclaration d'obsolescence (date, motif, élément de remplacement) est enregistrée dans la fiche elle-même
// (champ « obsolescence ») ; les fichiers sont déposés sur le serveur, classés par rubrique.

export const FORMATS_ACCEPTES = '.pdf,.docx,.xlsx,.jpg,.jpeg,.png,.webp,image/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const jour = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR'); };
const taille = (o) => (o >= 1048576 ? (o / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(o / 1024)) + ' Ko');
export const iconeFichier = (mime = '') => mime === 'application/pdf' ? '📕' : mime.includes('wordprocessingml') ? '📘' : mime.includes('spreadsheetml') ? '📗' : mime.startsWith('image/') ? '🖼' : '📄';

const bouton = 'px-3 py-2 md:py-1.5 rounded-lg text-sm font-medium transition bg-slate-700 hover:bg-slate-600 text-slate-100 cursor-pointer inline-block';
const champ = 'w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1';

// Liste + dépôt des fichiers d'UNE rubrique
function Rubrique({ collection, recordId, noeud, rubrique, titre, aide, fichiers, recharger, lectureSeule, vide }) {
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [aSupprimer, setASupprimer] = useState(null);
  const liste = (fichiers || []).filter((f) => (f.rubrique || 'fiche') === rubrique && (f.noeud || null) === (noeud || null));

  async function ajouter(e) {
    const choisis = [...(e.target.files || [])];
    e.target.value = '';
    if (!choisis.length) return;
    setErreur(''); setEnvoi(true);
    try {
      await flushAll();                                  // la fiche doit être enregistrée sur le serveur avant d'y rattacher un fichier
      for (const f of choisis) await (noeud ? api.uploadFile(collection, recordId, f, f.name || 'fiche', rubrique, noeud) : api.uploadFile(collection, recordId, f, f.name || 'fiche', rubrique));
    } catch (err) { setErreur(err.network ? "Serveur injoignable : le fichier n'a pas été envoyé." : err.message); }
    setEnvoi(false); recharger();
  }
  async function supprimer(id) {
    try { await api.deleteFile(id); } catch (err) { setErreur(err.message); }
    setASupprimer(null); recharger();
  }

  return (
    <div className="border-t border-slate-700 pt-2" data-testid={'rubrique-' + rubrique}>
      <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
        <div>
          <div className="text-xs text-slate-300 font-medium">{titre}{fichiers ? ` (${liste.length})` : ''}</div>
          {aide && <div className="text-[11px] text-slate-500">{aide}</div>}
        </div>
        {!lectureSeule && (
          <label className={bouton + (envoi ? ' opacity-50 pointer-events-none' : '')}>
            ＋ Joindre un fichier
            <input type="file" multiple accept={FORMATS_ACCEPTES} className="hidden" onChange={ajouter} disabled={envoi} aria-label={'Joindre : ' + titre} />
          </label>)}
      </div>
      {envoi && <div className="text-xs text-slate-400 mb-1">Envoi en cours…</div>}
      {erreur && <div role="alert" className="text-xs text-rose-300 bg-rose-900/30 border border-rose-800 rounded px-2 py-1 mb-1">{erreur}</div>}
      {fichiers && liste.length === 0 && !erreur && <div className="text-xs text-slate-500">{vide || 'Aucun fichier.'}</div>}
      <ul className="space-y-1">
        {liste.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-2 bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5" data-testid="fichier-fiche">
            <a href={api.fileUrl(f.id)} {...(f.mime.startsWith('image/') ? { target: '_blank', rel: 'noopener noreferrer' } : { download: f.name })}
              className="min-w-0 flex-1 text-xs text-sky-400 hover:text-sky-300 truncate" title={`${f.name} — ${f.uploadedBy}, ${jour(f.createdAt)}`}>
              {iconeFichier(f.mime)} {f.name} <span className="text-slate-500">· {taille(f.size)} · {jour(f.createdAt)}</span>
            </a>
            {!lectureSeule && (aSupprimer === f.id
              ? <span className="flex gap-1 text-xs shrink-0">
                  <button type="button" className="px-2 py-1 rounded bg-rose-600 text-white" onClick={() => supprimer(f.id)}>Supprimer</button>
                  <button type="button" className="px-2 py-1 rounded bg-slate-600 text-white" onClick={() => setASupprimer(null)}>Annuler</button>
                </span>
              : <button type="button" className="text-rose-400 hover:text-rose-300 text-xs px-1 shrink-0" aria-label={`Supprimer ${f.name}`} onClick={() => setASupprimer(f.id)}>✕</button>)}
          </li>))}
      </ul>
    </div>
  );
}

// Fichiers hérités d'un nœud parent (ou de l'équipement) : consultation seule
function FichiersHerites({ de, fichiers }) {
  return (
    <div className="border-t border-slate-700 pt-2" data-testid="fiche-heritee">
      <div className="text-xs text-slate-300 font-medium">Fiche technique héritée ({fichiers.length})</div>
      <div className="text-[11px] text-slate-500 mb-1">Jointe à <b className="text-slate-300">{de.code}{de.nom ? ' — ' + de.nom : ''}</b> : elle s'applique aussi à cet élément (à modifier depuis la fiche de {de.code}).</div>
      <ul className="space-y-1">
        {fichiers.map((f) => (
          <li key={f.id} className="bg-slate-900/60 border border-slate-700 rounded-lg px-2 py-1.5" data-testid="fichier-herite">
            <a href={api.fileUrl(f.id)} {...(f.mime.startsWith('image/') ? { target: '_blank', rel: 'noopener noreferrer' } : { download: f.name })}
              className="block text-xs text-sky-400 hover:text-sky-300 truncate" title={`${f.name} — ${f.uploadedBy}, ${jour(f.createdAt)}`}>
              {iconeFichier(f.mime)} {f.name} <span className="text-slate-500">· {taille(f.size)} · {jour(f.createdAt)}</span>
            </a>
          </li>))}
      </ul>
    </div>
  );
}

// Déclaration d'obsolescence : date, motif, élément qui le remplace (de la liste, ou saisi à la main)
function FormObsolescence({ item, candidats, libelle, libre, onEnregistrer, onAnnuler, onCreer }) {
  const o = item.obsolescence || {};
  const [f, setF] = useState({ date: o.date || new Date().toISOString().slice(0, 10), motif: o.motif || '', remplacePar: o.remplacePar || '', remplaceParTexte: o.remplaceParTexte || '' });
  const [err, setErr] = useState('');
  // Pièces : le remplaçant s'écrit directement (pas de liste). Un remplaçant déjà relié à une fiche (créé depuis celle-ci) reste relié tant que le texte n'est pas modifié.
  const saisieLibre = libelle === 'Pièce' || !!libre;
  const [texte, setTexte] = useState(o.remplaceParTexte || o.remplacePar || '');
  const brouillon = () => {
    if (saisieLibre) {
      const t = texte.trim();
      return { obsolete: true, date: f.date, motif: f.motif.trim(), remplacePar: t && t === o.remplacePar ? o.remplacePar : '', remplaceParTexte: t && t === o.remplacePar ? '' : t };
    }
    return { obsolete: true, date: f.date, motif: f.motif.trim(), remplacePar: f.remplacePar, remplaceParTexte: f.remplacePar ? '' : f.remplaceParTexte.trim() };
  };
  const valider = () => {
    if (!f.motif.trim()) { setErr("Indiquez le motif de l'obsolescence."); return; }
    onEnregistrer(brouillon());
  };
  const creer = () => {
    if (!f.motif.trim()) { setErr("Indiquez le motif de l'obsolescence."); return; }
    onCreer(brouillon());
  };
  return (
    <div className="space-y-2" data-testid="form-obsolescence">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="block text-xs text-slate-400">Date de déclaration
          <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={champ} />
        </label>
        {saisieLibre ? (
          <label className="block text-xs text-slate-400">{libelle} de remplacement
            <input value={texte} onChange={(e) => setTexte(e.target.value)} className={champ} aria-label="Élément de remplacement" placeholder="ex : SKF 6205-2RS (référence ou désignation)" />
          </label>
        ) : (
          <label className="block text-xs text-slate-400">{libelle} de remplacement
            <select value={f.remplacePar} onChange={(e) => setF({ ...f, remplacePar: e.target.value })} className={champ} aria-label="Élément de remplacement">
              <option value="">— Aucun / hors liste —</option>
              {candidats.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.nom}</option>)}
            </select>
          </label>)}
      </div>
      {!saisieLibre && !f.remplacePar && (
        <label className="block text-xs text-slate-400">Remplaçant hors liste (référence ou désignation, facultatif)
          <input value={f.remplaceParTexte} onChange={(e) => setF({ ...f, remplaceParTexte: e.target.value })} className={champ} placeholder="ex : SKF 6205-2RS (référence fabricant)" />
        </label>)}
      <label className="block text-xs text-slate-400">Motif de l'obsolescence
        <textarea value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} rows={2} className={champ} placeholder="ex : fin de fabrication, plus de pièces détachées, norme dépassée…" />
      </label>
      {err && <div role="alert" className="text-xs text-rose-400">{err}</div>}
      <div className="flex justify-end gap-2 flex-wrap">
        {onCreer && <button type="button" className={bouton} onClick={creer} data-testid="creer-remplacant" title="Ouvre une fiche pré-remplie avec les données de celle-ci (référence, constructeur, fournisseurs à corriger)">＋ Créer {libelle === 'Pièce' ? 'la pièce' : "l'équipement"} de remplacement</button>}
        {onAnnuler && <button type="button" className={bouton} onClick={onAnnuler}>Annuler</button>}
        <button type="button" className="px-3 py-2 md:py-1.5 rounded-lg text-sm font-medium transition bg-amber-600 hover:bg-amber-500 text-white" onClick={valider}>Enregistrer l'obsolescence</button>
      </div>
    </div>
  );
}

/**
 * @param collection  'pieces' | 'equipements'
 * @param item        la fiche (avec code, nom, obsolescence)
 * @param tous        les autres éléments de la même unité (pour choisir le remplaçant et retrouver ce que l'élément remplace)
 * @param libelle     « Pièce » | « Équipement » (textes)
 * @param onObsolescence(obsolescence | null)  enregistre la déclaration dans la fiche
 * @param onOuvrir(code)  ouvre la fiche d'un autre élément (facultatif)
 * @param equipCode   NŒUD de l'arborescence (sous-équipement ou niveau plus profond) : code de l'équipement racine ; `item` est alors le nœud.
 *                    Les fichiers d'un nœud sont rattachés à l'équipement racine, avec le code du nœud.
 * @param ancetres    nœud : [{ code, nom, obsolescence, ficheHeritee }] de l'équipement racine jusqu'au parent direct ; la fiche technique du parent le plus proche
 *                    qui a coché « appliquer aux sous-nœuds » s'affiche dans les nœuds en dessous (lecture seule, « héritée »)
 * @param onPartage(bool)  coche / décoche « appliquer cette fiche technique à tous les sous-nœuds » (champ `ficheHeritee` de l'élément)
 */
export default function FichesTechniques({ collection, item, tous = [], libelle = 'Élément', onObsolescence, onOuvrir, onCreerRemplacant, lectureSeule = false, equipCode, ancetres = [], onPartage }) {
  const [fichiers, setFichiers] = useState(null);
  const [erreur, setErreur] = useState('');
  const [edition, setEdition] = useState(false);
  const code = item.code;
  const recordId = equipCode || code;           // les fichiers d'un nœud sont rattachés à l'équipement racine
  const noeud = equipCode ? code : null;
  const o = item.obsolescence?.obsolete ? item.obsolescence : null;
  const feminin = libelle === 'Pièce';

  const charger = useCallback(async () => {
    try { setFichiers(await api.listFiles(collection, recordId)); setErreur(''); }
    catch (e) { setFichiers([]); setErreur(e.network ? 'Serveur injoignable : fiches non chargées.' : e.message); }
  }, [collection, recordId]);
  useEffect(() => { charger(); }, [charger]);

  const candidats = tous.filter((x) => x.code !== code && !x.obsolescence?.obsolete);
  const remplace = tous.filter((x) => x.obsolescence?.obsolete && x.obsolescence.remplacePar === code);
  const cible = o?.remplacePar ? tous.find((x) => x.code === o.remplacePar) : null;
  const lien = (c, nom) => onOuvrir
    ? <button type="button" className="text-sky-400 hover:text-sky-300 underline" onClick={() => onOuvrir(c)}>{c}{nom ? ' — ' + nom : ''}</button>
    : <span className="text-slate-200">{c}{nom ? ' — ' + nom : ''}</span>;

  // nœud : fiche technique du parent le plus proche qui en a une (de l'équipement racine ou d'un nœud au-dessus)
  const ficheDe = (codeNoeud) => (fichiers || []).filter((f) => (f.rubrique || 'fiche') === 'fiche' && (f.noeud || null) === codeNoeud);
  const heritee = noeud ? [...ancetres].reverse().map((a, i, tab) => ({ a, liste: a.ficheHeritee ? ficheDe(i === tab.length - 1 ? null : a.code) : [] })).find((x) => x.liste.length > 0) : null;   // le dernier de la liste inversée est l'équipement racine (fichiers sans nœud)
  const parentObsolete = noeud ? [...ancetres].reverse().find((a) => a.obsolescence?.obsolete) : null;
  const propre = (fichiers || []).some((f) => (f.rubrique || 'fiche') === 'fiche' && (f.noeud || null) === (noeud || null));

  const declarer = (valeur) => { onObsolescence(valeur); setEdition(false); };
  const rubrique = (r, titre, aide, vide) => <Rubrique key={r} collection={collection} recordId={recordId} noeud={noeud} rubrique={r} titre={titre} aide={aide} vide={vide} fichiers={fichiers} recharger={charger} lectureSeule={lectureSeule} />;

  return (
    <div className="border-t border-slate-700 pt-3 space-y-3" data-testid="fiches-techniques">
      <div className="text-xs text-slate-400 font-medium">Fiche technique et cycle de vie</div>
      {erreur && <div role="alert" className="text-xs text-rose-300 bg-rose-900/30 border border-rose-800 rounded px-2 py-1">{erreur}</div>}

      {rubrique('fiche', noeud && heritee ? 'Fiche technique propre à cet élément' : 'Fiche technique', 'Word, Excel, PDF ou image (25 Mo maximum par fichier)', heritee && !propre ? 'Aucune fiche propre : celle du parent s\'applique (ci-dessous).' : 'Aucune fiche technique jointe.')}
      {onPartage && (lectureSeule
        ? item.ficheHeritee && <div className="text-[11px] text-slate-400" data-testid="partage-actif">✔ Cette fiche technique est appliquée à tous les sous-nœuds.</div>
        : <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer" data-testid="partage-fiche">
            <input type="checkbox" className="mt-0.5" checked={!!item.ficheHeritee} onChange={(e) => onPartage(e.target.checked)} aria-label="Appliquer cette fiche technique à tous les sous-nœuds" />
            <span>Appliquer cette fiche technique à tous les sous-nœuds <span className="text-slate-500">(ils l'afficheront en lecture seule, comme « héritée »)</span></span>
          </label>)}
      {heritee && <FichiersHerites de={heritee.a} fichiers={heritee.liste} />}
      {parentObsolete && <div className="text-xs bg-amber-900/20 border border-amber-700 rounded-lg px-2 py-1.5" data-testid="parent-obsolete">⚠ Le parent <b>{parentObsolete.code}{parentObsolete.nom ? ' — ' + parentObsolete.nom : ''}</b> est déclaré obsolète{parentObsolete.obsolescence.date ? ' depuis le ' + jour(parentObsolete.obsolescence.date) : ''}.</div>}

      {remplace.length > 0 && (
        <div className="text-xs bg-emerald-900/20 border border-emerald-800 rounded-lg px-2 py-1.5" data-testid="remplace">
          Remplace {remplace.length > 1 ? 'les éléments obsolètes' : "l'élément obsolète"} : {remplace.map((x, i) => <span key={x.code}>{i > 0 && ', '}{lien(x.code, x.nom)}</span>)}
        </div>)}

      <div className="border-t border-slate-700 pt-2" data-testid="obsolescence">
        {o ? (
          <div className="bg-amber-900/20 border border-amber-700 rounded-lg px-2 py-2 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-amber-300">⚠ {libelle} obsolète{o.date ? ' depuis le ' + jour(o.date) : ''}</span>
              {!lectureSeule && !edition && (
                <span className="flex gap-1">
                  <button type="button" className={bouton} onClick={() => setEdition(true)}>Modifier</button>
                  <button type="button" className={bouton} onClick={() => onObsolescence({ ...item.obsolescence, obsolete: false })}>Remettre en service</button>
                </span>)}
            </div>
            {!edition && <>
              <div><span className="text-slate-500">Motif :</span> <span className="text-slate-200">{o.motif || '—'}</span></div>
              <div><span className="text-slate-500">Remplacé{feminin ? 'e' : ''} par :</span>{' '}
                {cible ? lien(cible.code, cible.nom) : o.remplacePar ? <span className="text-slate-200">{o.remplacePar}</span> : o.remplaceParTexte ? <span className="text-slate-200">{o.remplaceParTexte}</span> : <span className="text-slate-500">non renseigné</span>}
                {!lectureSeule && onCreerRemplacant && !o.remplacePar && <button type="button" className="ml-2 text-sky-400 hover:text-sky-300 underline" data-testid="creer-remplacant-lien" onClick={() => onCreerRemplacant(item.obsolescence)}>＋ Créer {libelle === 'Pièce' ? 'la pièce' : "l'équipement"} de remplacement</button>}
              </div>
            </>}
            {edition && <FormObsolescence item={item} candidats={candidats} libelle={libelle} libre={!!noeud} onEnregistrer={declarer} onAnnuler={() => setEdition(false)} onCreer={lectureSeule ? undefined : onCreerRemplacant} />}
          </div>
        ) : edition ? (
          <FormObsolescence item={item} candidats={candidats} libelle={libelle} libre={!!noeud} onEnregistrer={declarer} onAnnuler={() => setEdition(false)} onCreer={lectureSeule ? undefined : onCreerRemplacant} />
        ) : (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs text-slate-500">{libelle} en service.</span>
            {!lectureSeule && <button type="button" className={bouton} onClick={() => setEdition(true)}>Déclarer obsolète</button>}
          </div>)}
      </div>

      {(o || (fichiers || []).some((f) => ['obsolescence', 'remplacante'].includes(f.rubrique))) && <>
        {rubrique('obsolescence', "Rapport d'obsolescence", 'Constat, causes, date de fin de support…', "Aucun rapport d'obsolescence joint.")}
        {rubrique('remplacante', `Nouvelle fiche technique (${feminin ? 'pièce' : 'équipement'} de remplacement)`, `Fiche technique ${feminin ? 'de la pièce' : "de l'équipement"} qui remplace celui-ci`, 'Aucune nouvelle fiche technique jointe.')}
      </>}
    </div>
  );
}
