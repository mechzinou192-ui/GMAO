// Ordres de Travail (OT) : liste, détail, création, compte-rendu et clôture.
import {AnnexeMesures} from "./AnnexeMesures.jsx";
import {conformite,critereTexte,mesuresRemplies} from "../lib/mesures.js";
import {FAMILLES_DEFAUT} from "../lib/familles.js";
import {signatureTxt} from "../lib/signature.js";
import React,{useState} from "react";
import {piecesRestantAdemander,motifBlocageCloture} from "../lib/ds.js";
import PiecesJointes from "../PiecesJointes.jsx";
import {exporterXlsx} from "../excel.js";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {imprimerHtml} from "../imprimer.js";
import {controleReleve,dernier,fmtNb} from "../lib/compteurs.js";
import {coutBT,coutIntervenant,coutOutillageUnitaire} from "../lib/couts.js";
import {frDate,todayStr} from "../lib/dates.js";
import {interDuSysteme,interPourSys,systemeDe} from "../lib/equipes.js";
import {btImprimableHtml} from "../lib/impression.js";
import {congeAt,libConge,nonOuvre} from "../lib/jours.js";
import {avancement,tRes,tRegul} from "../lib/preventif.js";
import {DISPO_EQ,dispoEqLib} from "../lib/kpi.js";
import {Badge,Btn,Card,EquipSelect,ExportBtn,Field,HoraireConsignation,Info,Inp,KPI,LienFMP,MateriauxSection,MultiInter,ProgressBar,typeLabel,ETATS_MANUELS,StatutManuel} from "../ui/base.jsx";
import {I} from "../ui/icones.jsx";
import {DureeMin} from "../ui/DureeMin.jsx";
import {fmtDureeCourt,fmtDuree} from "../lib/duree.js";

/* Export Excel des OT : toutes les rubriques ; une case sans objet ou non renseignée affiche « / » sur fond gris */
// DI liées à un OT : la DI d'origine (correctif) et les DI créées depuis ses tâches Non OK (préventif)
export const disLiees=(b)=>[...new Set([b.di,...(b.taches||[]).map(t=>t.di)].filter(Boolean))];
// code de DI cliquable (sans ouvrir l'OT de la ligne)
function LienDI({code,onOpenDI}){
 if(!onOpenDI) return <span>{code}</span>;
 return <button type="button" className="text-sky-400 underline whitespace-nowrap" onClick={(e)=>{e.stopPropagation();onOpenDI(code);}}>{code}</button>;
}
const LiensDI=({bt,onOpenDI})=>{const l=disLiees(bt); return l.length?<span className="inline-flex flex-wrap gap-x-2">{l.map(c=><LienDI key={c} code={c} onOpenDI={onOpenDI}/>)}</span>:"—";};
export function classeurOT(liste,pieces,titre){
 const txt=(v)=>(v&&v!=="-")?v:"";
 const signe=(x)=>x?.par?signatureTxt(x):"";
 const duree=(h)=>Number(h)>0?fmtDureeCourt(h):"";
 const materiel=(lot)=>(lot||[]).map(x=>{const nom=pieces.find(p=>p.code===x.code)?.nom; return x.code+(nom?" — "+nom:"")+" × "+x.qte;}).join("\n");
 const colonnes=[{h:"Code OT"},{h:"DI liée"},{h:"Plan préventif"},{h:"Date prévue",t:"date"},{h:"Code équipement"},{h:"Équipement"},{h:"Type"},{h:"État"},{h:"Disponibilité équipement"},{h:"Fin d'intervention",t:"datetime"},{h:"Assigné à"},{h:"Intervenants",max:40},{h:"Durée de travail"},{h:"Consignation"},{h:"N° attestation de consignation"},{h:"N° permis de travail"},{h:"Référence DA"},{h:"Travail exceptionnel"},{h:"Consigne",max:50},{h:"Panne",max:50},{h:"Cause",max:50},{h:"Famille de cause"},{h:"Solution",max:50},{h:"Détection (/4)",t:"num"},{h:"Gravité (/4)",t:"num"},{h:"Date d'intervention",t:"date"},{h:"Heure d'intervention"},{h:"Durée d'intervention"},{h:"Temps logistique"},{h:"Avancement",t:"pct"},{h:"Tâches",max:60},{h:"Pièces",max:50},{h:"Outillage",max:50},{h:"Consommables",max:50},{h:"Coût total (DA)",t:"num"},{h:"Généré le",t:"datetime"},{h:"Clôturé le",t:"datetime"},{h:"Rédigé par",max:44},{h:"Validé par",max:44}];
 const lignes=liste.map(b=>{
  const prev=b.type==="Préventive"||!!b.plan;
  const cr=(v)=>prev?"":v;   // compte-rendu et disponibilité : OT correctif seulement
  return [b.code,disLiees(b).join(", "),b.plan||"",b.echeance||"",b.eq,b.nom,b.type,b.etat,cr(dispoEqLib(b.dispoEq)),cr(b.dispoEq==="indispo_avant"?(b.finIntervention||""):""),
   b.assigne||"",(b.intervenants||[]).map(x=>x.nom).join("\n"),b.horaire||"Jour",b.consignation||"Non",b.numAttestation||"",b.numPermis||"",b.refDA||"",b.exc?(b.motifExc||"Oui"):"Non",txt(b.consigne),
   cr(txt(b.panne)),cr(txt(b.cause)),cr(b.familleCause||""),cr(txt(b.effet)),cr(b.detection||""),cr(b.gravite||""),
   b.dateIntervention||"",b.heureIntervention||"",duree(b.dureeIntervention),duree(b.tempsLogistique),avancement(b)===null?"":avancement(b),
   (b.taches||[]).map((t,i)=>(i+1)+". "+t.lib+" : "+(tRes(t)==="NOK"?"Non OK":tRes(t)||"non contrôlée")+(t.com?" ("+t.com+")":"")).join("\n"),
   materiel(b.pieces),materiel(b.outillage),materiel(b.consommables),
   coutBT(b,pieces).total,b.dateGeneration||"",b.dateCloture||"",signe(b.saisieTerminee),signe(b.validationCR)];
 });
 const releves=liste.flatMap(b=>mesuresRemplies(b.mesures).map(m=>[b.code,b.eq,b.nom,b.dateIntervention||"",m.point||"",m.valeur||"",m.unite||"",critereTexte(m)||"Relevé seul",conformite(m),m.appareil||""]));
 const annexe=releves.length?[{nom:"Mesures",titre:"Annexe — relevé de mesures",vide:"/",colonnes:[{h:"Code OT"},{h:"Code équipement"},{h:"Équipement"},{h:"Date d'intervention",t:"date"},{h:"Point de mesure",max:40},{h:"Valeur"},{h:"Unité"},{h:"Critère"},{h:"Conformité"},{h:"Appareil utilisé"}],lignes:releves}]:[];
 return {fichier:"Ordres_de_Travail_OT",feuilles:[{nom:"OT",titre,vide:"/",colonnes,lignes},...annexe]};
}

