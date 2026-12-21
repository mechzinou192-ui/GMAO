// Arborescence technique, appareils de mesure, contrôles réglementaires, organismes.
import React,{useState} from "react";
import {ORG_DOM} from "../constantes.js";
import {MAX_ETIQUETTES,imprimerEtiquettesQr} from "../etiquettes.js";
import {noeudsSelectionnables} from "../lib/arbre.js";
import {exporterXlsx} from "../excel.js";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {MAX_FICHIERS_PAR_CERTIFICAT,PERIODICITES,RESULTATS,dateFr,dateValide,infoEtat,nouvelUuid,tailleFr} from "../lib/controles.js";
import {api} from "../api.js";
import {UNIT_ABBR} from "../lib/unites.js";
import {codeSysteme,codeSousSysteme,champsNoeud,nomComposeNoeud} from "../lib/arbre.js";
import {enfantsDe,cleNiveauProfondeur,libelleProfondeur,prochainCodeEnfant} from "../../../server/src/arbre-core.js";
import {CLES_NIVEAUX_DI,libelleNiveau} from "../../../server/src/profils-core.js";
import {Btn,Card,ExportBtn,Field,Inp,SubTabs,fmtFourn} from "../ui/base.jsx";
import {I} from "../ui/icones.jsx";

// Feuilles d'export « Sous-sous-équipements », « Niveau 6 », « Niveau 7 »… : une feuille par profondeur rencontrée (rien si vide)
function feuillesProfondes(eqs,unit){
 const parProf=new Map();
 const descendre=(e,liste,ancetres)=>liste.forEach(n=>{
  const prof=ancetres.length+1;
  if(prof>=2){ if(!parProf.has(prof)) parProf.set(prof,[]); parProf.get(prof).push([e.code,ancetres[ancetres.length-1].code,ancetres[ancetres.length-1].nom,n.code,n.nom,fmtFourn(n.fournisseurs)]); }
  descendre(e,enfantsDe(n),[...ancetres,n]);
 });
 eqs.forEach(e=>descendre(e,e.sousEquip||[],[]));
 return [...parProf.keys()].sort((a,b)=>a-b).map(prof=>{const lib=libelleProfondeur(prof); return {nom:prof===2?"Sous-sous-équipements":lib,titre:"Arborescence Technique — "+lib+" (Unité "+unit+")",
  colonnes:[{h:"Code équipement"},{h:"Code parent"},{h:"Parent"},{h:"Code "+lib.toLowerCase()},{h:"Désignation"},{h:"Fournisseur(s)"}],lignes:parProf.get(prof)};});
}

