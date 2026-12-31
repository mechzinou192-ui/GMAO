// Suivi des OT préventifs ou correctifs : période, système, sous-système ; justifications, rattrapés, causes, pièces.
import {remplacements} from "../lib/remplacements.js";
import {libConge} from "../lib/jours.js";
import React,{useRef,useState} from "react";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {exporterXlsx} from "../excel.js";
import {Btn,Card,ExportBtn,Field,KPI,Modal,SubTabs} from "../ui/base.jsx";
import {frDate,todayStr} from "../lib/dates.js";
import {aJustifierOT,delaiMoyen,justifValable,topEquipements,datePrevue,dureeTxt,estNonRealise,lignesOT,moisBornes,tachesNonRealisees,topCauses,vuePeriode} from "../lib/suiviOT.js";
import {estOTPreventif} from "../lib/preventif.js";
import {previsionPieces} from "../lib/previsionPieces.js";
import {BLOCAGES_PIECE,CAUSES,libelleBlocage,libelleCause} from "../../../server/src/justif-core.js";

const champ="block mt-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100";
const MOIS=["Janv","Févr","Mars","Avr","Mai","Juin","Juil","Août","Sept","Oct","Nov","Déc"];
const d=(x)=>x?frDate(x):"";
const couleur=(s)=>s==="Rattrapé"?"text-emerald-400":s==="Réalisé dans l'échéance"?"text-sky-400":s.startsWith("Non")?"text-rose-400":"text-amber-400";
const justifTxt=(j)=>j?libelleCause(j)+(j.blocage?" — blocage : "+libelleBlocage(j):"")+" — "+j.com+" ("+j.par+", "+d(j.le.slice(0,10))+")":"";

// Tableau avec filtre et tri sur chaque en-tête, comme ailleurs dans l'application. `colonnes` : {h, v: valeur filtrée, r: affichage}.
// `garder` reçoit les lignes affichées, pour que l'export Excel suive les filtres.
function Table({id,titre,colonnes,lignes,cle,verte,garder}){
 const fc=useFiltres(lignes,colonnes);
 garder.current[id]=fc.lignes;
 return (<Card><h3 className="font-semibold text-slate-100 mb-2">{titre} <span className="text-slate-500">({fc.lignes.length})</span></h3>
  <EffacerFiltres f={fc}/>
  <div className="overflow-x-auto" data-testid={"table-"+id}><table className="w-full text-sm"><thead><Entetes f={fc}/></thead>
   <tbody>{fc.lignes.length===0&&<tr><td colSpan={colonnes.length} className="text-xs text-slate-500 py-3 text-center">Rien à afficher.</td></tr>}
   {fc.lignes.map(l=><tr key={cle(l)} className={"border-t border-slate-700 align-top "+(verte&&verte(l)?"bg-emerald-900/20 text-emerald-400":"")}>{colonnes.map(c=><td key={c.h} className="py-1.5 pr-3 text-xs">{c.r?c.r(l):c.v(l)}</td>)}</tr>)}</tbody>
  </table></div></Card>);
}

