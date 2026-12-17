import { UNITES, conformite, mesuresRemplies } from "../lib/mesures.js";

const CHAMPS = [["point", "Point de mesure"], ["valeur", "Valeur"], ["unite", "Unité"], ["min", "Min"], ["max", "Max"], ["appareil", "Appareil utilisé"]];
const Etat = ({ m }) => { const c = conformite(m); return c ? <span className={"text-xs font-medium " + (c === "Conforme" ? "text-emerald-400" : "text-rose-400")}>{c}</span> : <span className="text-xs text-slate-500">—</span>; };

/* Saisie (onChange fourni) ou lecture seule */
export function AnnexeMesures({ mesures = [], onChange }) {
  if (!onChange && !mesuresRemplies(mesures).length) return null;
  const maj = (i, k, v) => onChange(mesures.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  return (<div data-testid="annexe-mesures" className="border border-slate-700 rounded-lg p-2">
    <div className="text-xs text-slate-400 mb-1 font-medium">Annexe : relevé de mesures</div>
    {(onChange ? mesures : mesuresRemplies(mesures)).map((m, i) => <div key={i} className="grid grid-cols-2 sm:grid-cols-4 gap-1 mb-2 pb-2 border-b border-slate-800">
      {CHAMPS.map(([k, lib]) => <label key={k} className="text-[11px] text-slate-500">{lib}
        {onChange ? <input value={m[k] || ""} list={k === "unite" ? "unites-mesure" : undefined} inputMode={k === "valeur" || k === "min" || k === "max" ? "decimal" : undefined} onChange={(e) => maj(i, k, e.target.value)} aria-label={lib + " " + (i + 1)} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm text-slate-100" />
          : <div className="text-sm text-slate-200">{m[k] || "—"}</div>}
      </label>)}
      <div className="flex items-end justify-between gap-2"><Etat m={m} />{onChange && <button type="button" className="text-xs text-rose-400 underline" onClick={() => onChange(mesures.filter((_, j) => j !== i))}>Retirer</button>}</div>
    </div>)}
    <datalist id="unites-mesure">{UNITES.map((u) => <option key={u} value={u} />)}</datalist>
    {onChange && <button type="button" className="text-xs px-2 py-1 rounded bg-slate-700 text-slate-100" onClick={() => onChange([...mesures, {}])}>+ Ajouter une mesure</button>}
  </div>);
}