export function Arbo({onSupprimerEquip,onSupprimerSousEquip,onSupprimerMesure,onSupprimerCtrl,onSupprimerOrg,mode="arbo",unit,equipements,systemsList,treeStruct,onAddEquip,onCreateDI,onOpenEquip,onEditSystem,onEditSubSystem,onAddSystem,onAddSubSystem,onAddSousEquip,onOpenSousEquip,onRemoveSousEquip,onOpenSousSous,onOpenNoeud,niveauxDI=CLES_NIVEAUX_DI,mesureList,onAddMesure,onEditMesure,ctrlList,onAddCtrl,onEditCtrl,organismes,onAddOrg,onEditOrg}){
 const [openSys,setOpenSys]=useState(null);
 const [openSub,setOpenSub]=useState(null);
 const [openEq,setOpenEq]=useState(null);
 const [openN,setOpenN]=useState({});   // nœuds ouverts sous un équipement (clé « code équipement|code nœud »), profondeur illimitée
 const setOpenSe=()=>setOpenN({});
 const basculer=(k)=>setOpenN(o=>({...o,[k]:!o[k]}));
 const libNiv=(niv,prof)=>prof>=3?libelleProfondeur(prof):libelleNiveau(niv);
 // ouvre la fiche d'un nœud : sous-équipement (profondeur 1) ou nœud plus profond
 const ouvrirNoeud=(e,chemin)=>{
  if(chemin.length===1) return onOpenSousEquip(e,chemin[0]);
  if(onOpenNoeud) return onOpenNoeud(e,chemin);
  if(onOpenSousSous&&chemin.length===2) onOpenSousSous(e,chemin[0],chemin[1]);
 };
 const supprimerNoeud=(e,chemin)=>{const se=chemin[0]; if(onSupprimerSousEquip) onSupprimerSousEquip(e,se); else if(onRemoveSousEquip) onRemoveSousEquip(e.code,se.code);};
 // lignes récursives : chaque nœud s'ouvre sur ses propres enfants, sans limite de profondeur
 const lignesNoeuds=(e,liste,ancetres)=>liste.map(n=>{
  const chemin=[...ancetres,n]; const prof=chemin.length; const k=e.code+"|"+n.code; const ouvert=!!openN[k]; const enf=enfantsDe(n);
  return <li key={n.code} className="text-xs text-slate-500 py-0.5"><div onContextMenu={ev=>menu(ev,{niveau:cleNiveauProfondeur(prof),equip:e,chemin})} className="flex justify-between items-center group">
   <button className="text-slate-500 hover:text-sky-400" title="Niveau suivant" aria-label={"Ouvrir "+n.code} aria-expanded={ouvert} onClick={()=>basculer(k)}>{fleche(ouvert)}</button>
   <span className="flex-1 cursor-pointer hover:text-sky-400" onClick={()=>ouvrirNoeud(e,chemin)}><span className="text-slate-400">{n.code}</span> — {n.nom}</span>
   {enf.length>0 && <span className="text-slate-600 mr-1">{enf.length} {prof===1?"sous-sous-équip.":"sous-niveau"+(enf.length>1?"x":"")}</span>}
   {prof===1&&(onSupprimerSousEquip||onRemoveSousEquip)&&<button className="opacity-0 group-hover:opacity-100 text-slate-600 hover:text-rose-400 px-1" title="Retirer" aria-label={"Supprimer "+n.code} onClick={ev=>{ev.stopPropagation();supprimerNoeud(e,chemin);}}>{I.x}</button>}
  </div>
  {ouvert && <ul className="pl-4 border-l border-slate-800 ml-2">{lignesNoeuds(e,enf,chemin)}
   {enf.length===0 && <li className="py-0.5 pl-4 text-slate-700">{prof===1?"Aucun sous-sous-équipement (à ajouter depuis la fiche du sous-équipement).":"Aucun sous-niveau (à ajouter depuis la fiche de ce nœud)."}</li>}</ul>}
  </li>;});
 const diOk=(niv)=>!!onCreateDI&&niveauxDI.includes(niv);
 // menu contextuel (clic droit) d'un nœud : DI au niveau du nœud si le profil le permet
 const menu=(ev,c)=>{ev.preventDefault();ev.stopPropagation();setCtx({x:ev.clientX,y:ev.clientY,...c});};
 const fleche=(ouvert)=><span className="inline-block w-4 text-center text-slate-500">{ouvert?"▾":"▸"}</span>;
 const [tab,setTab]=useState(mode==="arbo"?"arbo":"mesure");
 const [ctx,setCtx]=useState(null);
 // Étiquettes QR de TOUS les nœuds (système, sous-système, équipement, sous-équipement, sous-sous-équipement), ou de la branche ouverte
 const etiquettes=()=>{
  const si=openSub?parseInt(String(openSub).split("-").pop(),10):-1;
  const sub=openSys&&si>=0?((treeStruct[openSys]||[])[si]||null):null;
  const l=noeudsSelectionnables({equipements:equipements.filter(e=>e.unit===unit),systemsList,treeStruct,unit})
   .filter(n=>(!openSys||n.sys===openSys)&&(!sub||n.sub===sub.code))
   .map(n=>({code:n.code,nom:n.nom,emplacement:n.emplacement,niveau:libelleNiveau(n.niveau)}));
  if(!l.length) return;
  if(l.length>MAX_ETIQUETTES && !window.confirm(l.length+" nœuds : seules les "+MAX_ETIQUETTES+" premières étiquettes seront imprimées. Ouvrez un système ou un sous-système pour réduire la liste. Continuer ?")) return;
  imprimerEtiquettesQr(l,{type:"eq",titre:"Étiquettes arborescence — scanner pour déclarer une anomalie"});
 };
 // filtres d'en-tête des trois tableaux de matériel ; export et étiquettes suivent les lignes affichées
 const fMes=useFiltres(mesureList,[{h:"Code",v:m=>m.code},{h:"Désignation",v:m=>m.nom},{h:"Dernier étalonnage",v:m=>m.etalonnage},{h:"Prochain étalonnage",v:m=>m.prochainControle||m.peremption},{h:"Organisme vérificateur",v:m=>m.organisme},{h:"État",v:m=>infoEtat(m.statut).c}]);
 const fCtrl=useFiltres(ctrlList,[{h:"Code",v:c=>c.code},{h:"Équipement",v:c=>c.nom},{h:"Organisme de contrôle",v:c=>c.organisme},{h:"Périodicité légale",v:c=>c.periodicite},{h:"Prochain contrôle",v:c=>c.prochainControle?dateFr(c.prochainControle):""},{h:"État",v:c=>infoEtat(c.statut).c}]);
 const fOrg=useFiltres(organismes,[{h:"Code",v:o=>o.code},{h:"Organisme",v:o=>o.nom},{h:"Domaines",v:o=>o.domaines||[]},{h:"Contact",v:o=>o.contact},{h:"Téléphone",v:o=>o.tel},{h:"Email",v:o=>o.email}]);
 // Étiquettes QR du matériel : appareils de mesure ou contrôles réglementaires (onglet affiché)
 const etiquettesMat=()=>{
  const l=(tab==="ctrl"?fCtrl:fMes).lignes.map(m=>({code:m.code,nom:m.nom,niveau:tab==="ctrl"?"Contrôle réglementaire":"Appareil de mesure"}));
  if(!l.length) return;
  imprimerEtiquettesQr(l,{type:"mat",titre:"Étiquettes matériel — scanner pour ouvrir la fiche",pied:"Scanner = ouvrir la fiche"});
 };
 const exportArbo=()=>{
  if(tab==="mesure") return exporterXlsx({fichier:"Appareils_de_Mesure",feuilles:[{nom:"Appareils de mesure",titre:"Appareils de Mesure & Métrologie",
   colonnes:[{h:"Code"},{h:"Désignation"},{h:"Dernier étalonnage",t:"date"},{h:"Prochain étalonnage",t:"date"},{h:"Périodicité"},{h:"Organisme vérificateur"},{h:"État"}],
   lignes:fMes.lignes.map(m=>[m.code,m.nom,m.etalonnage,m.prochainControle||m.peremption,m.periodicite||"",m.organisme,infoEtat(m.statut).c])}]});
  if(tab==="org") return exporterXlsx({fichier:"Organismes",feuilles:[{nom:"Organismes",titre:"Organismes de contrôle et d'étalonnage",
   colonnes:[{h:"Code"},{h:"Organisme"},{h:"Domaines"},{h:"Contact"},{h:"Téléphone"},{h:"Email"}],
   lignes:fOrg.lignes.map(o=>[o.code,o.nom,(o.domaines||[]).join(" / "),o.contact||"",o.tel||"",o.email||""])}]});
  if(tab==="ctrl") return exporterXlsx({fichier:"Controles_Reglementaires",feuilles:[{nom:"Contrôles réglementaires",titre:"Équipements soumis au Contrôle Réglementaire",
   colonnes:[{h:"Code"},{h:"Équipement"},{h:"Organisme de contrôle"},{h:"Périodicité légale"},{h:"Dernier contrôle",t:"date"},{h:"Prochain contrôle",t:"date"},{h:"État"}],
   lignes:fCtrl.lignes.map(c=>[c.code,c.nom,c.organisme,c.periodicite,c.dernierControle||"",c.prochainControle||"",infoEtat(c.statut).c])}]});
  const eqs=equipements.filter(e=>e.unit===unit&&e.system!=="MESURE"&&e.system!=="CTRL");
  const nomSys=(c)=>{const x=systemsList.find(y=>y[0]===c);return c+(x?" — "+x[1]:"");};
  const nomSub=(sys,c)=>{const x=(treeStruct[sys]||[]).find(y=>y.code===c);return c+(x?" — "+x.sub:"");};
  return exporterXlsx({fichier:"Arborescence_Technique_"+unit,feuilles:[
   {nom:"Équipements",titre:"Arborescence Technique — Équipements (Unité "+unit+")",
    colonnes:[{h:"Système"},{h:"Sous-système"},{h:"Code équipement"},{h:"Désignation"},{h:"Emplacement"},{h:"Constructeur"},{h:"Contact constructeur"},{h:"Fournisseur(s)"},{h:"Prix (DA)",t:"num"},{h:"Sous-équipements",t:"num"}],
    lignes:eqs.map(e=>[nomSys(e.system),nomSub(e.system,e.subCode),e.code,e.nom,e.emplacement||"",(e.constructeur||{}).nom||"",[(e.constructeur||{}).contact,(e.constructeur||{}).tel,(e.constructeur||{}).email].filter(Boolean).join("\n"),fmtFourn(e.fournisseurs),e.prix||0,(e.sousEquip||[]).length])},
   {nom:"Sous-équipements",titre:"Arborescence Technique — Sous-équipements (Unité "+unit+")",
    colonnes:[{h:"Code équipement"},{h:"Équipement"},{h:"Code sous-équipement"},{h:"Désignation"},{h:"Fournisseur(s)"}],
    lignes:eqs.flatMap(e=>(e.sousEquip||[]).map(se=>[e.code,e.nom,se.code,se.nom,fmtFourn(se.fournisseurs)]))},
   ...feuillesProfondes(eqs,unit)]});
 };
 return (<div className="space-y-4">
  {mode!=="arbo" && <SubTabs value={tab} onChange={setTab} items={[["mesure","Appareils de mesure"],["ctrl","Contrôles réglementaires"],["org","Organismes"]]}/>}
  <div className="flex flex-wrap gap-2 justify-end">
   {tab==="arbo" && onAddSystem && <Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={onAddSystem}><span className="flex items-center gap-1">{I.plus} Ajouter un système</span></Btn>}
   {tab==="mesure" && <Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={onAddMesure}><span className="flex items-center gap-1">{I.plus} Ajouter un appareil</span></Btn>}
   {tab==="org" && <Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={onAddOrg}><span className="flex items-center gap-1">{I.plus} Ajouter un organisme</span></Btn>}
   {tab==="ctrl" && <Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={onAddCtrl}><span className="flex items-center gap-1">{I.plus} Ajouter un contrôle</span></Btn>}
   {tab==="arbo" && <Btn cls="bg-slate-700 hover:bg-slate-600 text-slate-100" onClick={etiquettes}>🏷 Étiquettes QR</Btn>}
   {(tab==="mesure"||tab==="ctrl") && <Btn cls="bg-slate-700 hover:bg-slate-600 text-slate-100" onClick={etiquettesMat}>🏷 Étiquettes QR</Btn>}
   <ExportBtn onClick={exportArbo}/>
  </div>

  {tab==="arbo" && <Card>
   <div className="text-xs text-slate-500 mb-2">Code = SYSTÈME.UNITÉ.SOUS-SYSTÈME.N° — ex : CFA.{UNIT_ABBR[unit]}.SLT.01 — clic gauche sur un équipement = fiche (voir/modifier), clic droit sur un nœud (système, sous-système, équipement, sous-équipement, sous-sous-équipement) = créer une DI à ce niveau, ▸ = ouvrir le niveau suivant, ✕ = supprimer (si créé par erreur)</div>
   <div className="space-y-1">
    {systemsList.filter(([c])=>c!=="MESURE"&&c!=="CTRL").map(([code,nom])=>{
     const subs=treeStruct[code]||[];
     const isOpen=openSys===code;
     return (<div key={code}>
      <div className="w-full flex justify-between items-center py-2 px-2 hover:bg-slate-700/40 rounded-lg" onContextMenu={ev=>menu(ev,{niveau:"systeme",sys:code,code:codeSysteme(code,unit),nom})}>
       <button onClick={()=>{setOpenSys(isOpen?null:code);setOpenSub(null);setOpenEq(null);setOpenSe(null);}} className="flex-1 text-left" aria-expanded={isOpen}>
        {fleche(isOpen)}<span className="font-medium text-slate-100">{code} <span className="text-xs text-slate-400 font-normal">— {nom}</span></span>
       </button>
       <span className="text-xs text-slate-500 mr-2">{subs.length} sous-systèmes</span>
       {onEditSystem && <button className="text-xs text-slate-400 hover:text-sky-400 mr-2" onClick={()=>onEditSystem(code,nom)} title="Modifier ou supprimer le système (super administrateur)" aria-label={"Modifier le système "+code}>✎</button>}
       {onAddSubSystem&&<Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={()=>onAddSubSystem(code)}>+ Sous-système</Btn>}
      </div>
      {isOpen && <div className="pl-4 border-l border-slate-700 ml-2 space-y-1">
       {subs.length===0 && <div className="text-xs text-slate-600 py-1">Aucun sous-système. Utilisez "+ Sous-système" ci-dessus.</div>}
       {subs.map((s,si)=>{
        const subKey=code+"-"+si; const subOpen=openSub===subKey;
        const eqs=equipements.filter(e=>e.system===code && e.subCode===s.code && e.unit===unit);
        return (<div key={subKey}>
         <div className="w-full flex justify-between items-center py-1.5 px-2 hover:bg-slate-700/30 rounded text-sm" onContextMenu={ev=>menu(ev,{niveau:"sousSysteme",sys:code,sub:s.code,code:codeSousSysteme(code,unit,s.code),nom:nom+" — "+s.sub})}>
          <button onClick={()=>{setOpenSub(subOpen?null:subKey);setOpenEq(null);setOpenSe(null);}} className="flex-1 text-left" aria-expanded={subOpen}>
           {fleche(subOpen)}<span className="text-slate-200">{s.sub} <span className="text-xs text-slate-500">({code}.{UNIT_ABBR[unit]}.{s.code})</span></span>
          </button>
          <span className="text-xs text-slate-500 mr-2">{eqs.length} équip.</span>
          {onEditSubSystem&&<button className="text-xs text-slate-400 hover:text-sky-400 mr-2" onClick={()=>onEditSubSystem(code,s.code,s.sub)} title="Modifier le nom du sous-système">✎</button>}
         </div>
         {subOpen && <div className="pl-4 border-l border-slate-800 ml-2">
          <ul>{eqs.map(e=>{
           const eqOpen=openEq===e.code; const sousList=e.sousEquip||[];
           return <li key={e.code} className="py-0.5">
            <div className="flex items-center text-xs text-slate-400" onContextMenu={ev=>menu(ev,{niveau:"equipement",equip:e})}>
             <button className="text-slate-500 hover:text-sky-400" title="Sous-équipements" aria-label={"Ouvrir "+e.code} aria-expanded={eqOpen} onClick={()=>{setOpenEq(eqOpen?null:e.code);}}>{fleche(eqOpen)}</button>
             <span onClick={()=>onOpenEquip(e)} className="flex-1 py-1 cursor-pointer hover:text-sky-400"><span className="text-slate-300">{e.code}</span> — {e.nom}</span>
             {sousList.length>0 && <span className="text-slate-600 mr-1">{sousList.length} sous-équip.</span>}
             {onSupprimerEquip && <button className="text-slate-600 hover:text-rose-400 px-1" title="Supprimer cet équipement (créé par erreur)" aria-label={"Supprimer "+e.code} onClick={()=>onSupprimerEquip(e)}>{I.x}</button>}
            </div>
            {eqOpen && <div className="pl-4 border-l border-slate-800 ml-2">
             <ul>{lignesNoeuds(e,sousList,[])}
             {sousList.length===0 && <li className="text-xs text-slate-700 py-0.5">Aucun sous-équipement.</li>}
             </ul>
             {onAddSousEquip&&<Btn cls="bg-slate-700 hover:bg-slate-600 text-xs mt-1" onClick={()=>onAddSousEquip(e)}>+ Ajouter un sous-équipement</Btn>}
            </div>}
           </li>;})}
          {eqs.length===0 && <li className="text-xs text-slate-600 py-1">Aucun équipement pour cette unité.</li>}
          </ul>
          {onAddEquip&&<Btn cls="bg-slate-700 hover:bg-slate-600 text-xs mt-1" onClick={()=>onAddEquip(code,s.code,s.sub)}>+ Ajouter un équipement</Btn>}
         </div>}
        </div>);
       })}
      </div>}
     </div>);
    })}
   </div>
  </Card>}

  {tab==="mesure" && <Card>
   <h2 className="font-semibold text-slate-100 mb-2">Appareils de Mesure & Métrologie</h2>
   <div className="text-xs text-slate-500 mb-2">Cliquez sur une ligne pour voir/modifier sa fiche.</div>
   <EffacerFiltres f={fMes}/>
   <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead><Entetes f={fMes} actions/></thead>
    <tbody>{fMes.lignes.map(m=>{const s=infoEtat(m.statut);return(<tr key={m.code} onClick={()=>onEditMesure(m)} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/30">
     <td className="py-1.5">{m.code}</td><td>{m.nom}</td><td className="text-xs text-slate-400">{m.etalonnage}</td>
     <td className="text-xs text-slate-400">{m.prochainControle||m.peremption}</td><td className="text-xs text-slate-400">{m.organisme}</td>
     <td><span className={"px-2 py-0.5 rounded-full text-xs "+s.cl}>{s.c}</span>{m.forcage&&<span className="ml-1 text-amber-400 text-xs" title={"État forcé par le super administrateur : "+m.forcage.motif} data-testid="marqueur-force">⚑</span>}</td>
     {onSupprimerMesure && <td className="text-right"><button type="button" aria-label={"Supprimer "+m.code} title="Supprimer (erreur de saisie)" className="text-rose-400 hover:text-rose-300 px-2 text-xs" onClick={(ev)=>{ev.stopPropagation();onSupprimerMesure(m);}}>✕ Supprimer</button></td>}
    </tr>);})}</tbody>
   </table></div>
  </Card>}

  {tab==="ctrl" && <Card>
   <h2 className="font-semibold text-slate-100 mb-2">Équipements soumis au Contrôle Réglementaire</h2>
   <div className="text-xs text-slate-500 mb-2">Cliquez sur une ligne pour voir/modifier sa fiche.</div>
   <EffacerFiltres f={fCtrl}/>
   <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead><Entetes f={fCtrl} actions/></thead>
    <tbody>{fCtrl.lignes.map(c=><tr key={c.code} onClick={()=>onEditCtrl(c)} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/30">
     <td className="py-1.5">{c.code}</td><td>{c.nom}</td><td className="text-xs text-slate-400">{c.organisme}</td>
     <td className="text-xs text-slate-400">{c.periodicite}</td>
     <td className="text-xs text-slate-400">{dateFr(c.prochainControle)}</td>
     <td><span className={"px-2 py-0.5 rounded-full text-xs "+infoEtat(c.statut).cl}>{infoEtat(c.statut).c}</span>{c.forcage&&<span className="ml-1 text-amber-400 text-xs" title={"État forcé par le super administrateur : "+c.forcage.motif} data-testid="marqueur-force">⚑</span>}</td>
     {onSupprimerCtrl && <td className="text-right"><button type="button" aria-label={"Supprimer "+c.code} title="Supprimer (erreur de saisie)" className="text-rose-400 hover:text-rose-300 px-2 text-xs" onClick={(ev)=>{ev.stopPropagation();onSupprimerCtrl(c);}}>✕ Supprimer</button></td>}
    </tr>)}</tbody>
   </table></div>
  </Card>}

  {tab==="org" && <Card>
   <h2 className="font-semibold text-slate-100 mb-2">Organismes de contrôle et d'étalonnage</h2>
   <div className="text-xs text-slate-500 mb-2">Ces organismes sont proposés dans les fiches « Appareils de Mesure » (étalonnage) et « Contrôles Réglementaires ». Cliquez sur une ligne pour la modifier.</div>
   <EffacerFiltres f={fOrg}/>
   <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead><Entetes f={fOrg} actions/></thead>
    <tbody>{fOrg.lignes.map(o=><tr key={o.code} onClick={()=>onEditOrg(o)} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/30">
     <td className="py-1.5">{o.code}</td><td className="font-medium">{o.nom}</td>
     <td>{(o.domaines||[]).map(d=><span key={d} className="mr-1 px-2 py-0.5 rounded-full text-xs bg-slate-700 text-slate-200">{d}</span>)}</td>
     <td className="text-xs text-slate-400">{o.contact||"—"}</td><td className="text-xs text-slate-400">{o.tel||"—"}</td><td className="text-xs text-slate-400">{o.email||"—"}</td>
     {onSupprimerOrg && <td className="text-right"><button type="button" aria-label={"Supprimer "+o.code} title="Supprimer (erreur de saisie)" className="text-rose-400 hover:text-rose-300 px-2 text-xs" onClick={(ev)=>{ev.stopPropagation();onSupprimerOrg(o);}}>✕ Supprimer</button></td>}
    </tr>)}</tbody>
   </table></div>
  </Card>}

  {ctx && (()=>{
   const n=ctx.niveau||"equipement";
   const ch=ctx.chemin||[]; const feuille=ch[ch.length-1];
   const prof=ch.length;
   const prefill=n==="systeme"||n==="sousSysteme"?{eq:ctx.code,nom:ctx.nom,niveau:n}
    :n==="equipement"?{eq:ctx.equip.code,nom:ctx.equip.nom,niveau:n}
    :{eq:ctx.equip.code,nom:nomComposeNoeud(ctx.equip,feuille.code),...champsNoeud(ctx.equip,feuille.code),niveau:n};
   const cible=prof?feuille.code:n==="equipement"?ctx.equip.code:ctx.code;
   const item="block w-full text-left px-3 py-2 hover:bg-slate-700 text-slate-100";
   return <>
   <div className="fixed inset-0 z-40" onClick={()=>setCtx(null)} onContextMenu={ev=>{ev.preventDefault();setCtx(null);}}></div>
   <div className="fixed z-50 bg-slate-800 border border-slate-600 rounded-lg shadow-xl text-xs overflow-hidden" style={{left:ctx.x,top:ctx.y}}>
    <div className="px-3 py-1.5 text-slate-500 border-b border-slate-700">{prof?libNiv(n,prof):libelleNiveau(n)} {cible}</div>
    {diOk(n)?<button className={item} onClick={()=>{onCreateDI(prefill);setCtx(null);}}>Créer une DI pour {cible}</button>
     :<div className="px-3 py-2 text-slate-500">DI non autorisée à ce niveau pour votre profil</div>}
    {prof>0 && <button className={item+" border-t border-slate-700"} onClick={()=>{ouvrirNoeud(ctx.equip,ch);setCtx(null);}}>Voir la fiche {feuille.code}</button>}
    {prof===1 && onSupprimerSousEquip && <button className="block w-full text-left px-3 py-2 hover:bg-slate-700 text-rose-400 border-t border-slate-700" onClick={()=>{onSupprimerSousEquip(ctx.equip,feuille);setCtx(null);}}>Supprimer {feuille.code}…</button>}
    {n==="equipement" && onSupprimerEquip && <button className="block w-full text-left px-3 py-2 hover:bg-slate-700 text-rose-400 border-t border-slate-700" onClick={()=>{onSupprimerEquip(ctx.equip);setCtx(null);}}>Supprimer {ctx.equip.code}…</button>}
   </div>
  </>;})()}
 </div>);
}