/* ===== Page 2 : Ordres de Travail (générés par la Maintenance, remplis puis clôturés par un autre intervenant) ===== */
export function BTPage({bts,pieces,titre="Ordres de Travail (OT)",sousTitre,onNouveauBT,onOpenBT,onOpenDI}){
 const [filtre,setFiltre]=useState("Tous");
 const [cherche,setCherche]=useState("");
 const q=cherche.trim().toLowerCase();
 // la recherche s'applique aussi à l'export : un seul OT affiché = un seul OT exporté
 const liste=bts.filter(b=>(filtre==="Tous"||b.etat===filtre)&&(!q||[b.code,...disLiees(b),b.eq,b.nom,b.assigne].some(v=>String(v||"").toLowerCase().includes(q))));
 // colonne « Date prévue » (échéance du plan) : affichée dès que la liste contient des OT préventifs
 const avecDate=bts.some(b=>b.plan&&b.echeance);
 const fc=useFiltres(liste,[{h:"Code OT",v:b=>b.code},{h:"DI liée",v:b=>disLiees(b)},{h:"Équipement",v:b=>b.eq},{h:"Type",v:b=>b.type},
  {h:"Assigné à",v:b=>b.assigne||(b.intervenants||[])[0]?.nom},{h:"Consigne / Panne",v:b=>b.consigne&&b.consigne!=="-"?b.consigne:(b.panne!=="-"?b.panne:"")},
  {h:"Avancement",v:b=>avancement(b)===null?"":avancement(b)+" %"},{h:"Coût total",v:b=>coutBT(b,pieces).total.toLocaleString()+" DA"},{h:"État",v:b=>b.etat},...(avecDate?[{h:"Date prévue",v:b=>frDate(b.echeance)}]:[])]);
 const exportBT=()=>exporterXlsx(classeurOT(fc.lignes,pieces,titre+(filtre!=="Tous"?" — "+filtre:"")));
 return (<div className="space-y-5">
  <KPI items={[
   ["OT en cours",bts.filter(b=>b.etat==="En cours").length,"text-amber-400"],
   ["En attente pièce",bts.filter(b=>b.etat==="En attente pièce").length,"text-rose-400"],
   ["À clôturer",bts.filter(b=>b.etat==="À clôturer").length,"text-sky-400"],
   ["OT clôturés",bts.filter(b=>b.etat==="Clôturé").length,"text-emerald-400"],
   ["Coût total clôturés (DA)",bts.filter(b=>b.etat==="Clôturé").reduce((s,b)=>s+coutBT(b,pieces).total,0).toLocaleString(),"text-sky-400"],
  ]}/>
  <Card>
   <div className="flex justify-between items-center mb-1 flex-wrap gap-2">
    <div><h2 className="font-semibold text-slate-100">{titre}</h2><div className="text-xs text-slate-500">{sousTitre||"Cliquez sur une ligne pour saisir le compte-rendu puis clôturer"}</div></div>
    <div className="flex gap-2"><ExportBtn onClick={exportBT}/>{onNouveauBT&&<Btn onClick={onNouveauBT}><span className="flex items-center gap-1">{I.plus} Nouvel OT</span></Btn>}</div>
   </div>
   <div className="flex flex-wrap gap-1 mt-2">{["Tous","En cours","En attente pièce","À clôturer","Clôturé"].map(f=><Btn key={f} cls={"text-xs "+(filtre===f?"bg-sky-600 text-white":"bg-slate-700 hover:bg-slate-600 text-slate-200")} onClick={()=>setFiltre(f)}>{f}</Btn>)}</div>
   <input type="search" value={cherche} onChange={e=>setCherche(e.target.value)} placeholder="Rechercher un OT : code, DI, équipement, intervenant…" aria-label="Rechercher un OT" data-testid="ot-recherche" className="w-full sm:w-96 mt-2 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100"/>
   <EffacerFiltres f={fc}/>
   <div className="md:hidden mt-3 space-y-2" data-testid="bt-cartes">
    {fc.lignes.map(b=><div key={b.code} onClick={()=>onOpenBT(b)} className="rounded-lg border border-slate-700 bg-slate-900/40 p-3 cursor-pointer active:bg-slate-700/40">
     <div className="flex items-start justify-between gap-2"><span className="text-sky-400 font-medium">{b.code}</span><Badge t={b.etat}/></div>
     <div className="text-sm mt-1">{b.eq}</div><div className="text-xs text-slate-400">{b.nom}</div>
     <div className="flex flex-wrap gap-1 mt-1">{b.horaire==="Nuit" && <span className="px-1.5 rounded bg-indigo-700 text-indigo-50 text-[10px]">🌙 Nuit</span>}{b.consignation==="Oui" && <span className="px-1.5 rounded bg-rose-600 text-rose-50 text-[10px]">Consignation</span>}</div>
     <div className="text-xs text-slate-400 mt-1">{b.type} · {b.assigne||((b.intervenants||[])[0]?.nom)||"non assigné"}{disLiees(b).length>0&&<> · <LiensDI bt={b} onOpenDI={onOpenDI}/></>}</div>
     <div className="text-sm text-slate-300 mt-1 break-words">{b.consigne&&b.consigne!=="-"?b.consigne:(b.panne&&b.panne!=="-"?b.panne:"—")}</div>
     {avancement(b)!==null && <div className="mt-2"><ProgressBar pct={avancement(b)}/></div>}
     {b.echeance && <div className="text-xs text-slate-300 mt-1">Date prévue : {frDate(b.echeance)}</div>}
     <div className="text-xs text-slate-400 mt-1">{coutBT(b,pieces).total.toLocaleString()} DA</div>
    </div>)}
    {fc.lignes.length===0 && <div className="text-center text-slate-500 py-4 text-xs">Aucun OT.</div>}
   </div>
   <div className="hidden md:block overflow-x-auto mt-2"><table className="w-full text-sm">
    <thead><Entetes f={fc}/></thead>
    <tbody>{fc.lignes.map(b=><tr key={b.code} onClick={()=>onOpenBT(b)} className="border-t border-slate-700 align-top cursor-pointer hover:bg-slate-700/40">
     <td className="py-1.5 text-sky-400">{b.code}</td><td className="text-xs text-slate-400"><LiensDI bt={b} onOpenDI={onOpenDI}/></td>
     <td>{b.eq}<br/><span className="text-xs text-slate-400">{b.nom}</span>
      <div className="flex flex-wrap gap-1 mt-0.5">{b.horaire==="Nuit" && <span className="px-1.5 rounded bg-indigo-700 text-indigo-50 text-[10px]">🌙 Nuit</span>}{b.consignation==="Oui" && <span className="px-1.5 rounded bg-rose-600 text-rose-50 text-[10px]">Consignation</span>}</div></td>
     <td>{b.type}</td>
     <td className="text-xs text-slate-400">{b.assigne||((b.intervenants||[])[0]?.nom)||"—"}</td>
     <td className="text-xs text-slate-400 max-w-xs">{b.consigne&&b.consigne!=="-"?b.consigne:(b.panne&&b.panne!=="-"?b.panne:"—")}</td>
     <td>{avancement(b)===null?<span className="text-xs text-slate-600">—</span>:<ProgressBar pct={avancement(b)}/>}</td>
     <td>{coutBT(b,pieces).total.toLocaleString()} DA</td>
     <td><Badge t={b.etat}/></td>
     {avecDate && <td className="text-xs text-slate-300 whitespace-nowrap">{frDate(b.echeance)||"—"}</td>}
    </tr>)}
    {fc.lignes.length===0 && <tr><td colSpan={fc.colonnes.length} className="text-center text-slate-500 py-4 text-xs">Aucun OT.</td></tr>}</tbody>
   </table></div>
  </Card>
 </div>);
}