function Justifier({ligne,onFermer,onEnregistrer,peut,libDate="prévu le"}){
 const categorie=ligne.attentePiece||ligne.justif?.categorie==="piece"?"piece":"autre";
 const j=ligne.justif||{};
 const [f,setF]=useState({cause:j.cause||"",causeAutre:j.causeAutre||"",blocage:j.blocage||"",blocageAutre:j.blocageAutre||"",com:j.com||""});
 const complet=f.cause&&f.com.trim()&&(f.cause!=="Autre"||f.causeAutre.trim())&&(categorie!=="piece"||(f.blocage&&(f.blocage!=="Autre"||f.blocageAutre.trim())));
 const precision=(cle,label)=><Field label={label}><input aria-label={label} value={f[cle]} onChange={e=>setF({...f,[cle]:e.target.value})} className={champ+" w-full"}/></Field>;
 return (<Modal title={"Justification — "+(ligne.ot||ligne.plan+" du "+d(ligne.echeance))} onClose={onFermer}>
  <div className="text-xs text-slate-400 mb-2">{ligne.eq} — {ligne.nom} · {libDate} {d(ligne.echeance)}</div>
  {!peut(categorie)?<div className="text-sm text-amber-400">{categorie==="piece"?"Attente de pièce : cette justification est réservée à l'administrateur UO.":"Cette justification est réservée au chargé ou au responsable du système."}</div>:<>
   {categorie==="piece"&&<Field label="Où est le blocage ?"><select aria-label="Lieu du blocage" value={f.blocage} onChange={e=>setF({...f,blocage:e.target.value})} className={champ+" w-full"}><option value="">— Choisir —</option>{BLOCAGES_PIECE.map(x=><option key={x}>{x}</option>)}</select></Field>}
   {categorie==="piece"&&f.blocage==="Autre"&&precision("blocageAutre","Précisez le lieu du blocage (obligatoire)")}
   <Field label="Cause"><select aria-label="Cause" value={f.cause} onChange={e=>setF({...f,cause:e.target.value})} className={champ+" w-full"}><option value="">— Choisir —</option>{CAUSES[categorie].map(x=><option key={x}>{x}</option>)}</select></Field>
   {f.cause==="Autre"&&precision("causeAutre","Précisez la cause (obligatoire)")}
   <Field label="Commentaire de justification (obligatoire)"><textarea aria-label="Commentaire" rows={3} value={f.com} onChange={e=>setF({...f,com:e.target.value})} className={champ+" w-full"}/></Field>
   <div className="flex justify-end mt-3"><Btn disabled={!complet} onClick={()=>complet&&onEnregistrer(ligne,{categorie,cause:f.cause,com:f.com.trim(),...(f.cause==="Autre"?{causeAutre:f.causeAutre.trim()}:{}),...(categorie==="piece"?{blocage:f.blocage,...(f.blocage==="Autre"?{blocageAutre:f.blocageAutre.trim()}:{})}:{})})}>Enregistrer</Btn></div></>}
  {(j.historique||[]).length>0&&<div className="mt-3 text-xs text-slate-500">Historique : {j.historique.map((h,i)=><div key={i}>{d(h.le.slice(0,10))} — {h.par} : {libelleCause(h)} — {h.com}</div>)}</div>}
 </Modal>);
}