export function EquipForm({modal,count,onSubmit}){
 const isEdit=modal.mode==="edit";
 const eq=isEdit?modal.equip:null;
 const ctx=isEdit?{system:eq.system,subCode:eq.subCode,unit:eq.unit}:modal;
 const code=isEdit?eq.code:(ctx.system+"."+UNIT_ABBR[ctx.unit]+"."+ctx.subCode+"."+String(count+1).padStart(2,"0"));
 const mod=!isEdit?modal.modele:null;   // équipement de remplacement : copie de l'équipement remplacé
 const src=eq||mod;
 const [f,setF]=useState({nom:src?src.nom:"",emplacement:src?src.emplacement:"",constructeur:src?{nom:"",contact:"",tel:"",email:"",...src.constructeur}:{nom:"",contact:"",tel:"",email:""},prix:src?src.prix:0});
 const [fournisseurs,setFournisseurs]=useState(src?(src.fournisseurs||[]).filter(x=>x.nom&&x.nom!=="Non renseigné"):[]);
 const [fNom,setFNom]=useState(""); const [fTel,setFTel]=useState(""); const [fEmail,setFEmail]=useState("");
 function ajouterFournisseur(){
  if(!fNom) return;
  setFournisseurs(l=>[...l,{nom:fNom,tel:fTel,email:fEmail}]);
  setFNom("");setFTel("");setFEmail("");
 }
 return (<div>
  {mod && <div className="text-xs text-amber-300 bg-amber-900/20 border border-amber-700 rounded-lg px-2 py-1.5 mb-2" data-testid="bandeau-remplacant">Équipement de remplacement de <b>{mod.code}</b> : données copiées — corrigez le nom, le constructeur et les fournisseurs si ils changent. L'ancien équipement sera marqué obsolète à l'enregistrement.</div>}
  {!isEdit && <div className="text-xs text-slate-400 mb-1">Sous-système : {modal.subNom}</div>}
  <Field label="Code"><Inp value={code} disabled className="opacity-60"/></Field>
  <Field label="Nom de l'équipement"><Inp value={f.nom} onChange={e=>setF({...f,nom:e.target.value})} placeholder="ex: Transformateur HT/BT"/></Field>
  <Field label="Emplacement"><Inp value={f.emplacement} onChange={e=>setF({...f,emplacement:e.target.value})} placeholder="ex: Dépôt Alger — Atelier B, Voie 2"/></Field>
  <Field label="Prix de l'équipement (DA)"><Inp type="number" value={f.prix} onChange={e=>setF({...f,prix:Number(e.target.value)})}/></Field>

  <div className="text-xs text-slate-400 mt-3 font-medium">Constructeur</div>
  <Field label="Nom du constructeur"><Inp value={f.constructeur.nom} onChange={e=>setF({...f,constructeur:{...f.constructeur,nom:e.target.value}})}/></Field>
  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
   <Field label="Contact"><Inp value={f.constructeur.contact} onChange={e=>setF({...f,constructeur:{...f.constructeur,contact:e.target.value}})}/></Field>
   <Field label="Téléphone"><Inp value={f.constructeur.tel} onChange={e=>setF({...f,constructeur:{...f.constructeur,tel:e.target.value}})}/></Field>
   <Field label="Email"><Inp value={f.constructeur.email} onChange={e=>setF({...f,constructeur:{...f.constructeur,email:e.target.value}})}/></Field>
  </div>

  <div className="text-xs text-slate-400 mt-3 font-medium">Fournisseur(s) — un ou plusieurs</div>
  {fournisseurs.map((fr,idx)=><div key={idx} className="text-xs flex justify-between bg-slate-900 rounded px-2 py-1 mt-1"><span>{fr.nom} — {fr.tel} — {fr.email}</span><button className="text-rose-400" onClick={()=>setFournisseurs(l=>l.filter((_,i)=>i!==idx))}>✕</button></div>)}
  <div className="flex gap-1 mt-2">
   <input value={fNom} onChange={e=>setFNom(e.target.value)} placeholder="Nom fournisseur" className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <input value={fTel} onChange={e=>setFTel(e.target.value)} placeholder="Téléphone" className="w-28 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <input value={fEmail} onChange={e=>setFEmail(e.target.value)} placeholder="Email" className="w-32 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={ajouterFournisseur}>+ Ajouter</Btn>
  </div>

  <div className="flex justify-end mt-3"><Btn onClick={()=>onSubmit({...ctx,code,nom:f.nom,emplacement:f.emplacement,prix:f.prix,constructeur:f.constructeur,fournisseurs:fournisseurs.length?fournisseurs:[{nom:"Non renseigné",tel:"",email:""}]})}>{isEdit?"Enregistrer les modifications":"Créer l'équipement"}</Btn></div>
 </div>);
}