/* Lecture seule d'un OT clôturé */
// Une tâche « Non OK » dont le problème est réglé : « Régulariser » = repasser en OK avec une 2e justification (affichée en vert)
function RegulTache({t,i,etatDI,peutRegulariser,onRegulariser}){
 const [ouvert,setOuvert]=useState(false); const [com,setCom]=useState("");
 const etat=t.di&&etatDI?etatDI(t.di):null;
 const reglee=!t.di||etat==="Traité";
 if(!peutRegulariser||!onRegulariser) return null;
 if(!reglee) return <div className="text-amber-400 mt-1 pl-1" data-testid={"regul-attente-"+i}>Régularisation possible une fois la DI {t.di} traitée (état actuel : {etat||"inconnu"}).</div>;
 if(!ouvert) return <button onClick={()=>setOuvert(true)} className="mt-1 px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-emerald-50" data-testid={"regul-ouvrir-"+i}>Régulariser (problème réglé)</button>;
 return <div className="mt-1 space-y-1"><textarea value={com} onChange={e=>setCom(e.target.value)} aria-label="Justification de la régularisation" placeholder="Justification : comment le problème a été réglé" className="w-full bg-slate-800 border border-slate-600 rounded p-1 text-xs"/>
  <div className="flex gap-2"><button disabled={!com.trim()} onClick={()=>onRegulariser(i,com.trim())} className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-emerald-50" data-testid={"regul-valider-"+i}>Passer la tâche en OK</button>
  <button onClick={()=>{setOuvert(false);setCom("");}} className="px-2 py-1 rounded bg-slate-700 text-slate-200">Annuler</button></div></div>;
}
export function BTReadOnly({bt,pieces,etatDI,peutRegulariser=false,onRegulariser}){
 const c=coutBT(bt,pieces);
 const tch=bt.taches||[];
 const lotLabel={pieces:"Pièce",outillage:"Outillage",consommables:"Consommable"};
 return (<div className="space-y-3">
  {tch.length>0 && <div><div className="text-xs text-slate-500 mb-1">Tâches contrôlées ({tch.filter(t=>tRes(t)).length}/{tch.length}) — {tch.filter(t=>tRes(t)==="NOK").length} Non OK</div>
   <ProgressBar pct={avancement(bt)}/>
   {tch.map((t,i)=>{const r=tRes(t); const rg=tRegul(t); return <div key={i} className="text-xs bg-slate-900 rounded px-2 py-1 mt-1"><div className="flex items-center gap-2"><span className={r==="OK"?"text-emerald-400":r==="NOK"?"text-rose-400":"text-slate-600"}>{rg?"✓ OK (régularisé)":r==="OK"?"✓ OK":r==="NOK"?"✗ Non OK":"○"}</span><span>{t.lib}</span>{(bt.type==="Préventive"||bt.plan) && t.duree!==undefined && <span className="ml-auto text-slate-400">{fmtDureeCourt(t.duree)}</span>}</div>
    {rg && <div className="mt-0.5 pl-1 text-emerald-300" data-testid={"regul-"+i}><div className="text-slate-400">Justification initiale (Non OK) : {t.com||"—"}{t.di ? <span className="text-sky-400"> — DI : {t.di}</span> : null}</div><div>Régularisation : {rg.com} — {rg.par||"—"}{rg.le?" le "+String(rg.le).slice(0,16).replace("T"," "):""}</div></div>}
    {r==="NOK" && <div className="text-slate-400 mt-0.5 pl-1">Commentaire : {t.com||"—"}{t.di ? <span className="text-sky-400"> — DI créée : {t.di}</span> : <span className="text-amber-400"> — Aucune DI créée</span>}</div>}
    {r==="NOK" && <RegulTache t={t} i={i} etatDI={etatDI} peutRegulariser={peutRegulariser} onRegulariser={onRegulariser}/>}</div>;})}</div>}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
   {!(bt.type==="Préventive"||bt.plan) && <><Info l="Panne">{bt.panne}</Info><Info l="Cause">{bt.cause}</Info><Info l="Famille de cause">{bt.familleCause||"—"}</Info>
   <Info l="Solution">{bt.effet}</Info><Info l="Détection / Gravité">{bt.detection}/4 — {bt.gravite}/4</Info></>}
   {!(bt.type==="Préventive"||bt.plan) && bt.dispoEq && <Info l="Disponibilité de l'équipement">{dispoEqLib(bt.dispoEq)}</Info>}
   {!(bt.type==="Préventive"||bt.plan) && bt.dispoEq==="indispo_avant" && bt.finIntervention && <Info l="Fin d'intervention">{frDate(String(bt.finIntervention).slice(0,10))} {String(bt.finIntervention).slice(11,16)}</Info>}
   {bt.dateIntervention && <Info l="Date d'intervention">{frDate(bt.dateIntervention)}</Info>}{bt.heureIntervention && <Info l="Heure d'intervention">{bt.heureIntervention}</Info>}
   <Info l="Durée d'intervention">{fmtDuree(bt.dureeIntervention)}</Info><Info l="Temps logistique">{fmtDuree(bt.tempsLogistique)}</Info>
  </div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
   <Info l="N° permis de travail">{bt.numPermis||"—"}</Info>
   {bt.consignation==="Oui" && <Info l="N° attestation de consignation">{bt.numAttestation||"—"}</Info>}
   {bt.refDA && <Info l="Référence DA">{bt.refDA}</Info>}
  </div>
  <AnnexeMesures mesures={bt.mesures}/>
  {(bt.saisieTerminee||bt.validationCR) && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="validation-cr">
   <Info l="Compte-rendu rédigé par">{signatureTxt(bt.saisieTerminee)}</Info><Info l="Validé par">{signatureTxt(bt.validationCR)}</Info>
  </div>}
  <div><div className="text-xs text-slate-500 mb-1">Intervenants</div>
   {(bt.intervenants||[]).length===0 ? <div className="text-xs text-slate-500">—</div> :
    (bt.intervenants||[]).map((it,i)=><div key={i} className="text-xs bg-slate-900 rounded px-2 py-1 mt-1"><div className="flex justify-between"><span>{it.nom} — {it.fonction} — {fmtDureeCourt(it.temps)} intervention + {fmtDureeCourt(Number(it.logistique)||0)} logistique × {it.taux} DA/h</span><span>{coutIntervenant(it).toLocaleString()} DA</span></div>{it.justif && <div className="text-slate-400 mt-0.5">Justification : {it.justif}</div>}</div>)}
  </div>
  <div><div className="text-xs text-slate-500 mb-1">Matières utilisées</div>
   {["pieces","outillage","consommables"].flatMap(cat=>(bt[cat]||[]).map((it,i)=>{const pc=pieces.find(p=>p.code===it.code);
    return <div key={cat+i} className="text-xs flex justify-between bg-slate-900 rounded px-2 py-1 mt-1"><span>{lotLabel[cat]} {it.code} — {pc?.nom} × {it.qte}</span><span>{(Math.round((pc?(cat==="outillage"?coutOutillageUnitaire(pc.prix):pc.prix)*it.qte:0)*100)/100).toLocaleString()} DA{cat==="outillage"?" (prix ÷ 1095)":""}</span></div>;}))}
   {["pieces","outillage","consommables"].every(c=>(bt[c]||[]).length===0) && <div className="text-xs text-slate-500">—</div>}
  </div>
  <div className="text-right text-sm text-slate-300">Coût MO: {c.mo.toLocaleString()} DA — Coût Matières: {c.mat.toLocaleString()} DA — <b>Total: {c.total.toLocaleString()} DA</b></div>
 </div>);
}

// Bandeau de validation DG (OT clôturé, équipement, plan) : affiché à tous, posé par l'expert DG
export function BandeauValidation({v}){
 if(!v) return null;
 const cls=v.etat==="Validé"?"border-emerald-600 bg-emerald-900/30 text-emerald-200":v.etat==="À reprendre"?"border-rose-600 bg-rose-900/30 text-rose-200":"border-amber-600 bg-amber-900/30 text-amber-200";
 return <div className={"text-xs rounded-lg border px-3 py-2 mb-2 "+cls} data-testid="validation-dg">
  <b>Validation : {v.etat}</b>{v.par && v.etat!=="À valider"?" — "+v.par:""}{v.le?" le "+String(v.le).slice(0,10).split("-").reverse().join("/"):""}{v.motif?" — motif : "+v.motif:""}
 </div>;
}