export function SuiviOT({inter=[],tousBts,onRemplacer,nature,unit,planning=[],bts,dis=[],pieces=[],equipements=[],treeStruct={},onOpenBT,onJustifier,peutJustifier,onValider,peutValider,user,autoValidation}){
 const [zoom,setZoom]=useState("");
 const prev=nature==="preventif";
 const [choix,setChoix]=useState({});
 const [vue,setVue]=useState("visites");
 const [mois,setMois]=useState(todayStr().slice(0,7));
 const [du,setDu]=useState(moisBornes(todayStr().slice(0,7))[0]);
 const [au,setAu]=useState(moisBornes(todayStr().slice(0,7))[1]);
 const [sys,setSys]=useState(""); const [sous,setSous]=useState(""); const [q,setQ]=useState("");
 const [tolerance,setTolerance]=useState(0);
 const [annee,setAnnee]=useState(Number(todayStr().slice(0,4))+1);
 const [aJustifier,setAJustifier]=useState(null);
 const affichees=useRef({});
 affichees.current={};

 const eqs=new Map(equipements.map(e=>[e.code,e]));
 const sysDe=(c)=>eqs.get(c)?.system||String(c).split(".")[0];
 const sousDe=(c)=>eqs.get(c)?.subCode||String(c).split(".")[2]||"";
 const nomSous=(s,c)=>{const x=(treeStruct[s]||[]).find(y=>y.code===c); return x?c+" — "+(x.nom||x.name||""):c;};
 const passe=(x)=>(!sys||sysDe(x.eq)===sys)&&(!sous||sousDe(x.eq)===sous)&&(!q||[x.eq,x.nom,x.assigne,x.ot,x.plan].some(v=>String(v||"").toLowerCase().includes(q.toLowerCase())));
 const systemes=[...new Set([...bts,...planning].map(x=>sysDe(x.eq)))].sort();
 const sousListe=sys?[...new Set([...bts,...planning].filter(x=>sysDe(x.eq)===sys).map(x=>sousDe(x.eq)))].filter(Boolean).sort():[];

 const toutes=lignesOT({nature,planning,bts,tolerance,maintenant:Date.now()}).filter(passe);
 const v=vuePeriode(toutes,{du,au});
 const b=v.bilan;
 const anciens=du?toutes.filter(l=>estNonRealise(l)&&l.echeance<du).length:0;
 // correctif : OT générés et DI créées dans la période (annulés exclus), selon les mêmes filtres
 const dansPeriode=(x)=>{const j=String(x||"").slice(0,10); return !!j&&(!du||j>=du)&&(!au||j<=au);};
 const otGeneres=bts.filter(x=>!estOTPreventif(x)&&x.etat!=="Annulé"&&dansPeriode(x.dateGeneration||datePrevue(x))&&passe({...x,ot:x.code})).length;
 const diCreees=dis.filter(x=>x.typeMaintenance!=="Préventive"&&!String(x.etat||"").startsWith("Annul")&&dansPeriode(x.dateCreation)&&passe({eq:x.eq,nom:x.nom,assigne:x.demandeur,ot:x.code})).length;
 const statutTxt=(s)=>prev?s:s.replace("Non réalisé","En retard");
 const dateRef=prev?"Prévu le":"Créé le", dateFait=prev?"Réalisé le":"Intervention le";
 const taches=tachesNonRealisees(v.prevues);
 const retards=[...v.piece,...v.autre];
 const equips=topEquipements([...retards,...v.prevues.filter(l=>l.statut==="Rattrapé")]);
 const moyen=delaiMoyen(v.prevues);
 const surveiller=prev?[]:toutes.filter(l=>!l.faitLe&&l.heures>=24&&l.heures<48);
 const ZOOMS={echeance:["Réalisés dans l'échéance",v.prevues.filter(l=>l.statut==="Réalisé dans l'échéance")],encours:["En cours",v.prevues.filter(l=>l.statut.startsWith("En cours"))],
  rattrapes:["Rattrapés dans la période",v.recuperes],retards:[prev?"Non réalisés":"En retard",retards],attente:["Attente pièce",v.piece],
  justif:["Non justifiés",v.prevues.filter(l=>aJustifierOT(l)&&!justifValable(l))],alerte:["Bientôt en retard",surveiller]};
 const voir=(k)=>()=>setZoom(zoom===k?"":k);
 const valider=(l,statut)=>{const motif=statut==="renvoyée"?window.prompt("Motif du renvoi ?"):""; if(statut==="renvoyée"&&!motif?.trim()) return;
  onValider(l,{statut,par:user,le:new Date().toISOString(),...(motif?{motif:motif.trim()}:{})});};
 const causes=topCauses(v.prevues.filter(l=>l.justif||aJustifierOT(l)));
 const prevision=prev&&vue==="pieces"?previsionPieces({planning:planning.filter(passe),bts,pieces,annee}):null;
 const periode=(du?d(du):"début")+" → "+(au?d(au):"aujourd'hui");
 const choisirMois=(m)=>{setMois(m); if(m){const [a,z]=moisBornes(m); setDu(a); setAu(z);}};

 const btnOT=(c)=>c?<Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>onOpenBT(c)}>{c}</Btn>:"Sans OT";
 const cellJustif=(l)=><div>{l.justif?<div>{justifTxt(l.justif)}
    {l.justif.validation?<div className={l.justif.validation.statut==="acceptée"?"text-emerald-400":"text-rose-400"}>Justification {l.justif.validation.statut} par {l.justif.validation.par}{l.justif.validation.motif?" : "+l.justif.validation.motif:""}</div>
    :peutValider&&onValider&&(autoValidation||l.justif.par!==user)&&<div className="flex gap-3"><button type="button" className="text-emerald-400 underline" onClick={()=>valider(l,"acceptée")}>Accepter</button><button type="button" className="text-rose-400 underline" onClick={()=>valider(l,"renvoyée")}>Renvoyer</button></div>}
   </div>:aJustifierOT(l)?<div className="text-rose-400">Non justifié</div>:l.retard>0?<div className="text-slate-500">Non exigée (retard de moins de {l.seuilJustif} j)</div>:null}
  {(aJustifierOT(l)||l.justif)&&<button type="button" className="text-sky-400 underline" onClick={()=>setAJustifier(l)}>{l.justif?"Modifier":"Justifier"}</button>}</div>;
 const COLS=[{h:"N° OT",v:l=>l.ot||"Sans OT",r:l=>btnOT(l.ot)},{h:dateRef,v:l=>d(l.echeance)},{h:dateFait,v:l=>d(l.faitLe)},{h:"Retard",v:l=>dureeTxt(l.retard)},
  {h:"Statut",v:l=>statutTxt(l.statut),r:l=><span className={"font-semibold "+couleur(l.statut)}>{statutTxt(l.statut)}</span>},{h:"Système",v:l=>sysDe(l.eq)},{h:"Équipement",v:l=>l.eq,r:l=><div>{l.eq}<div className="text-slate-400">{l.nom}</div></div>},
  prev?{h:"Plan",v:l=>l.plan,r:l=>l.plan+(l.periode?" · "+l.periode:"")}:{h:"Assigné",v:l=>l.assigne},
  {h:"Justification",v:l=>l.justif?libelleCause(l.justif):aJustifierOT(l)?"Non justifié":"",r:cellJustif}];
 const table=(id,titre,liste)=><Table key={id} id={id} titre={titre} colonnes={COLS} lignes={liste} cle={l=>l.cle} verte={l=>l.statut==="Rattrapé"} garder={affichees}/>;
 const COLS_TACHES=[{h:"N° OT",v:t=>t.ot,r:t=>btnOT(t.ot)},{h:"Prévu le",v:t=>d(t.echeance)},{h:"Équipement",v:t=>t.eq,r:t=>t.eq+" — "+t.nom},{h:"Tâche",v:t=>t.tache},{h:"Justification",v:t=>t.justif||"Non justifié"},{h:"Rattrapage",v:t=>t.regul}];
 const COLS_CAUSES=[{h:"Cause",v:c=>c.cause},{h:"Nombre",v:c=>c.n},{h:"Part",v:c=>c.part+" %",r:c=><div className="flex items-center gap-2"><span>{c.part} %</span><div className="h-2 rounded bg-rose-500" style={{width:c.part*2}}/></div>}];
 const TYPE={h:"Type",v:l=>l.type};
 const COLS_BESOIN=[{h:"Article",v:l=>l.code+" "+l.article},TYPE,...MOIS.map((m,i)=>({h:m,v:l=>l.mois[i]||""})),{h:"Total",v:l=>l.total},{h:"Stock",v:l=>l.stock},{h:"À approvisionner",v:l=>l.manque,r:l=><b>{l.manque}</b>}];
 const COLS_ECARTS=[{h:"Plan",v:e=>e.plan},{h:"Équipement",v:e=>e.eq},{h:"Article",v:e=>e.code+" "+e.article},TYPE,{h:"Prévu / visite",v:e=>e.prevu},{h:"Réel / visite",v:e=>e.reel},{h:"Écart",v:e=>e.ecart}];
 const exporter=()=>{
  const cols=[{h:"N° OT"},{h:"Plan"},{h:dateRef,t:"date"},{h:dateFait,t:"date"},{h:"Jours de retard",t:"num"},{h:"Statut"},{h:"Code équipement"},{h:"Équipement"},{h:"Assigné"},{h:"Cause"},{h:"Lieu du blocage"},{h:"Justification",max:60},{h:"Justifié par"}];
  const f=(nom,id,liste)=>({nom,titre:nom+" — "+unit+" — "+periode,colonnes:cols,lignes:(affichees.current[id]||liste).map(l=>[l.ot,l.plan,l.echeance,l.faitLe,l.retard,statutTxt(l.statut),l.eq,l.nom,l.assigne,libelleCause(l.justif),libelleBlocage(l.justif),l.justif?.com||"",l.justif?.par||""])});
  return exporterXlsx({fichier:"Suivi_OT_"+(prev?"preventifs":"correctifs"),feuilles:[
   {nom:"Bilan",titre:"Bilan — "+unit+" — "+periode,colonnes:[{h:"Indicateur",max:50},{h:"Valeur",t:"num"}],lignes:[...(prev?[["OT planifiés",b.planifies]]:[["OT générés",otGeneres],["DI créées",diCreees]]),["Réalisés dans l'échéance",b.aTemps],["En cours",b.enCours],[prev?"Rattrapés (parmi les planifiés)":"Rattrapés (parmi les prévus)",b.recuperesPrevus],[statutTxt("Non réalisé")+" — attente pièce",b.piece],[statutTxt("Non réalisé")+" — autre cause",b.autre],["Taux d'indisponibilité des pièces (%)",b.tauxPiece??""],["Non justifiés",b.sansJustif]]},
   f("Tous les OT","visites",v.prevues),f("Attente pièce","piece",v.piece),f("Autres causes","autre",v.autre),f("Rattrapés","recuperes",v.recuperes),f("Rattrapés hors période","hors",v.rattrapesHors),
   ...(prev?[{nom:"Tâches non réalisées",titre:"Tâches non réalisées — "+periode,colonnes:[{h:"N° OT"},{h:"Prévu le",t:"date"},{h:"Équipement"},{h:"Tâche",max:50},{h:"Justification",max:60},{h:"Rattrapage",max:50}],lignes:(affichees.current.taches||taches).map(t=>[t.ot,t.echeance,t.eq,t.tache,t.justif,t.regul])}]:[]),
   {nom:"Top causes",titre:"Top causes — "+periode,colonnes:[{h:"Cause",max:60},{h:"Nombre",t:"num"},{h:"Part (%)",t:"num"}],lignes:(affichees.current.causes||causes).map(c=>[c.cause,c.n,c.part])}]});
 };
 const exporterPieces=()=>exporterXlsx({fichier:"Prevision_pieces_"+annee,feuilles:[
  {nom:"Besoin mensuel",titre:"Besoin préventif "+annee+" — "+unit,colonnes:[{h:"Code"},{h:"Article",max:40},{h:"Type"},...MOIS.map(m=>({h:m,t:"num"})),{h:"Total",t:"num"},{h:"Stock",t:"num"},{h:"À approvisionner",t:"num"}],lignes:(affichees.current.besoin||prevision.lignes).map(l=>[l.code,l.article,l.type,...l.mois,l.total,l.stock,l.manque])},
  {nom:"Écarts avec les plans",titre:"Écarts plan / consommation réelle",colonnes:[{h:"Plan"},{h:"Équipement"},{h:"Code article"},{h:"Article",max:40},{h:"Type"},{h:"Prévu par visite",t:"num"},{h:"Réel par visite",t:"num"},{h:"Visites observées",t:"num"},{h:"Écart",max:50}],lignes:(affichees.current.ecarts||prevision.ecarts).map(e=>[e.plan,e.eq,e.code,e.article,e.type,e.prevu,e.reel,e.visites,e.ecart])}]});

 const absents=prev?remplacements({bts:bts.filter(x=>passe({...x,ot:x.code})),tous:tousBts||bts,inter,sysDe,aujourdhui:todayStr()}):[];
 const choisiDe=(a)=>a.candidats.find(c=>c.nom===choix[a.cle])||a.candidats[0];
 const propose=(a)=>a.candidats[0]?a.candidats[0].nom+" ("+a.candidats[0].charge+" OT à faire)":"Aucun disponible";
 const COLS_ABSENTS=[{h:"N° OT",v:a=>a.ot,r:a=>btnOT(a.ot)},{h:"Prévu le",v:a=>d(a.echeance)},{h:"Équipement",v:a=>a.eq,r:a=><div>{a.eq}<div className="text-slate-400">{a.nom}</div></div>},
  {h:"Intervenant en congé",v:a=>a.absent},{h:"Congé",v:a=>libConge(a.conge)},{h:"Remplaçant proposé",v:propose},
  ...(onRemplacer?[{h:"Remplacer par",v:a=>choisiDe(a)?.nom||"",r:a=>a.candidats.length?<div className="flex gap-1 items-center">
    <select aria-label={"Remplaçant de "+a.absent+" sur "+a.ot} value={choisiDe(a).nom} onChange={e=>setChoix({...choix,[a.cle]:e.target.value})} className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs">
     {a.candidats.map(c=><option key={c.nom} value={c.nom}>{c.nom} — {c.charge} OT</option>)}</select>
    <Btn cls="bg-emerald-600 hover:bg-emerald-500 text-white text-xs" onClick={()=>onRemplacer(a.ot,a.absent,choisiDe(a).nom)}>Remplacer</Btn></div>:"—"}]:[])];
 const onglets=[...(prev?[["conges","Intervenants en congé ("+absents.length+")"]]:[]),["visites","Tous les OT"],["nonfaits",prev?"Non réalisés":"Retards"],["recuperes","Rattrapés"],...(prev?[["taches","Tâches non réalisées"]]:[]),["causes","Top causes"],...(prev?[["pieces","Prévision des pièces"]]:[])];
 return (<div className="space-y-4" data-testid={"suivi-"+nature}>
  <Card><div className="flex flex-wrap items-end gap-3">
   <label className="text-xs text-slate-400">Mois<input type="month" value={mois} onChange={e=>choisirMois(e.target.value)} className={champ}/></label>
   <label className="text-xs text-slate-400">Du<input type="date" value={du} onChange={e=>{setMois("");setDu(e.target.value);}} className={champ}/></label>
   <label className="text-xs text-slate-400">au<input type="date" value={au} onChange={e=>{setMois("");setAu(e.target.value);}} className={champ}/></label>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>{setMois("");setDu(todayStr());setAu(todayStr());}}>Aujourd'hui</Btn>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>{setMois("");setDu("");setAu("");}}>Tout</Btn>
   <label className="text-xs text-slate-400">Système<select value={sys} onChange={e=>{setSys(e.target.value);setSous("");}} className={champ}><option value="">Tous</option>{systemes.map(s=><option key={s}>{s}</option>)}</select></label>
   <label className="text-xs text-slate-400">Sous-système<select value={sous} disabled={!sys} onChange={e=>setSous(e.target.value)} className={champ}><option value="">Tous</option>{sousListe.map(s=><option key={s} value={s}>{nomSous(sys,s)}</option>)}</select></label>
   <label className="text-xs text-slate-400">Recherche<input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="OT, équipement, intervenant" className={champ}/></label>
   <label className="text-xs text-slate-400">Tolérance<select value={tolerance} onChange={e=>setTolerance(Number(e.target.value))} className={champ}>{[0,1,3,7,15].map(n=><option key={n} value={n}>{n} j</option>)}</select></label>
   <ExportBtn onClick={exporter}/>
  </div></Card>
  <KPI items={[...(prev?[["OT planifiés",b.planifies,"text-slate-300"]]:[["OT générés",otGeneres,"text-slate-300"],["DI créées",diCreees,"text-slate-300"]]),["Réalisés dans l'échéance",b.aTemps,"text-sky-400",voir("echeance")],["En cours",b.enCours,"text-slate-300",voir("encours")],["Rattrapés dans la période",v.recuperes.length,"text-emerald-400",voir("rattrapes")],[prev?"Non réalisés":"En retard",b.nonRealises,"text-rose-400",voir("retards")],
   ["Dont attente pièce",b.piece,"text-amber-400",voir("attente")],["Indisponibilité pièces",b.tauxPiece===null?"—":b.tauxPiece+" %","text-amber-400"],["Non justifiés",b.sansJustif,"text-rose-400",voir("justif")],...(prev?[]:[["Délai moyen d'intervention",moyen===null?"—":moyen<48?moyen+" h":(moyen/24).toFixed(1)+" j","text-sky-400"]])]}/>
   {surveiller.length>0&&<button type="button" className="text-sm text-amber-400 underline" onClick={voir("alerte")}>⚠ {surveiller.length} OT sans intervention depuis plus de 24 h : bientôt en retard</button>}
   {zoom&&table("zoom",ZOOMS[zoom][0],ZOOMS[zoom][1])}
  {anciens>0&&<div className="text-sm text-amber-400">⚠ {anciens} OT {prev?"non réalisé(s)":"en retard"} avant le {d(du)} : cliquez sur « Tout » pour les voir.</div>}
  {vue==="causes"&&<Table id="equip" titre="Top équipements en retard" colonnes={[{h:"Équipement",v:x=>x.eq},{h:"Nombre",v:x=>x.n}]} lignes={equips} cle={x=>x.eq} garder={affichees}/>}
   <SubTabs value={vue} onChange={setVue} items={onglets}/>
  {vue==="conges"&&<><div className="text-xs text-slate-400">Tous les OT préventifs non clôturés dont un intervenant est en congé (la période choisie en haut ne s'applique pas). Cliquez sur le N° OT pour ouvrir l'OT.</div>
   <Table key="conges" id="conges" titre="Intervenants en congé à remplacer" colonnes={COLS_ABSENTS} lignes={absents} cle={a=>a.cle} garder={affichees}/></>}
  {vue==="visites"&&table("visites",prev?"OT prévus dans la période":"OT créés dans la période",v.prevues)}
  {vue==="nonfaits"&&<>{table("piece","En attente de pièce — justifiés par l'administrateur UO",v.piece)}{table("autre","Autres causes — justifiés par le chargé",v.autre)}</>}
  {vue==="recuperes"&&<>{table("recuperes","Réalisés en retard, rattrapés dans la période",v.recuperes)}{table("hors","Réalisés en retard, rattrapés hors période",v.rattrapesHors)}</>}
  {vue==="taches"&&<Table key="taches" id="taches" titre="Tâches non réalisées" colonnes={COLS_TACHES} lignes={taches} cle={t=>t.cle} verte={t=>t.recupere} garder={affichees}/>}
  {vue==="causes"&&<Table key="causes" id="causes" titre={prev?"Top causes de non-réalisation":"Top causes de retard"} colonnes={COLS_CAUSES} lignes={causes} cle={c=>c.cause} garder={affichees}/>}
  {prevision&&<>
   <Card><div className="flex flex-wrap items-end gap-3">
    <label className="text-xs text-slate-400">Année à préparer<input type="number" value={annee} onChange={e=>setAnnee(Number(e.target.value))} className={champ}/></label>
    <ExportBtn onClick={exporterPieces}/>
    <div className="text-xs text-slate-500">Historique disponible : {prevision.moisHistorique} mois avec des OT clôturés. {prevision.moisHistorique<12&&"Moins d'un an : prévision provisoire. "}{prevision.sansHistorique} plan(s) sans historique (quantités du plan). {prevision.compteur} plan(s) au compteur non compris.</div>
   </div></Card>
   <Table key="besoin" id="besoin" titre={"Besoin mensuel en pièces, consommables et outillage — "+annee} colonnes={COLS_BESOIN} lignes={prevision.lignes} cle={l=>l.code} garder={affichees}/>
   <Table key="ecarts" id="ecarts" titre="Écarts entre les plans et la consommation réelle" colonnes={COLS_ECARTS} lignes={prevision.ecarts} cle={e=>e.plan+"|"+e.code} garder={affichees}/>
  </>}
  {aJustifier&&<Justifier libDate={prev?"prévu le":"créé le"} ligne={aJustifier} peut={peutJustifier} onFermer={()=>setAJustifier(null)} onEnregistrer={(l,j)=>{onJustifier(l,j);setAJustifier(null);}}/>}
 </div>);
}