export function SousEquipForm({modal,count,onSubmit}){
 const isEdit=modal.mode==="edit";
 const equip=modal.equip;
 const se=isEdit?modal.se:null;
 const code=isEdit?se.code:(equip.code+"."+String(count+1).padStart(2,"0"));
 const [f,setF]=useState({nom:se?se.nom:""});
 const [fournisseurs,setFournisseurs]=useState(se?se.fournisseurs:[]);
 const [fNom,setFNom]=useState(""); const [fTel,setFTel]=useState(""); const [fEmail,setFEmail]=useState("");
 function ajouterFournisseur(){
  if(!fNom) return;
  setFournisseurs(l=>[...l,{nom:fNom,tel:fTel,email:fEmail}]);
  setFNom("");setFTel("");setFEmail("");
 }
 return (<div>
  <div className="text-xs text-slate-400 mb-1">Équipement parent : {equip.code} — {equip.nom}</div>
  <Field label="Code GMAO"><Inp value={code} disabled className="opacity-60"/></Field>
  <Field label="Nom du sous-équipement"><Inp value={f.nom} onChange={e=>setF({...f,nom:e.target.value})} placeholder="ex: Moteur de traction"/></Field>

  <div className="text-xs text-slate-400 mt-3 font-medium">Fournisseur(s) — un ou plusieurs</div>
  {fournisseurs.map((fr,idx)=><div key={idx} className="text-xs flex justify-between bg-slate-900 rounded px-2 py-1 mt-1"><span>{fr.nom} — {fr.tel} — {fr.email}</span><button className="text-rose-400" onClick={()=>setFournisseurs(l=>l.filter((_,i)=>i!==idx))}>✕</button></div>)}
  <div className="flex gap-1 mt-2">
   <input value={fNom} onChange={e=>setFNom(e.target.value)} placeholder="Nom fournisseur" className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <input value={fTel} onChange={e=>setFTel(e.target.value)} placeholder="Téléphone" className="w-28 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <input value={fEmail} onChange={e=>setFEmail(e.target.value)} placeholder="Email" className="w-32 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={ajouterFournisseur}>+ Ajouter</Btn>
  </div>

  <div className="flex justify-end mt-3"><Btn onClick={()=>onSubmit({parentCode:equip.code,code,nom:f.nom,fournisseurs:fournisseurs.length?fournisseurs:[{nom:"Non renseigné",tel:"",email:""}]})}>{isEdit?"Enregistrer les modifications":"Créer le sous-équipement"}</Btn></div>
 </div>);
}