export function BTDetail({appareils,familles,onFamilles,bt,dsOuvertes=[],dsDeLOT=[],compteur,pieces,inter,equipements,onSave,onCloturer,onTerminer,peutCloturer=true,onCreateDS,onStatut,etatDI,peutRegulariser=false,onRegulariser,dateEvtDI,onOpenDI}){
 const clos=bt.etat==="Clôturé";
 return (<div>
  <div className="flex items-center flex-wrap gap-x-4 gap-y-2 mb-3">
   <Badge t={bt.etat}/>
   <button onClick={()=>imprimerHtml(btImprimableHtml(bt,{pieces,equipements}))} className="px-3 py-2 md:py-1.5 rounded-lg text-sm font-medium bg-slate-700 hover:bg-slate-600 text-slate-100" data-testid="bt-imprimer">🖨 Imprimer / PDF</button>
   <Info l="Équipement">{bt.eq} — {bt.nom}</Info>
   <Info l="Type">{bt.type}</Info>
   <Info l="DI liée"><LiensDI bt={bt} onOpenDI={onOpenDI}/></Info>
   {bt.plan && <Info l="Plan préventif">{bt.plan}</Info>}
   {bt.fmp && <Info l="FMP"><LienFMP fmp={bt.fmp}/></Info>}
   {bt.piecesPrevues && bt.piecesPrevues.length>0 && <Info l="Pièces prévues (à demander par DS)">{bt.piecesPrevues.map(x=>{const p=pieces.find(q=>q.code===x.code);return (p?p.nom:x.code)+" × "+x.qte;}).join(", ")}</Info>}
   <Info l="Assigné à">{bt.assigne||"—"}</Info>
   <Info l="Durée de travail">{(bt.horaire||"Jour")==="Nuit"?"🌙 Nuit":"☀️ Jour"}</Info>
   <Info l="Consignation">{(bt.consignation||"Non")==="Oui"?<span className="px-2 py-0.5 rounded-full text-xs bg-rose-600 text-rose-50">Oui — nécessaire</span>:"Non"}</Info>
   {bt.exc && <Info l="Travail exceptionnel"><span className="text-amber-400">{bt.motifExc||"Oui"}</span></Info>}
   {bt.echeance && <Info l="Date prévue">{String(bt.echeance).slice(0,10).split("-").reverse().join("/")}</Info>}
   {bt.dateGeneration && <Info l="Généré le">{bt.dateGeneration}</Info>}
   {bt.dateCloture && <Info l="Clôturé le">{bt.dateCloture}</Info>}
  </div>
  {onStatut && <div className="mb-2"><StatutManuel etats={ETATS_MANUELS.ot} valeur={bt.etat} quoi={bt.code} onAppliquer={onStatut}/></div>}
  <BandeauValidation v={bt.validationDG}/>
  {bt.etat==="À clôturer" && <div className="text-xs rounded-lg border border-sky-600 bg-sky-900/30 text-sky-200 px-3 py-2 mb-2" data-testid="ot-a-cloturer">
   <b>Saisie terminée</b>{bt.saisieTerminee?" par "+bt.saisieTerminee.par+" le "+String(bt.saisieTerminee.le||"").slice(0,16).replace("T"," "):""} — {peutCloturer?"à contrôler puis clôturer.":"en attente de clôture par le chargé ou le responsable du système."}
  </div>}
  {bt.consigne && bt.consigne!=="-" && <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-300 mb-2"><span className="text-slate-500">Consigne de la Maintenance : </span>{bt.consigne}</div>}
  {clos ? <BTReadOnly bt={bt} pieces={pieces} etatDI={etatDI} peutRegulariser={peutRegulariser} onRegulariser={onRegulariser}/> : <BTFillForm appareils={appareils} familles={familles} onFamilles={onFamilles} dateEvtDI={dateEvtDI} bt={bt} dsOuvertes={dsOuvertes} dsDeLOT={dsDeLOT} compteur={compteur} pieces={pieces} inter={inter} equipements={equipements} onSave={onSave} onCloturer={onCloturer} onTerminer={onTerminer} peutCloturer={peutCloturer} onCreateDS={onCreateDS} etatDI={etatDI} peutRegulariser={peutRegulariser} onRegulariser={onRegulariser}/>}
  <PiecesJointes collection="bts" recordId={bt.code}/>
 </div>);
}

/* Étape 1 — Génération de l'OT par la Maintenance (aucun compte-rendu : il sera saisi par un autre intervenant) */
export function BTCreateForm({di,inter,equipements,pieces,onSubmit}){
 const [f,setF]=useState({di:di?di.code:null,eq:di?di.eq:"",nom:di?di.nom:"",type:di?typeLabel(di):"Préventive",consigne:di?di.designation:"",assignes:[],pieces:[],outillage:[],consommables:[],exc:false,motifExc:"",horaire:"Jour",consignation:"Non",echeance:todayStr()});
 const [errExc,setErrExc]=useState("");
 const sys=systemeDe(f.eq,f.nom,equipements);
 return (<div>
  {di && <div className="text-xs text-sky-400 mb-2">Rattaché à la DI {di.code} — {di.designation}</div>}
  {!di && <div className="text-xs text-amber-400 mb-2">OT Préventif généré directement par la Maintenance (aucune DI)</div>}
  {di ? <><Field label="Équipement"><Inp value={f.eq+" — "+f.nom} disabled className="opacity-60"/></Field>
   <Field label="Type de maintenance"><Inp value={f.type} disabled className="opacity-60"/></Field></>
  : <Field label="Équipement"><EquipSelect equipements={equipements} value={f.eq} onPick={eq=>setF({...f,eq:eq?eq.code:"",nom:eq?eq.nom:""})}/></Field>}
  <Field label="Consigne / travaux à réaliser"><Inp value={f.consigne} onChange={e=>setF({...f,consigne:e.target.value})} placeholder="ex: Contrôler le palier moteur"/></Field>
  <Field label="Date prévue de réalisation"><Inp type="date" value={f.echeance} onChange={e=>setF({...f,echeance:e.target.value})} data-testid="ot-date-prevue"/></Field>
  <HoraireConsignation v={f} onChange={o=>setF({...f,...o})}/>
  {f.consignation==="Oui" && <Field label="N° attestation de consignation (obligatoire avant de terminer l'OT)"><Inp value={f.numAttestation||""} onChange={e=>setF({...f,numAttestation:e.target.value})} data-testid="ot-num-attestation"/></Field>}
  <div className="text-xs text-slate-400 mb-1 mt-2">Intervenants assignés (plusieurs possibles) — {f.assignes.length} sélectionné(s)</div>
  <MultiInter inter={interPourSys(inter,sys)} value={f.assignes} onChange={v=>setF({...f,assignes:v})} sys={sys} date={todayStr()}/>
  {nonOuvre(todayStr()) && <div className="mt-2 rounded-lg border border-amber-700 bg-amber-900/20 px-2 py-2 text-xs text-amber-400">
   🎌 Aujourd'hui est un jour non ouvré : <b>{nonOuvre(todayStr()).nom}</b>. L'OT ne peut être généré que pour un travail exceptionnel.
   <label className="flex items-center gap-1 mt-1 text-slate-200"><input type="checkbox" checked={f.exc} onChange={e=>setF({...f,exc:e.target.checked})}/> Travail exceptionnel confirmé</label>
   {f.exc && <input value={f.motifExc} onChange={e=>setF({...f,motifExc:e.target.value})} placeholder="Motif (ex: intervention urgente)" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1"/>}
  </div>}
  <MateriauxSection label="Pièces à utiliser" categorie="Pièce" pieces={pieces} list={f.pieces} setList={fn=>setF(st=>({...st,pieces:fn(st.pieces)}))}/>
  <MateriauxSection label="Outillage à utiliser" categorie="Outillage" pieces={pieces} list={f.outillage} setList={fn=>setF(st=>({...st,outillage:fn(st.outillage)}))}/>
  <MateriauxSection label="Consommables à utiliser" categorie="Consommable" pieces={pieces} list={f.consommables} setList={fn=>setF(st=>({...st,consommables:fn(st.consommables)}))}/>
  <div className="text-xs text-slate-500 mt-2">Les intervenants, pièces, outillage et consommables choisis ici seront déjà remplis dans l'OT (prêt pour impression). L'OT sera créé à l'état « En cours ». L'intervenant assigné ouvrira ensuite l'OT pour saisir le compte-rendu, le temps passé et les matières, puis cliquera sur « Clôturer ».</div>
  <div>{errExc && <div className="text-xs text-rose-400 text-right mt-2">{errExc}</div>}
  <div className="flex justify-end mt-3"><Btn onClick={()=>{ if(!f.eq) return; if(f.assignes.some(n=>congeAt(inter.find(x=>x.nom===n),todayStr()))) return;
   if(nonOuvre(todayStr())){ if(!f.exc){setErrExc("Jour non ouvré : cochez « Travail exceptionnel confirmé ».");return;} if(!f.motifExc.trim()){setErrExc("Indiquez le motif du travail exceptionnel.");return;} }
   setErrExc(""); onSubmit(f); }}>Générer l'OT</Btn></div></div>
 </div>);
}

/* Étape 2 — Saisie par l'intervenant puis clôture */
/* Liste déroulante des familles de causes ; le super administrateur (onFamilles fourni) peut en ajouter ou en retirer */
function ChoixFamille({valeur,familles,onChange,onFamilles}){
 const [nouvelle,setNouvelle]=useState("");
 const options=valeur&&!familles.includes(valeur)?[...familles,valeur]:familles;
 const ajouter=()=>{const n=nouvelle.trim(); if(!n) return; const deja=familles.find(x=>x.toLowerCase()===n.toLowerCase()); if(!deja) onFamilles([...familles,n]); onChange(deja||n); setNouvelle("");};
 return (<div>
  <Field label="Famille de cause"><select value={valeur} onChange={e=>onChange(e.target.value)} data-testid="bt-famille-cause" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"><option value="">— Choisir —</option>{options.map(x=><option key={x} value={x}>{x}</option>)}</select></Field>
  {onFamilles && <div className="flex flex-wrap gap-1 mt-1">
   <input value={nouvelle} onChange={e=>setNouvelle(e.target.value)} placeholder="Nouvelle famille (super admin)" aria-label="Nouvelle famille de cause" className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"/>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={ajouter}>+ Ajouter</Btn>
   {valeur && familles.includes(valeur) && <button type="button" className="text-xs text-rose-400 underline" onClick={()=>{onFamilles(familles.filter(x=>x!==valeur)); onChange("");}}>Retirer « {valeur} » de la liste</button>}
  </div>}
 </div>);
}

export function BTFillForm({appareils=[],familles=FAMILLES_DEFAUT,onFamilles,bt,dsOuvertes=[],dsDeLOT=[],compteur,pieces,inter,equipements,onSave,onCloturer,onTerminer,peutCloturer=true,onCreateDS,etatDI,peutRegulariser=false,onRegulariser,dateEvtDI}){
 const [releveCpt,setReleveCpt]=useState(bt.releveCompteur!==undefined?String(bt.releveCompteur):"");
 const sysBT=systemeDe(bt.eq,bt.nom,equipements);
 const interEq=interPourSys(inter,sysBT);
 const interSys=interDuSysteme(interEq,sysBT);
 const [ajoutInter,setAjoutInter]=useState(false);
 const clean=(v)=>v==="-"?"":(v||"");
 const [f,setF]=useState({panne:clean(bt.panne),cause:clean(bt.cause),effet:clean(bt.effet),detection:bt.detection||(bt.type==="Préventive"||bt.plan?0:1),gravite:bt.gravite||(bt.type==="Préventive"||bt.plan?0:1),dureeIntervention:bt.dureeIntervention||1,tempsLogistique:bt.tempsLogistique||0,dateIntervention:bt.dateIntervention||"",heureIntervention:bt.heureIntervention||"",dispoEq:bt.dispoEq||"",finIntervention:bt.finIntervention||""});
 const [intervenants,setIntervenants]=useState(bt.intervenants||[]);
 const [piecesBT,setPiecesBT]=useState(bt.pieces||[]);
 const [outillageBT,setOutillageBT]=useState(bt.outillage||[]);
 const [consommablesBT,setConsommablesBT]=useState(bt.consommables||[]);
 const [selInt,setSelInt]=useState("");
 const [tempsInt,setTempsInt]=useState(1);
 const [err,setErr]=useState("");
 const [taches,setTaches]=useState(bt.taches||[]);
 const pct=taches.length?Math.round(taches.filter(t=>tRes(t)).length/taches.length*100):100;   // % contrôlé : sert à autoriser la saisie / clôture (toutes les tâches doivent être cochées)
 const pctOK=taches.length?Math.round(taches.filter(t=>tRes(t)==="OK").length/taches.length*100):100;   // % réalisé : seules les tâches OK comptent
 const nokSansCom=()=>taches.some(t=>tRes(t)==="NOK" && !(t.com||"").trim());
 const nbNok=taches.filter(t=>tRes(t)==="NOK" && !t.di && t.creerDI===true).length;
 const nokSansChoix=()=>taches.some(t=>tRes(t)==="NOK" && !t.di && typeof t.creerDI!=="boolean");
 const setRes=(i,v)=>setTaches(l=>l.map((x,j)=>j===i?{...x,res:v,regul:undefined,com:v==="OK"?"":x.com,creerDI:v==="OK"?undefined:x.creerDI}:x));
 const blocageDS=motifBlocageCloture(piecesBT,pieces,dsDeLOT);
 const attente=bt.etat==="En attente pièce"||dsOuvertes.length>0||!!blocageDS;
 const isPrev=bt.type==="Préventive"||!!bt.plan;

 function ajouterInt(){
  const t=inter.find(i=>i.nom===selInt);
  if(!t) return;
  if(intervenants.some(x=>x.nom===t.nom)){setErr(t.nom+" est déjà intervenant de cet OT : un même intervenant ne peut pas être ajouté deux fois.");return;}
  setErr("");
  setIntervenants(l=>[...l,{nom:t.nom,fonction:t.poste,temps:tempsInt,taux:t.taux}]);
  setSelInt("");setTempsInt(1);setAjoutInter(false);
 }
 const MSG_DUREE_TACHE="Durée d'intervention obligatoire (supérieure à 0) pour chaque tâche OK. Une tâche Non OK peut rester à 0 (tâche non réalisée).";
 // préventif : durée saisie tâche par tâche ; la durée de l'OT est la somme des durées des tâches
 const tacheSansDuree=()=>isPrev && taches.some(t=>tRes(t)==="OK" && !tRegul(t) && !(Number(t.duree)>0));   // une tâche Non OK n'a pas été faite : durée 0 acceptée
 const dureeTaches=Math.round(taches.reduce((s,t)=>s+(Number(t.duree)||0),0)*100)/100;
 const dureeParTache=isPrev && taches.length>0;
 // intervenants : jamais deux fois le même ; en correctif, chaque intervenant en plus du premier doit être justifié
 function controleIntervenants(){
  const vus=new Set();
  for(const it of intervenants){ if(vus.has(it.nom)) return it.nom+" figure deux fois dans l'OT : un même intervenant ne peut être saisi qu'une seule fois."; vus.add(it.nom); }
  if(!isPrev){ const sans=intervenants.slice(1).filter(it=>!(it.justif||"").trim()); if(sans.length) return "Justification obligatoire pour chaque intervenant supplémentaire : "+sans.map(x=>x.nom).join(", ")+"."; }
  return "";
 }
 const coutMO=intervenants.reduce((s,i)=>s+coutIntervenant(i),0);
 const coutLot=(lot)=>lot.reduce((s,it)=>{const pc=pieces.find(p=>p.code===it.code);return s+(pc?pc.prix*it.qte:0);},0);
 const coutOutil=(lot)=>lot.reduce((s,it)=>{const pc=pieces.find(p=>p.code===it.code);return s+(pc?coutOutillageUnitaire(pc.prix)*it.qte:0);},0);   // outillage : prix ÷ 1095 par OT
 const coutMat=coutLot(piecesBT)+coutOutil(outillageBT)+coutLot(consommablesBT);
 const dispoOK=(d)=>{ if(isPrev){delete d.dispoEq;delete d.finIntervention;return d;} if(d.dispoEq!=="indispo_avant") d.finIntervention=""; return d; };   // préventif : champs sans objet ; fin d'intervention : seulement si indisponible avant travaux
 const data=()=>dispoOK({...f,...(dureeParTache?{dureeIntervention:dureeTaches}:{}),assignes:intervenants.length?intervenants.map(x=>x.nom):(bt.assignes||[]),taches,panne:f.panne||"-",cause:f.cause||"-",effet:f.effet||"-",intervenants,pieces:piecesBT,outillage:outillageBT,consommables:consommablesBT});
 // disponibilité de l'équipement (OT correctif) : choix obligatoire ; si indisponible avant travaux, la fin d'intervention est obligatoire
 function controleDispo(){
  if(isPrev) return "";
  if(!f.dispoEq) return "Indiquez la disponibilité de l'équipement (disponible durant les travaux, indisponible durant les travaux ou indisponible avant travaux).";
  if(f.dispoEq==="indispo_avant"){
   if(!f.finIntervention) return "Équipement indisponible avant travaux : saisissez la date et l'heure de fin d'intervention.";
   const evt=dateEvtDI?dateEvtDI(bt.di):"";
   if(evt && String(f.finIntervention).replace("T"," ")<=String(evt)) return "La fin d'intervention doit être postérieure à la date et l'heure de l'événement ("+String(evt).slice(0,16).replace("T"," ")+").";
  }
  return "";
 }
 const champ=(k)=>f[k]??bt[k]??"";
 const controleAttestation=()=>bt.consignation==="Oui"&&!String(champ("numAttestation")).trim()?"Travail avec consignation : saisissez le numéro d'attestation de consignation.":"";
 // contrôles communs à « Terminer la saisie » (technicien) et à « Clôturer » (chargé / responsable)
 function controleSaisie(){
  { const ea=controleAttestation(); if(ea) return ea; }
  if(taches.length>0 && pct<100) return "Saisie incomplète : "+taches.filter(t=>tRes(t)).length+"/"+taches.length+" tâches contrôlées ("+pct+" %). Chaque tâche doit être cochée OK ou Non OK.";
  if(nokSansCom()) return "Commentaire obligatoire pour chaque tâche « Non OK ».";
  if(nokSansChoix()) return "Pour chaque tâche « Non OK », indiquez si une DI doit être créée ou non.";
  if(tacheSansDuree()) return MSG_DUREE_TACHE;
  if(!isPrev && taches.length===0 && !f.panne.trim()) return "Renseignez la panne / le constat.";
  { const ed=controleDispo(); if(ed) return ed; }
  if(intervenants.length===0) return "Ajoutez au moins un intervenant.";
  { const ei=controleIntervenants(); if(ei) return ei; }
  if(compteur){ const e=controleReleve(compteur,{date:todayStr(),valeur:releveCpt}); if(e) return "Relevé du compteur : "+e; }
  return "";
 }
 function terminer(){
  const e=controleSaisie(); if(e){setErr(e);return;}
  setErr(""); onTerminer({...data(),...(compteur?{releveCompteur:releveCpt}:{})});
 }
 function cloturer(){
  { const ea=controleAttestation(); if(ea){setErr(ea);return;} }
  if(taches.length>0 && pct<100){setErr("Clôture impossible : "+taches.filter(t=>tRes(t)).length+"/"+taches.length+" tâches contrôlées ("+pct+" %). Chaque tâche doit être cochée OK ou Non OK.");return;}
  const nbNokBloquant=taches.filter(t=>tRes(t)==="NOK").length;
  if(nbNokBloquant>0){setErr("Clôture impossible : "+nbNokBloquant+" tâche(s) « Non OK ». Une tâche Non OK bloque la clôture : régularisez-la (problème réglé, avec justification) ou attendez le traitement de la DI.");return;}
  if(nokSansCom()){setErr("Commentaire obligatoire pour chaque tâche « Non OK ».");return;}
  if(nokSansChoix()){setErr("Pour chaque tâche « Non OK », indiquez si une DI doit être créée ou non.");return;}
  if(tacheSansDuree()){setErr(MSG_DUREE_TACHE);return;}
  if(!isPrev && taches.length===0 && !f.panne.trim()){setErr("Renseignez la panne / le constat avant de clôturer.");return;}
  { const ed=controleDispo(); if(ed){setErr(ed);return;} }
  if(blocageDS){setErr("Clôture impossible : "+blocageDS);return;}
  if(dsOuvertes.length){setErr("Clôture impossible : la sortie magasin n'est pas traitée ("+dsOuvertes.map(d=>d.code+" — "+d.etat).join(", ")+").");return;}
  if(intervenants.length===0){setErr("Ajoutez au moins un intervenant avant de clôturer.");return;}
  { const ei=controleIntervenants(); if(ei){setErr(ei);return;} }
  if(compteur){ const e=controleReleve(compteur,{date:todayStr(),valeur:releveCpt}); if(e){setErr("Relevé du compteur : "+e);return;} onCloturer({...data(),releveCompteur:releveCpt}); return; }
  onCloturer(data());
 }
 // pièces à demander au magasin : celles saisies dans l'OT, sinon celles prévues par le plan préventif
 const allItems=piecesBT.length?piecesBT:(bt.piecesPrevues||[]).filter(x=>pieces.some(p=>p.code===x.code&&p.categorie==="Pièce"));

 return (<div>
  {compteur && (()=>{const d=dernier(compteur);return <div className="mb-3 rounded-lg border border-sky-600 bg-sky-900/30 p-3" data-testid="releve-cloture">
   <div className="text-sm font-medium text-slate-100">Relevé du compteur à la réalisation ({compteur.grandeur}, {compteur.unite})</div>
   <div className="text-xs text-slate-400">Obligatoire pour clôturer : il remet à zéro le cycle du plan. Dernier relevé : {d?fmtNb(d.cumul)+" "+compteur.unite+" le "+frDate(d.date):"aucun"}.</div>
   <Inp inputMode="decimal" placeholder={"Valeur lue ("+compteur.unite+")"} value={releveCpt} onChange={e=>{setReleveCpt(e.target.value);setErr("");}}/>
  </div>;})()}
  {attente && <div className="text-xs text-rose-300 bg-rose-900/30 border border-rose-700 rounded-lg px-3 py-2 mb-2" data-testid="ot-attente-piece">{blocageDS?"Clôture bloquée : "+blocageDS:"OT en attente de pièce : la clôture est bloquée jusqu'au traitement de la sortie magasin"+(dsOuvertes.length?" ("+dsOuvertes.map(d=>d.code+" — "+d.etat).join(", ")+")":"")+"."}</div>}
  {taches.length>0 && <div className="mb-3 bg-slate-900/60 border border-slate-700 rounded-lg p-3">
   <div className="flex justify-between text-xs text-slate-300 mb-1"><span className="font-medium">Tâches à contrôler — {taches.filter(t=>tRes(t)).length}/{taches.length}</span><span>{pctOK} % réalisé (tâches OK)</span></div>
   <ProgressBar pct={pctOK}/>
   {taches.some(t=>tRes(t)==="NOK") && <div className="text-xs rounded-lg border border-amber-700 bg-amber-950/30 text-amber-200 px-3 py-2 mt-1" data-testid="nok-bloque-cloture">Une tâche « Non OK » bloque la clôture de l'OT. Elle doit être régularisée (problème réglé, avec une justification) avant de clôturer.</div>}
   {taches.map((t,i)=>{const r=tRes(t); const rg=tRegul(t); const nokEnregistre=tRes(bt.taches?.[i]||{})==="NOK"; return <div key={i} className={"rounded-lg px-2 py-1.5 mt-1 border "+(r==="NOK"?"bg-rose-950/40 border-rose-800":r==="OK"?"bg-emerald-950/30 border-emerald-900":"bg-slate-900 border-slate-800")}>
    <div className="flex items-center justify-between gap-2 flex-wrap">
     <span className="text-sm">{i+1}. {t.lib}</span>
     <div className="flex gap-1 shrink-0">
      <button type="button" disabled={!!t.di||nokEnregistre} onClick={()=>setRes(i,"OK")} className={"px-3 py-1 rounded-lg text-xs font-medium "+(r==="OK"?"bg-emerald-600 text-white":"bg-slate-700 text-slate-300 hover:bg-slate-600")}>✓ OK</button>
      <button type="button" disabled={!!t.di||nokEnregistre} onClick={()=>setRes(i,"NOK")} className={"px-3 py-1 rounded-lg text-xs font-medium "+(r==="NOK"?"bg-rose-600 text-white":"bg-slate-700 text-slate-300 hover:bg-slate-600")}>✗ Non OK</button>
      {isPrev && <label className="flex items-center gap-1 ml-2 text-xs text-slate-400">Durée d'intervention
       <DureeMin heures={t.duree} disabled={!!t.di} testId={"tache-duree-"+i} ariaLabel={"Durée d'intervention de la tâche "+(i+1)+" (minutes)"} invalid={r==="OK"&&!rg&&!(Number(t.duree)>0)} onChange={h=>setTaches(l=>l.map((x,j)=>j===i?{...x,duree:h}:x))}/></label>}
     </div>
    </div>
    {r==="NOK" && <div className="mt-1.5">
     <input value={t.com||""} disabled={!!t.di} onChange={e=>setTaches(l=>l.map((x,j)=>j===i?{...x,com:e.target.value}:x))} placeholder="Commentaire obligatoire : décrire le défaut constaté" className="w-full bg-slate-900 border border-rose-800 rounded-lg px-2 py-1.5 text-sm text-slate-100"/>
     {t.di ? <div className="text-xs text-sky-400 mt-1">DI créée : {t.di}</div> : <div className="mt-1.5">
      <div className="text-xs text-slate-400 mb-1">Ce Non OK nécessite-t-il une intervention corrective ? (ce n'est pas forcément une panne : ex. manque de pièce de rechange)</div>
      <div className="flex gap-1 flex-wrap">
       <button type="button" onClick={()=>setTaches(l=>l.map((x,j)=>j===i?{...x,creerDI:true}:x))} className={"px-3 py-1 rounded-lg text-xs font-medium "+(t.creerDI===true?"bg-sky-600 text-white":"bg-slate-700 text-slate-300 hover:bg-slate-600")}>Créer une DI</button>
       <button type="button" onClick={()=>setTaches(l=>l.map((x,j)=>j===i?{...x,creerDI:false}:x))} className={"px-3 py-1 rounded-lg text-xs font-medium "+(t.creerDI===false?"bg-amber-600 text-white":"bg-slate-700 text-slate-300 hover:bg-slate-600")}>Ne pas créer de DI</button>
      </div>
      {t.creerDI===true && <div className="text-xs text-sky-300 mt-1">Une DI corrective sera créée depuis cet OT à l'enregistrement.</div>}
      {t.creerDI===false && <div className="text-xs text-slate-500 mt-1">Aucune DI ne sera créée : le commentaire ci-dessus garde la raison.</div>}
     </div>}
    </div>}
    {rg && <div className="mt-1 pl-1 text-xs text-emerald-300" data-testid={"regul-"+i}><div className="text-slate-400">Justification initiale (Non OK) : {t.com||"—"}{t.di ? <span className="text-sky-400"> — DI : {t.di}</span> : null}</div><div>Régularisation : {rg.com}{rg.par?" — "+rg.par:""}{rg.le?" le "+String(rg.le).slice(0,16).replace("T"," "):""}</div></div>}
    {nokEnregistre && !rg && <RegulTache t={t} i={i} etatDI={etatDI} peutRegulariser={peutRegulariser} onRegulariser={onRegulariser?((k,com)=>{const rr=onRegulariser(k,com); if(rr) setTaches(l=>l.map((x,j)=>j===k?{...x,regul:rr}:x));}):null}/>}
   </div>;})}
   {isPrev && <div className="text-xs text-slate-300 mt-2" data-testid="duree-totale-taches">Durée totale d'intervention des tâches : <b>{fmtDuree(dureeTaches)}</b></div>}
   <div className="text-xs text-slate-500 mt-2">Chaque tâche doit être cochée OK ou Non OK (commentaire obligatoire si Non OK){isPrev?" ; durée d'intervention obligatoire pour les tâches OK (une tâche Non OK peut rester à 0 min)":""} pour pouvoir clôturer. « Enregistrer » sauvegarde l'avancement{nbNok>0?" et crée "+nbNok+" DI (selon votre choix)":""}.</div>
  </div>}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" data-testid="bt-numeros">
   <Field label="N° permis de travail"><Inp value={champ("numPermis")} onChange={e=>setF({...f,numPermis:e.target.value})} data-testid="bt-num-permis"/></Field>
   {bt.consignation==="Oui" && <Field label="N° attestation de consignation *"><Inp value={champ("numAttestation")} onChange={e=>{setF({...f,numAttestation:e.target.value});setErr("");}} data-testid="bt-num-attestation"/></Field>}
   {(attente||bt.etat==="En attente pièce"||bt.refDA) && <Field label="Référence DA (demande d'achat)"><Inp value={champ("refDA")} onChange={e=>setF({...f,refDA:e.target.value})} data-testid="bt-ref-da"/></Field>}
  </div>
  {isPrev && <AnnexeMesures appareils={appareils} mesures={f.mesures??bt.mesures??[]} onChange={l=>setF(x=>({...x,mesures:l}))}/>}
  {!isPrev && <>
  <div className="text-xs text-slate-400 mt-1 font-medium">Compte-rendu</div>
  <Field label="Panne / constat"><Inp value={f.panne} onChange={e=>setF({...f,panne:e.target.value})}/></Field>
  <Field label="Cause"><Inp value={f.cause} onChange={e=>setF({...f,cause:e.target.value})}/></Field>
  <ChoixFamille valeur={f.familleCause??bt.familleCause??""} familles={familles} onChange={v=>setF(x=>({...x,familleCause:v}))} onFamilles={onFamilles}/>
  <Field label="Solution"><Inp value={f.effet} onChange={e=>setF({...f,effet:e.target.value})}/></Field>
  <Field label="Détection (1 à 4) — capacité à détecter la panne avant occurrence">
   <div className="flex gap-2 mt-1">{[1,2,3,4].map(g=><button key={g} onClick={()=>setF({...f,detection:g})} className={"w-9 h-9 rounded-lg text-sm font-medium "+(f.detection===g?"bg-sky-600 text-white":"bg-slate-700 text-slate-300")}>{g}</button>)}</div>
  </Field>
  <Field label="Gravité (1 à 4)">
   <div className="flex gap-2 mt-1">{[1,2,3,4].map(g=><button key={g} onClick={()=>setF({...f,gravite:g})} className={"w-9 h-9 rounded-lg text-sm font-medium "+(f.gravite===g?"bg-sky-600 text-white":"bg-slate-700 text-slate-300")}>{g}</button>)}</div>
  </Field>
  </>}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Date d'intervention"><Inp type="date" value={f.dateIntervention} onChange={e=>setF({...f,dateIntervention:e.target.value})} data-testid="bt-date-interv"/></Field>
   <Field label="Heure d'intervention"><Inp type="time" value={f.heureIntervention} onChange={e=>setF({...f,heureIntervention:e.target.value})} data-testid="bt-heure-interv"/></Field>
  </div>
 {!isPrev && <>
  <Field label="Disponibilité de l'équipement *"><div className="flex flex-wrap gap-2 mt-1" data-testid="bt-dispo-eq">{DISPO_EQ.map(([k,l])=><button key={k} type="button" onClick={()=>setF({...f,dispoEq:k})} aria-pressed={f.dispoEq===k} data-testid={"bt-dispo-"+k} className={"px-3 py-1.5 rounded-lg text-sm font-medium "+(f.dispoEq===k?"bg-sky-600 text-white":"bg-slate-700 text-slate-300")}>{l}</button>)}</div></Field>
  {f.dispoEq==="indispo_avant" && <Field label="Fin d'intervention (date et heure) *"><Inp type="datetime-local" value={String(f.finIntervention||"").replace(" ","T")} onChange={e=>setF({...f,finIntervention:e.target.value.replace("T"," ")})} data-testid="bt-fin-interv"/>
   <div className="text-[11px] text-slate-500 mt-1">L'indisponibilité est calculée depuis la date et l'heure de l'événement (DI) jusqu'à cette date et heure.</div></Field>}
  {f.dispoEq==="indispo_durant" && <div className="text-[11px] text-slate-500">L'indisponibilité est calculée d'après la durée d'intervention saisie ci-dessous.</div>}
  {f.dispoEq==="dispo" && <div className="text-[11px] text-slate-500">Équipement disponible : aucune indisponibilité n'est comptée.</div>}
  </>}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label={dureeParTache?"Durée d'intervention (min) — somme des tâches":"Durée d'intervention (min)"}><div className="mt-1"><DureeMin heures={dureeParTache?dureeTaches:f.dureeIntervention} disabled={dureeParTache} className={dureeParTache?"opacity-60":""} testId="bt-duree-interv" ariaLabel="Durée d'intervention (minutes)" onChange={h=>setF({...f,dureeIntervention:h||0})}/></div></Field>
   <Field label="Temps logistique (min)"><div className="mt-1"><DureeMin heures={f.tempsLogistique} testId="bt-temps-logistique" ariaLabel="Temps logistique (minutes)" onChange={h=>setF({...f,tempsLogistique:h||0})}/></div></Field>
  </div>

  <div className="text-xs text-slate-400 mt-3 font-medium">Intervenants assignés — saisissez la durée d'intervention et le temps logistique de chacun en MINUTES (conversion en heures automatique)</div>
  {intervenants.length>0 && <div className="text-[11px] text-slate-500 flex justify-end gap-2 pr-32 mt-1"><span className="w-24 text-center">Interv. (min)</span><span className="w-24 text-center">Logist. (min)</span></div>}
  {intervenants.length===0 && <div className="text-xs text-slate-500 mt-1">Aucun intervenant assigné à cet OT.</div>}
  {intervenants.map((it,idx)=><div key={idx} className="bg-slate-900 rounded px-2 py-1.5 mt-1"><div className="text-xs flex justify-between items-center gap-2">
   <span className="flex-1">{it.nom} — {it.fonction} <span className="text-slate-500">({it.taux} DA/h)</span></span>
   <DureeMin heures={it.temps} ariaLabel={"Durée d'intervention de "+it.nom+" (minutes)"} title="Durée d'intervention (minutes)" onChange={h=>setIntervenants(l=>l.map((x,k)=>k===idx?{...x,temps:h||0}:x))}/>
   <DureeMin heures={it.logistique||0} ariaLabel={"Temps logistique de "+it.nom+" (minutes)"} title="Temps logistique (minutes)" onChange={h=>setIntervenants(l=>l.map((x,k)=>k===idx?{...x,logistique:h||0}:x))}/>
   <span className="w-20 text-right">{coutIntervenant(it).toLocaleString()} DA</span>
   <button className="text-slate-500 hover:text-rose-400" onClick={()=>setIntervenants(l=>l.filter((_,i)=>i!==idx))} title="Retirer cet intervenant">{I.x}</button>
   </div>
   {!isPrev && intervenants.length>1 && (idx===0
    ? <div className="text-[11px] text-slate-500 mt-1">Intervenant principal</div>
    : <input value={it.justif||""} data-testid={"justif-interv-"+idx} aria-label={"Justification de la présence de "+it.nom} onChange={e=>setIntervenants(l=>l.map((x,j)=>j===idx?{...x,justif:e.target.value}:x))} placeholder={"Justification obligatoire : pourquoi "+it.nom+" intervient en plus ?"} className={"w-full mt-1 bg-slate-950 border rounded px-2 py-1 text-xs text-slate-100 "+((it.justif||"").trim()?"border-slate-700":"border-amber-600")}/>)}
  </div>)}
  {!ajoutInter && <button type="button" onClick={()=>setAjoutInter(true)} className="text-xs text-sky-400 hover:underline mt-2">+ Ajouter / modifier un intervenant</button>}
  {ajoutInter && <>
  {(bt.assignes||[]).filter(n=>!intervenants.some(x=>x.nom===n)).length>0 && <div className="flex flex-wrap gap-1 mt-2 items-center"><span className="text-xs text-slate-500">Prévus :</span>{(bt.assignes||[]).filter(n=>!intervenants.some(x=>x.nom===n)).map(n=><button type="button" key={n} className="text-xs text-sky-400 border border-slate-700 rounded px-2 py-1 hover:bg-slate-700" onClick={()=>{const t=inter.find(i=>i.nom===n);if(t&&!intervenants.some(x=>x.nom===t.nom))setIntervenants(l=>[...l,{nom:t.nom,fonction:t.poste,temps:1,taux:t.taux}]);setAjoutInter(false);}}>+ {n}</button>)}</div>}
  {sysBT && interSys.length<interEq.length && <div className="text-[11px] text-slate-500 mt-2">Liste limitée aux intervenants du système {sysBT}.</div>}
  <div className="flex gap-1 mt-2">
   <select value={selInt} onChange={e=>setSelInt(e.target.value)} className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"><option value="">— Choisir un intervenant —</option>{interSys.map(i=>{const cg=congeAt(i,todayStr());return <option key={i.mat} value={i.nom} disabled={!!cg||intervenants.some(x=>x.nom===i.nom)}>{i.nom} — {i.poste}{cg?" (en congé "+libConge(cg)+")":""}{intervenants.some(x=>x.nom===i.nom)?" (déjà dans l'OT)":""}</option>;})}</select>
   <DureeMin heures={tempsInt} ariaLabel="Durée d'intervention du nouvel intervenant (minutes)" onChange={h=>setTempsInt(h||0)}/>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={ajouterInt}>+ Ajouter</Btn>
  </div>
  </>}

  <MateriauxSection label="Pièces utilisées" categorie="Pièce" pieces={pieces} list={piecesBT} setList={setPiecesBT}/>
  <MateriauxSection label="Outillage utilisé" categorie="Outillage" pieces={pieces} list={outillageBT} setList={setOutillageBT}/>
  <MateriauxSection label="Consommable utilisé" categorie="Consommable" pieces={pieces} list={consommablesBT} setList={setConsommablesBT}/>

  {allItems.length>0 && <div className="mt-3"><div className="text-xs text-slate-400 font-medium">Demande de sortie magasin (DS) — pièces uniquement <span className="text-slate-500">(outillage et consommables : sortie par décharge)</span></div>
   {(()=>{const reste=piecesRestantAdemander(allItems,dsDeLOT);return (<div className="flex flex-wrap items-center gap-2 mt-1">
    <button type="button" data-testid="ds-globale" className="text-xs text-sky-400 border border-sky-700 rounded px-2 py-1 hover:bg-slate-700" onClick={()=>onCreateDS(allItems)}>
     {reste.length?"Créer une DS globale — "+reste.length+" pièce"+(reste.length>1?"s":"")+" ("+reste.map(x=>x.code+" × "+x.qte).join(", ")+")":"Créer une DS complémentaire"}</button>
    {dsDeLOT.length>0 && <span className="text-xs text-slate-500">DS déjà émises : {dsDeLOT.map(d=>d.code+" ("+d.etat+")").join(", ")}</span>}
   </div>);})()}</div>}

  <div className="text-right text-sm text-slate-300 mt-3">Coût MO: {coutMO.toLocaleString()} DA — Coût Matières: {coutMat.toLocaleString()} DA — <b>Total: {(coutMO+coutMat).toLocaleString()} DA</b></div>
  {err && <div className="text-xs text-rose-400 text-right mt-1">{err}</div>}
  <div className="flex justify-end gap-2 mt-3">
   <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>{if(nokSansCom()){setErr("Commentaire obligatoire pour chaque tâche « Non OK ».");return;}setErr("");onSave(data());}}>Enregistrer</Btn>
   {peutCloturer
    ? <Btn cls={(attente||pct<100)?"bg-slate-700 text-slate-500":"bg-emerald-600 hover:bg-emerald-500 text-white"} onClick={()=>{ if(!attente) cloturer(); }}>Clôturer l'OT</Btn>
    : <Btn cls={pct<100?"bg-slate-700 text-slate-500":"bg-sky-600 hover:bg-sky-500 text-white"} onClick={terminer}>{bt.etat==="À clôturer"?"Mettre à jour la saisie":"Terminer la saisie"}</Btn>}
  </div>
 </div>);
}
