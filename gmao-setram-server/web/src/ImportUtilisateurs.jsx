// Import des comptes utilisateurs depuis Excel (Administration → Import de données → Utilisateurs).
import { useRef, useState } from 'react';
import { api } from './api.js';
import { catalogue } from '../../server/src/profils-core.js';
import { genererModeleUtilisateurs, lireUtilisateurs, preparerUtilisateurs, genererIdentifiants, motDePasseProvisoire } from './importUtilisateurs.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_OCTETS = 10 * 1024 * 1024;
const MAX_AFFICHEES = 60;
function telecharger(buffer, nom) {
  const url = URL.createObjectURL(new Blob([buffer], { type: XLSX }));
  const a = document.createElement('a');
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
const jour = () => new Date().toISOString().slice(0, 10);

export default function ImportUtilisateurs({ units, systemsList }) {
  const ctxBase = () => ({ units, systemsList, profils: catalogue() });
  const lectureRef = useRef(null);
  const existantsRef = useRef([]);
  const [etape, setEtape] = useState('choix');          // choix | lecture | revue | confirmation | envoi | termine
  const [nomFichier, setNomFichier] = useState('');
  const [mode, setMode] = useState('skip');
  const [prep, setPrep] = useState(null);
  const [erreurFatale, setErreurFatale] = useState('');
  const [avancement, setAvancement] = useState(0);
  const [resultats, setResultats] = useState([]);
  const [toutVoir, setToutVoir] = useState(false);

  const recalculer = (m) => preparerUtilisateurs(lectureRef.current, { ...ctxBase(), existants: existantsRef.current }, { onConflict: m });

  async function modele() {
    try {
      const ExcelJS = (await import('exceljs')).default;
      telecharger(await genererModeleUtilisateurs(ExcelJS, ctxBase()).xlsx.writeBuffer(), 'Modele_import_utilisateurs.xlsx');
    } catch (e) { setErreurFatale('Le modèle n\'a pas pu être généré : ' + (e.message || e)); }
  }

  async function choisir(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    setErreurFatale(''); setPrep(null); setResultats([]); setToutVoir(false);
    if (!/\.xlsx$/i.test(f.name)) return setErreurFatale('Choisissez un fichier Excel au format .xlsx.');
    if (f.size > MAX_OCTETS) return setErreurFatale('Fichier trop volumineux (10 Mo maximum).');
    setNomFichier(f.name); setEtape('lecture');
    try {
      existantsRef.current = (await api.users()).users || [];     // comptes actuels : ce qui existe déjà est reconnu
      const ExcelJS = (await import('exceljs')).default;
      lectureRef.current = await lireUtilisateurs(ExcelJS, await f.arrayBuffer());
      setPrep(recalculer(mode)); setEtape('revue');
    } catch (err) {
      setErreurFatale(err.network ? 'Serveur injoignable : réessayez dans un instant.' : (err.message || 'Lecture impossible.')); setEtape('choix');
    }
  }
  function changerMode(m) { setMode(m); if (lectureRef.current) setPrep(recalculer(m)); }
  function recommencer() { lectureRef.current = null; setPrep(null); setResultats([]); setErreurFatale(''); setNomFichier(''); setEtape('choix'); setToutVoir(false); }

  async function envoyer() {
    setEtape('envoi'); setAvancement(0);
    const res = [];
    for (const c of prep.comptes) {
      const corps = { nom: c.nom, role: c.role, email: c.email, droits: c.droits };
      const r = { ...c };
      try {
        if (c.action === 'creer') {
          r.password = c.password || motDePasseProvisoire();
          await api.createUser({ id: c.id, ...corps, actif: true, password: r.password });
        } else await api.updateUser(c.id, corps);
        r.ok = true;
      } catch (err) { r.ok = false; r.erreur = err.network ? 'serveur injoignable' : err.message; }
      res.push(r); setAvancement(res.length);
    }
    setResultats(res); setEtape('termine');
  }

  async function telechargerIdentifiants() {
    const ExcelJS = (await import('exceljs')).default;
    telecharger(await genererIdentifiants(ExcelJS, resultats).xlsx.writeBuffer(), `Identifiants_provisoires_${jour()}.xlsx`);
  }

  const nbErr = prep ? prep.erreurs.length : 0;
  const aEcrire = prep ? prep.comptes.length : 0;
  const peutImporter = prep && nbErr === 0 && aEcrire > 0;
  const btn = 'px-3 py-1.5 rounded-lg text-sm font-medium transition ';
  const primaire = btn + 'bg-sky-600 hover:bg-sky-500 text-white';
  const secondaire = btn + 'bg-slate-700 hover:bg-slate-600 text-slate-100';
  const crees = resultats.filter((r) => r.ok && r.action === 'creer');
  const echecs = resultats.filter((r) => !r.ok);

  return (
    <div className="space-y-4" data-testid="import-utilisateurs">
      <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
        <div className="text-base font-semibold">Import — Comptes utilisateurs</div>
        <div className="text-sm text-slate-400 mt-1">
          Un fichier Excel d'une seule feuille : <b>Nom complet, Identifiant, Profil, E-mail, Unité opérationnelle, Systèmes</b>. Chaque compte reçoit les droits de son profil sur son unité
          (une personne sur plusieurs unités : répétez la ligne ou séparez les unités par « ; »). Un mot de passe provisoire est créé pour chaque nouveau compte ; l'utilisateur le change à sa première connexion.
          Le fichier est contrôlé <b>avant</b> toute création.
        </div>
        <div className="flex flex-wrap gap-2 mt-3 items-center">
          <button className={secondaire} onClick={modele}>1. Télécharger le modèle Excel</button>
          <label className={primaire + ' cursor-pointer'}>
            2. Choisir mon fichier rempli
            <input type="file" accept=".xlsx" className="hidden" onChange={choisir} aria-label="Fichier Excel des utilisateurs" />
          </label>
          {nomFichier && etape !== 'choix' && <span className="text-xs text-slate-400">{nomFichier}</span>}
        </div>
        {erreurFatale && <div role="alert" className="mt-3 text-sm text-rose-300 bg-rose-900/30 border border-rose-800 rounded-lg px-3 py-2">{erreurFatale}</div>}
      </div>

      {etape === 'lecture' && <div className="text-sm text-slate-400">Lecture et contrôle du fichier…</div>}

      {prep && ['revue', 'confirmation', 'envoi'].includes(etape) && (
        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4">
          <div className="text-sm font-semibold mb-2">3. Contrôle du fichier</div>
          <div className="flex flex-wrap gap-4 text-sm mb-3">
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="mode-utilisateurs" checked={mode === 'skip'} onChange={() => changerMode('skip')} className="mt-1" />
              <span><b>Créer uniquement les nouveaux comptes</b> <span className="text-slate-400">(recommandé) — les comptes existants ne sont pas modifiés.</span></span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input type="radio" name="mode-utilisateurs" checked={mode === 'update'} onChange={() => changerMode('update')} className="mt-1" />
              <span><b>Créer et mettre à jour</b> <span className="text-slate-400">— nom, profil, e-mail et droits des comptes existants remplacés (mot de passe inchangé).</span></span>
            </label>
          </div>
          <div className="text-sm" data-testid="resume-utilisateurs">
            {prep.resume.lignes} ligne(s) — <span className="text-emerald-300">{prep.resume.nouveaux} nouveau(x) compte(s)</span>, <span className="text-slate-400">{prep.resume.existants} déjà présent(s)</span>{prep.resume.modifies > 0 && <>, <span className="text-amber-300">{prep.resume.modifies} à mettre à jour</span></>}
          </div>

          {nbErr > 0 && (
            <div className="mt-3" data-testid="erreurs-utilisateurs">
              <div className="text-sm font-semibold text-rose-300">{nbErr} erreur{nbErr > 1 ? 's' : ''} à corriger — aucun compte ne sera créé tant qu'il en reste</div>
              <ul className="mt-1 text-sm space-y-1 max-h-72 overflow-y-auto">
                {(toutVoir ? prep.erreurs : prep.erreurs.slice(0, MAX_AFFICHEES)).map((e, i) => (
                  <li key={i} className="text-rose-200 bg-rose-900/20 border border-rose-900 rounded px-2 py-1"><b>{e.feuille || 'Fichier'}</b>{e.ligne ? <> — ligne {e.ligne}</> : null} : {e.message}</li>))}
              </ul>
              {nbErr > MAX_AFFICHEES && !toutVoir && <button className="text-xs text-sky-300 mt-1 underline" onClick={() => setToutVoir(true)}>Afficher les {nbErr - MAX_AFFICHEES} autres erreurs</button>}
              <div className="mt-2"><button className={secondaire} onClick={recommencer}>Choisir un autre fichier</button></div>
            </div>)}

          {prep.avertissements.length > 0 && (
            <ul className="mt-3 text-xs space-y-1 max-h-40 overflow-y-auto" data-testid="avertissements-utilisateurs">
              {prep.avertissements.slice(0, MAX_AFFICHEES).map((e, i) => <li key={i} className="text-amber-200">{e.ligne ? `Ligne ${e.ligne} : ` : ''}{e.message}</li>)}
            </ul>)}

          {nbErr === 0 && aEcrire > 0 && (
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-slate-400 border-b border-slate-700"><th className="py-1 pr-3">Identifiant</th><th className="pr-3">Nom</th><th className="pr-3">Profil</th><th className="pr-3">Unité(s) et systèmes</th><th>Action</th></tr></thead>
                <tbody>{prep.comptes.slice(0, 200).map((c) => (
                  <tr key={c.id} className="border-b border-slate-800">
                    <td className="py-1 pr-3">{c.id}</td><td className="pr-3">{c.nom}</td><td className="pr-3">{c.role}</td>
                    <td className="pr-3 text-xs text-slate-300">{Object.entries(c.droits).map(([u, d]) => `${u} (${d.systems.includes('*') ? 'tous sys.' : d.systems.join(', ') || 'aucun sys.'})`).join(' · ')}</td>
                    <td className={c.action === 'creer' ? 'text-emerald-300' : 'text-amber-300'}>{c.action === 'creer' ? 'Création' : 'Mise à jour'}</td>
                  </tr>))}</tbody>
              </table>
            </div>)}

          {nbErr === 0 && aEcrire === 0 && <div className="mt-3 text-sm text-slate-300 bg-slate-900/60 border border-slate-700 rounded-lg px-3 py-2">Rien à importer : tous ces comptes existent déjà.</div>}

          {peutImporter && etape === 'revue' && (
            <div className="mt-3 flex gap-3"><button className={primaire} onClick={() => setEtape('confirmation')}>4. Importer ({aEcrire} compte{aEcrire > 1 ? 's' : ''})</button><button className={secondaire} onClick={recommencer}>Annuler</button></div>)}
          {peutImporter && (etape === 'confirmation' || etape === 'envoi') && (
            <div className="mt-3 border border-sky-700 bg-sky-900/20 rounded-lg p-3" data-testid="confirmation-utilisateurs">
              <div className="text-sm">Vous allez <b>créer {prep.resume.nouveaux}</b> compte(s){prep.resume.modifies > 0 && <> et <b>modifier {prep.resume.modifies}</b> compte(s)</>}. Chaque création est enregistrée dans le journal d'audit.</div>
              <div className="mt-2 flex gap-2 items-center">
                <button className={primaire} disabled={etape === 'envoi'} onClick={envoyer}>{etape === 'envoi' ? `Import en cours… ${avancement} / ${aEcrire}` : 'Confirmer l\'import'}</button>
                <button className={secondaire} disabled={etape === 'envoi'} onClick={() => setEtape('revue')}>Retour</button>
              </div>
            </div>)}
        </div>)}

      {etape === 'termine' && (
        <div className="bg-emerald-900/20 border border-emerald-700 rounded-xl p-4" data-testid="utilisateurs-termine">
          <div className="text-sm font-semibold text-emerald-300">Import terminé</div>
          <div className="text-sm mt-1">{crees.length} compte(s) créé(s), {resultats.filter((r) => r.ok && r.action === 'modifier').length} mis à jour{echecs.length > 0 && <>, <span className="text-rose-300">{echecs.length} refusé(s) par le serveur</span></>}.</div>
          {echecs.length > 0 && <ul className="mt-1 text-xs text-rose-200 space-y-0.5">{echecs.map((r) => <li key={r.id}>Ligne {r.ligne} — {r.id} : {r.erreur}</li>)}</ul>}
          {crees.length > 0 && <>
            <div className="text-xs text-amber-200 mt-2">Mots de passe provisoires : téléchargez-les maintenant (ils ne seront plus affichés), remettez-les de façon confidentielle, puis détruisez le fichier.</div>
            <div className="mt-2"><button className={primaire} onClick={telechargerIdentifiants}>Télécharger les identifiants provisoires (Excel)</button></div>
          </>}
          <div className="mt-3"><button className={secondaire} onClick={recommencer}>Faire un autre import</button></div>
        </div>)}
    </div>
  );
}