// Création / modification d'un nœud situé sous un sous-équipement, à n'importe quelle profondeur.
// `modal.parent` = nœud parent (sinon, ancien format : `modal.se`) ; `modal.chemin` = ancêtres (facultatif, pour l'affichage).
export function SousSousEquipForm({modal,onSubmit}){
 const isEdit=modal.mode==="edit";
 const {equip}=modal;
 const parent=modal.parent||modal.se;
 const ss=isEdit?modal.ss:null;
 const code=isEdit?ss.code:prochainCodeEnfant(parent);
 const prof=code.split(".").length-equip.code.split(".").length;
 const lib=libelleProfondeur(prof);
 const [f,setF]=useState({nom:ss?ss.nom:""});
 const [fournisseurs,setFournisseurs]=useState(ss?(ss.fournisseurs||[]):[]);
 const [fNom,setFNom]=useState(""); const [fTel,setFTel]=useState(""); const [fEmail,setFEmail]=useState("");
 function ajouterFournisseur(){
  if(!fNom) return;
  setFournisseurs(l=>[...l,{nom:fNom,tel:fTel,email:fEmail}]);
  setFNom("");setFTel("");setFEmail("");
 }
 return (<div>
  <div className="text-xs text-slate-400 mb-1">Équipement : {equip.code} — {equip.nom}</div>
  {(modal.chemin||[]).slice(0,-1).map(a=><div key={a.code} className="text-xs text-slate-500 mb-1">{a.code} — {a.nom}</div>)}
  <div className="text-xs text-slate-400 mb-1">{isEdit?"Parent":"Parent"} : {parent.code} — {parent.nom}</div>
  <Field label="Code GMAO"><Inp value={code} disabled className="opacity-60"/></Field>
  <Field label={"Nom du "+lib.toLowerCase()}><Inp value={f.nom} onChange={e=>setF({...f,nom:e.target.value})} placeholder="ex: Roulement"/></Field>

  <div className="text-xs text-slate-400 mt-3 font-medium">Fournisseur(s) — un ou plusieurs</div>
  {fournisseurs.map((fr,idx)=><div key={idx} className="text-xs flex justify-between bg-slate-900 rounded px-2 py-1 mt-1"><span>{fr.nom} — {fr.tel} — {fr.email}</span><button className="text-rose-400" onClick={()=>setFournisseurs(l=>l.filter((_,i)=>i!==idx))}>✕</button></div>)}
  <div className="flex gap-1 mt-2">
   <input value={fNom} onChange={e=>setFNom(e.target.value)} placeholder="Nom fournisseur" className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <input value={fTel} onChange={e=>setFTel(e.target.value)} placeholder="Téléphone" className="w-28 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <input value={fEmail} onChange={e=>setFEmail(e.target.value)} placeholder="Email" className="w-32 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm"/>
   <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={ajouterFournisseur}>+ Ajouter</Btn>
  </div>

  <div className="flex justify-end mt-3"><Btn onClick={()=>{ if(!f.nom.trim()) return; onSubmit({parentCode:equip.code,seCode:parent.code,code,nom:f.nom.trim(),fournisseurs:fournisseurs.length?fournisseurs:[{nom:"Non renseigné",tel:"",email:""}]}); }}>{isEdit?"Enregistrer les modifications":"Créer le "+lib.toLowerCase()}</Btn></div>
 </div>);
}

