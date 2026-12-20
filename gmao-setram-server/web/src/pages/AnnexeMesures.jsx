import { ETAT_EXPIRE, ETAT_NON_CONFORME } from "../lib/controles.js";
import { UNITES, CRITERES, critereDe, critereTexte, conformite, mesuresRemplies } from "../lib/mesures.js";

const Etat = ({ m }) => { const c = conformite(m); return c ? <span className={"text-xs font-medium " + (c === "Conforme" ? "text-emerald-400" : "text-rose-400")}>{c}</span> : <span className="text-xs text-slate-500">—</span>; };
const classe = "w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm text-slate-100";

/* Saisie (onChange fourni) ou lecture seule */
const libelleAppareil = (a) => a.code + " — " + a.nom;
const horsService = (a) => a.statut === ETAT_EXPIRE || a.statut === ETAT_NON_CONFORME;

export function AnnexeMesures({ mesures = [], onChange, appareils = [] }) {
  if (!onChange && !mesuresRemplies(mesures).length) return null;
  const maj = (i, k, v) => onChange(mesures.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  const zone = (m, i, k, lib, extra = {}) => <label key={k} className="text-[11px] text-slate-500">{lib}
    <input value={m[k] || ""} onChange={(e) => maj(i, k, e.target.value)} aria-label={lib + " " + (i + 1)} className={classe} {...extra} /></label>;
  const nb = { inputMode: "decimal" };
  return (<div data-testid="annexe-mesures" className="border border-slate-700 rounded-lg p-2">
    <div className="text-xs text-slate-400 mb-1 font-medium">Annexe : relevé de mesures</div>
    {onChange ? mesures.map((m, i) => { const type = critereDe(m); return (
      <div key={i} className="grid grid-cols-2 sm:grid-cols-4 gap-1 mb-2 pb-2 border-b border-slate-800">
        {zone(m, i, "point", "Point de mesure")}
        <label className="text-[11px] text-slate-500">Type de mesure
          <select value={type} onChange={(e) => maj(i, "critere", e.target.value)} aria-label={"Type de mesure " + (i + 1)} className={classe}>{CRITERES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {type === "intervalle" && <>{zone(m, i, "min", "Min", nb)}{zone(m, i, "max", "Max", nb)}</>}
        {type === "fixe" && <>{zone(m, i, "attendue", "Valeur attendue", nb)}{zone(m, i, "tolerance", "Tolérance ± (facultatif)", nb)}</>}
        {zone(m, i, "valeur", "Valeur mesurée", nb)}
        {zone(m, i, "unite", "Unité", { list: "unites-mesure" })}
        {appareils.length ? <label className="text-[11px] text-slate-500">Appareil utilisé
          <select value={m.appareil || ""} onChange={(e) => maj(i, "appareil", e.target.value)} aria-label={"Appareil utilisé " + (i + 1)} className={classe}>
            <option value="">— Choisir —</option>
            {m.appareil && !appareils.some((a) => libelleAppareil(a) === m.appareil) && <option value={m.appareil}>{m.appareil}</option>}
            {appareils.map((a) => <option key={a.code} value={libelleAppareil(a)}>{libelleAppareil(a)}{horsService(a) ? " ⚠ " + a.statut : ""}</option>)}
          </select>
          {appareils.some((a) => libelleAppareil(a) === m.appareil && horsService(a)) && <span className="text-rose-400">Appareil à {String(appareils.find((a) => libelleAppareil(a) === m.appareil).statut).toLowerCase()} : mesure non fiable.</span>}
        </label> : zone(m, i, "appareil", "Appareil utilisé")}
        <div className="flex items-end justify-between gap-2"><Etat m={m} /><button type="button" className="text-xs text-rose-400 underline" onClick={() => onChange(mesures.filter((_, j) => j !== i))}>Retirer</button></div>
      </div>); })
    : mesuresRemplies(mesures).map((m, i) => <div key={i} className="grid grid-cols-2 sm:grid-cols-5 gap-1 mb-2 pb-2 border-b border-slate-800 text-sm text-slate-200">
        <div>{m.point || "—"}</div><div>{m.valeur || "—"} {m.unite || ""}</div><div className="text-slate-400">{critereTexte(m) || "—"}</div><div>{m.appareil || "—"}</div><Etat m={m} /></div>)}
    <datalist id="unites-mesure">{UNITES.map((u) => <option key={u} value={u} />)}</datalist>
    {onChange && <button type="button" className="text-xs px-2 py-1 rounded bg-slate-700 text-slate-100" onClick={() => onChange([...mesures, { critere: "intervalle" }])}>+ Ajouter une mesure</button>}
  </div>);
}