export function SystemForm({modal,onSubmit}){
 const [code,setCode]=useState(modal.code||"");
 const [nom,setNom]=useState(modal.nom||"");
 return (<div>
  <Field label="Code du système"><Inp value={code} onChange={e=>setCode(e.target.value)} disabled={modal.mode==="edit"} className={modal.mode==="edit"?"opacity-60":""} placeholder="ex: PSY"/></Field>
  <Field label="Nom du système"><Inp value={nom} onChange={e=>setNom(e.target.value)} placeholder="ex: Portes Sécurisées"/></Field>
  <div className="flex justify-end mt-3"><Btn onClick={()=>onSubmit({mode:modal.mode,code,nom})}>{modal.mode==="edit"?"Enregistrer":"Créer le système"}</Btn></div>
 </div>);
}

export function SubSystemForm({modal,onSubmit}){
 const [code,setCode]=useState(modal.code||"");
 const [nom,setNom]=useState(modal.nom||"");
 return (<div>
  <Field label="Code du sous-système"><Inp value={code} onChange={e=>setCode(e.target.value)} disabled={modal.mode==="edit"} className={modal.mode==="edit"?"opacity-60":""} placeholder="ex: SLT"/></Field>
  <Field label="Nom du sous-système"><Inp value={nom} onChange={e=>setNom(e.target.value)} placeholder="ex: Salle Technique"/></Field>
  <div className="flex justify-end mt-3"><Btn onClick={()=>onSubmit({mode:modal.mode,systemCode:modal.systemCode,code,nom})}>{modal.mode==="edit"?"Enregistrer":"Créer le sous-système"}</Btn></div>
 </div>);
}


// Premier certificat (contrôle réglementaire ou étalonnage) : joint à la fiche dès sa création.
// Les fichiers sont déposés dès leur choix (rattachés à l'identifiant du futur certificat) ; le certificat est enregistré par le parent après la fiche.
const TYPES_CERT=["application/pdf","image/jpeg","image/png"];
const extCertOk=(f)=>TYPES_CERT.includes(f.type)||/\.(pdf|jpe?g|png)$/i.test(f.name||"");
function useCertificatInitial(collection,tailleMaxMo=10){
 const id=React.useRef(nouvelUuid());
 const [c,setC]=useState({numero:"",resultat:"conforme",dateValidite:""});
 const [fichiers,setFichiers]=useState([]); const [envoi,setEnvoi]=useState(false); const [err,setErr]=useState("");
 async function choisir(e){
  const liste=[...(e.target.files||[])]; e.target.value=""; if(!liste.length) return; setErr("");
  let n=fichiers.length;
  for(const fic of liste){
   if(n>=MAX_FICHIERS_PAR_CERTIFICAT){setErr("Maximum "+MAX_FICHIERS_PAR_CERTIFICAT+" fichiers.");break;}
   if(!extCertOk(fic)){setErr("« "+fic.name+" » : format non accepté (PDF, JPG ou PNG).");continue;}
   if(fic.size>tailleMaxMo*1048576){setErr("« "+fic.name+" » : fichier trop volumineux (maximum "+tailleMaxMo+" Mo).");continue;}
   setEnvoi(true);
   try{const r=await api.uploadCertificat(collection,id.current,fic,fic.name); setFichiers(l=>[...l,r]); n++;}
   catch(x){setErr(x.network?"Serveur injoignable : fichier non envoyé.":x.message);}
   setEnvoi(false);
  }
 }
 async function retirer(fid){try{await api.deleteFile(fid);setFichiers(l=>l.filter(x=>x.id!==fid));}catch(x){setErr(x.message);}}
 return {id:id.current,c,setC,fichiers,envoi,err,setErr,choisir,retirer};
}
function BlocCertificatInitial({cert,titre,champDate}){
 const inp="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1";
 const {c,setC,fichiers,envoi,err,choisir,retirer}=cert;
 return (<div className="rounded-lg border border-slate-600 bg-slate-900/40 p-3 mt-3" data-testid="certificat-initial">
  <div className="text-sm font-medium text-slate-100">{titre}</div>
  <div className="text-xs text-slate-500 mb-1">{champDate}</div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Numéro du certificat *"><input value={c.numero} onChange={e=>setC({...c,numero:e.target.value})} aria-label="Numéro du certificat" placeholder="ex: APV-2026-01234" className={inp}/></Field>
   <Field label="Résultat *"><select value={c.resultat} onChange={e=>setC({...c,resultat:e.target.value})} aria-label="Résultat" className={inp}>{RESULTATS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></Field>
   <Field label="Validité du certificat (jusqu'au)"><input type="date" value={c.dateValidite} onChange={e=>setC({...c,dateValidite:e.target.value})} aria-label="Validité du certificat" className={inp}/></Field>
  </div>
  <div className="mt-2">
   <div className="text-xs text-slate-400 mb-1">Fichier du certificat * (PDF, JPG, PNG)</div>
   <label className="inline-block px-3 py-1.5 rounded-lg text-sm bg-slate-700 hover:bg-slate-600 text-slate-100 cursor-pointer">📎 Joindre le fichier
    <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" onChange={choisir} disabled={envoi} aria-label="Joindre le fichier du certificat"/></label>
   <ul className="mt-2 space-y-1">{fichiers.map(x=><li key={x.id} className="text-xs text-slate-300 flex items-center gap-2" data-testid="fichier-brouillon">
    <span>📄 {x.name}</span><span className="text-slate-500">{tailleFr(x.size)}</span>
    <button type="button" className="text-rose-400" aria-label={"Retirer "+x.name} onClick={()=>retirer(x.id)}>✕ Retirer</button></li>)}</ul>
   {envoi&&<div className="text-xs text-slate-400 mt-1">Envoi du fichier…</div>}
   {err&&<div role="alert" className="text-xs text-rose-300 mt-1">{err}</div>}
  </div>
 </div>);
}
// Contrôle commun aux deux fiches : message d'erreur ou chaîne vide
function erreurCertificatInitial(cert,dateRealisation,prochain,organisme){
 const auj=new Date().toISOString().slice(0,10);
 if(!dateValide(dateRealisation)) return "Renseignez la date de réalisation du premier contrôle.";
 if(dateRealisation>auj) return "La date de réalisation ne peut pas être dans le futur.";
 if(dateValide(prochain)&&prochain<=dateRealisation) return "La date du prochain contrôle doit être postérieure à la date de réalisation.";
 if(!String(organisme||"").trim()) return "Choisissez l'organisme qui a réalisé le contrôle.";
 if(!cert.c.numero.trim()) return "Le numéro du certificat est obligatoire.";
 if(cert.c.dateValidite&&(!dateValide(cert.c.dateValidite)||cert.c.dateValidite<dateRealisation)) return "La validité du certificat ne peut pas précéder la date de réalisation.";
 if(!cert.fichiers.length) return "Joignez le fichier du premier certificat (PDF, JPG ou PNG).";
 return "";
}

export function MesureForm({modal,count,organismes,onSubmit}){
 const isEdit=modal.mode==="edit"; const it=isEdit?modal.item:null;
 const code=isEdit?it.code:"M-"+String(count+1).padStart(2,"0");
 const [f,setF]=useState({nom:it?it.nom:"",etalonnage:it?it.etalonnage:new Date().toISOString().slice(0,10),prochainControle:it?(it.prochainControle||it.peremption||""):"",periodicite:it?(it.periodicite||"Annuelle"):"Annuelle",organisme:it?it.organisme:""});
 const [err,setErr]=useState("");
 const cert=useCertificatInitial("mesures");
 const dateCls="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1";
 const PER=PERIODICITES.map(([n])=>n); if(f.periodicite&&!PER.includes(f.periodicite)) PER.push(f.periodicite);
 return (<div>
  <Field label="Code"><Inp value={code} disabled className="opacity-60"/></Field>
  <Field label="Désignation"><Inp value={f.nom} onChange={e=>setF({...f,nom:e.target.value})} placeholder="ex: Multimètre Fluke 117"/></Field>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Dernier étalonnage"><input type="date" value={f.etalonnage} onChange={e=>setF({...f,etalonnage:e.target.value})} className={dateCls}/></Field>
   <Field label="Prochain étalonnage *"><input type="date" aria-label="Date du prochain étalonnage" value={f.prochainControle} onChange={e=>setF({...f,prochainControle:e.target.value})} className={dateCls}/></Field>
   <Field label="Périodicité"><select value={f.periodicite} onChange={e=>setF({...f,periodicite:e.target.value})} className={dateCls}>{PER.map(x=><option key={x}>{x}</option>)}</select></Field>
   <Field label={it&&it.forcage?"État (forcé par le super administrateur)":"État (automatique)"}><div className="mt-2"><span className={"px-2 py-0.5 rounded-full text-xs "+infoEtat(it?it.statut:"").cl}>{it?infoEtat(it.statut).c:"calculé à l'enregistrement"}</span></div></Field>
  </div>
  {(()=>{const opts=(organismes||[]).filter(o=>(o.domaines||[]).includes("Étalonnage")).map(o=>o.nom); if(f.organisme&&!opts.includes(f.organisme)) opts.push(f.organisme);
   return <Field label="Organisme d'étalonnage (vérificateur)"><select value={f.organisme} onChange={e=>setF({...f,organisme:e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1"><option value="">— Choisir un organisme —</option>{opts.map(x=><option key={x}>{x}</option>)}</select>{opts.length===0&&<div className="text-xs text-slate-500 mt-1">Aucun organisme d'étalonnage : ajoutez-en dans l'onglet « Organismes ».</div>}</Field>;})()}
  {!isEdit&&<BlocCertificatInitial cert={cert} titre="Certificat du premier étalonnage" champDate="Date de réalisation = « Dernier étalonnage » ci-dessus. Le fichier est conservé dans l'historique de l'appareil."/>}
  {err && <div role="alert" className="text-xs text-rose-400 text-right mt-1">{err}</div>}
  <div className="flex justify-end mt-3"><Btn disabled={cert.envoi} onClick={()=>{ if(!dateValide(f.prochainControle)){setErr("Renseignez la date du prochain étalonnage.");return;}
   if(isEdit){ onSubmit({code,...f,peremption:f.prochainControle}); return; }
   const e=erreurCertificatInitial(cert,f.etalonnage,f.prochainControle,f.organisme); if(e){setErr(e);return;}
   setErr(""); onSubmit({code,...f,peremption:f.prochainControle},{certificat:{id:cert.id,collection:"mesures",code,dateRealisation:f.etalonnage,organisme:f.organisme,numero:cert.c.numero.trim(),resultat:cert.c.resultat,dateValidite:cert.c.dateValidite,dateProchainControle:f.prochainControle}}); }}>{isEdit?"Enregistrer":"Ajouter l'appareil"}</Btn></div>
 </div>);
}

export function CtrlForm({modal,list,organismes,equipements,onSubmit}){
 const isEdit=modal.mode==="edit"; const it=isEdit?modal.item:null;
 const code=isEdit?it.code:"R-"+String((list.reduce((m,c)=>Math.max(m,parseInt(String(c.code).slice(2),10)||0),0))+1).padStart(2,"0");
 const [f,setF]=useState({nom:it?it.nom:"",organisme:it?it.organisme:"",periodicite:it?it.periodicite:"Annuelle",dernierControle:new Date().toISOString().slice(0,10),prochainControle:it?(it.prochainControle||""):""});
 const [err,setErr]=useState("");
 const cert=useCertificatInitial("controles");
 const sel="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1";
 const PER=PERIODICITES.map(([n])=>n); if(f.periodicite&&!PER.includes(f.periodicite)) PER.push(f.periodicite);
 return (<div>
  <Field label="Code"><Inp value={code} disabled className="opacity-60"/></Field>
  <Field label="Équipement"><Inp list="ctrl-eq-list" value={f.nom} onChange={e=>setF({...f,nom:e.target.value})} placeholder="ex: Pont roulant 10T Dépôt (saisie libre ou choix dans l'arborescence)"/></Field>
  <datalist id="ctrl-eq-list">{equipements.filter(e=>e.system!=="MESURE"&&e.system!=="CTRL").map(e=><option key={e.code} value={e.nom}>{e.code}</option>)}</datalist>
  {(()=>{const opts=(organismes||[]).filter(o=>(o.domaines||[]).includes("Contrôle réglementaire")).map(o=>o.nom); if(f.organisme&&!opts.includes(f.organisme)) opts.push(f.organisme);
   return <Field label="Organisme de contrôle"><select value={f.organisme} onChange={e=>setF({...f,organisme:e.target.value})} className={sel}><option value="">— Choisir un organisme —</option>{opts.map(x=><option key={x}>{x}</option>)}</select>{opts.length===0&&<div className="text-xs text-slate-500 mt-1">Aucun organisme de contrôle : ajoutez-en dans l'onglet « Organismes ».</div>}</Field>;})()}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Périodicité légale"><select value={f.periodicite} onChange={e=>setF({...f,periodicite:e.target.value})} className={sel}>{PER.map(x=><option key={x}>{x}</option>)}</select></Field>
   {!isEdit&&<Field label="Dernier contrôle (premier certificat) *"><input type="date" aria-label="Date du dernier contrôle" value={f.dernierControle} onChange={e=>setF({...f,dernierControle:e.target.value})} className={sel}/></Field>}
   <Field label="Prochain contrôle *"><input type="date" aria-label="Date du prochain contrôle" value={f.prochainControle} onChange={e=>setF({...f,prochainControle:e.target.value})} className={sel}/></Field>
   <Field label={it&&it.forcage?"État (forcé par le super administrateur)":"État (automatique)"}><div className="mt-2"><span className={"px-2 py-0.5 rounded-full text-xs "+infoEtat(it?it.statut:"").cl}>{it?infoEtat(it.statut).c:"calculé à l'enregistrement"}</span></div></Field>
  </div>
  {!isEdit&&<BlocCertificatInitial cert={cert} titre="Certificat du premier contrôle" champDate="Date de réalisation = « Dernier contrôle » ci-dessus. Le fichier est conservé dans l'historique de l'équipement."/>}
  {err && <div role="alert" className="text-xs text-rose-400 text-right mt-1">{err}</div>}
  <div className="flex justify-end mt-3"><Btn disabled={cert.envoi} onClick={()=>{ if(!f.nom.trim()){setErr("Renseignez l'équipement.");return;} if(!dateValide(f.prochainControle)){setErr("Renseignez la date du prochain contrôle.");return;}
   const {dernierControle,...fiche}=f;
   if(isEdit){ onSubmit({code,...fiche,nom:f.nom.trim()}); return; }
   const e=erreurCertificatInitial(cert,dernierControle,f.prochainControle,f.organisme); if(e){setErr(e);return;}
   setErr(""); onSubmit({code,...fiche,nom:f.nom.trim()},{certificat:{id:cert.id,collection:"controles",code,dateRealisation:dernierControle,organisme:f.organisme,numero:cert.c.numero.trim(),resultat:cert.c.resultat,dateValidite:cert.c.dateValidite,dateProchainControle:f.prochainControle}}); }}>{isEdit?"Enregistrer":"Ajouter le contrôle"}</Btn></div>
 </div>);
}

export function OrgForm({modal,list,onSubmit}){
 const isEdit=modal.mode==="edit"; const it=isEdit?modal.item:null;
 const code=isEdit?it.code:"ORG-"+String(list.reduce((m,o)=>Math.max(m,parseInt(String(o.code).slice(4),10)||0),0)+1).padStart(2,"0");
 const [f,setF]=useState({nom:it?it.nom:"",domaines:it?[...(it.domaines||[])]:["Contrôle réglementaire","Étalonnage"],contact:it?it.contact||"":"",tel:it?it.tel||"":"",email:it?it.email||"":""});
 const [err,setErr]=useState("");
 const tog=(d)=>setF(x=>({...x,domaines:x.domaines.includes(d)?x.domaines.filter(y=>y!==d):[...x.domaines,d]}));
 return (<div>
  <Field label="Code"><Inp value={code} disabled className="opacity-60"/></Field>
  <Field label="Nom de l'organisme"><Inp value={f.nom} onChange={e=>setF({...f,nom:e.target.value})} placeholder="ex: VERITAS"/></Field>
  <div className="text-xs text-slate-400 mt-2">Intervient pour</div>
  <div className="flex gap-1 mt-1">{ORG_DOM.map(d=><button type="button" key={d} onClick={()=>tog(d)} className={"px-3 py-1.5 rounded-lg text-sm border "+(f.domaines.includes(d)?"bg-sky-600 border-sky-500 text-white":"bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-700")}>{f.domaines.includes(d)?"✓ ":""}{d}</button>)}</div>
  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
   <Field label="Contact"><Inp value={f.contact} onChange={e=>setF({...f,contact:e.target.value})}/></Field>
   <Field label="Téléphone"><Inp value={f.tel} onChange={e=>setF({...f,tel:e.target.value})}/></Field>
   <Field label="Email"><Inp value={f.email} onChange={e=>setF({...f,email:e.target.value})}/></Field>
  </div>
  {err && <div className="text-xs text-rose-400 text-right mt-1">{err}</div>}
  <div className="flex justify-end mt-3"><Btn onClick={()=>{ if(!f.nom.trim()){setErr("Le nom est obligatoire.");return;} if(f.domaines.length===0){setErr("Choisissez au moins un domaine.");return;} onSubmit({code,...f,nom:f.nom.trim()}); }}>{isEdit?"Enregistrer":"Ajouter l'organisme"}</Btn></div>
 </div>);
}
