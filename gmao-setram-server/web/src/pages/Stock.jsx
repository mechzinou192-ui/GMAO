// Gestion de stock : articles, achats, décharges, DS / BS / BR.
import {UNITES_STOCK_BASE} from "../lib/unitesStock.js";
import {normaliserCodeArt,erreurCodeArt,doublonCodeArt} from "../lib/articlesCommuns.js";
import {ARTICLES_COMMUNS} from "../lib/fonctionnalites.js";
import {imprimerEtiquettesQr} from "../etiquettes.js";
import React,{useState} from "react";
import {exporterXlsx} from "../excel.js";
import {EffacerFiltres,Entetes,useFiltres} from "../ui/filtres.jsx";
import {Badge,Btn,Card,ETATS_MANUELS,ExportBtn,Field,Inp,StatutManuel,fmtFourn,ouiNon} from "../ui/base.jsx";
import {I} from "../ui/icones.jsx";
import {DS_MODIFIABLES,lignesDS,totalDS,quantiteDS,construireLignes,lignesEnRupture} from "../lib/ds.js";

export function Magasin({unit,pieces,dss,bsList,brs,decharges,onNewDS,onNewBR,onNewDecharge,onNewAchat,onTraiterBS,onGenererBS,onAnnulerDS,onRetirerLigneDS,onStatutDS,onStatutBS,onOpenPiece,onAddPiece,onEditPiece}){
 const SECTIONS=[
  ["pieces","Pièces"],["consommables","Consommables"],["outillage","Outillage"],
  ["decharges","Décharges (Outillage / Consommables)"],["ds","Demandes de Sortie (DS) — Pièces"],["bs","Bons de Sortie (BS)"],["br","Bons de Retour (BR)"],
 ];
 const [section,setSection]=useState("pieces");
 const CAT={pieces:"Pièce",consommables:"Consommable",outillage:"Outillage"};
 const titre=SECTIONS.find(x=>x[0]===section)[1];
 const pc=(l)=>lignesDS(l).map(x=>x.pieceNom), da=(n)=>n.toLocaleString()+" DA";
 const fArt=useFiltres(pieces.filter(p=>p.categorie===CAT[section]),[{h:"Code",v:p=>p.code},{h:"Désignation",v:p=>p.nom},{h:"Fournisseur 1",v:p=>p.fourn1?.nom},{h:"PU",v:p=>da(p.prix)},{h:"Stock",v:p=>p.stock},{h:"Seuils",v:p=>p.stock<p.min?"Sous le seuil min":"Seuil respecté"}],section);
 const fDech=useFiltres(decharges,[{h:"Code",v:d=>d.code},{h:"Date",v:d=>d.date},{h:"Article",v:d=>d.pieceNom},{h:"Catégorie",v:d=>d.categorie},{h:"Qté",v:d=>d.qte},{h:"Valeur",v:d=>da(d.prix*d.qte)},{h:"Reçu par",v:d=>d.recu},{h:"OT lié",v:d=>d.bt}]);
 const fDs=useFiltres(dss,[{h:"Code DS",v:d=>d.code},{h:"Équipement",v:d=>d.eq},{h:"Désignation",v:d=>d.designation},{h:"Pièces",v:pc},{h:"Qté totale",v:d=>quantiteDS(d)},{h:"Prix",v:d=>da(totalDS(d))},{h:"OT lié",v:d=>d.bt},{h:"État",v:d=>d.etat}]);
 const fBs=useFiltres(bsList,[{h:"Code BS",v:b=>b.code},{h:"DS liée",v:b=>b.ds},{h:"Pièces",v:pc},{h:"Qté totale",v:b=>quantiteDS(b)},{h:"Prix",v:b=>da(totalDS(b))},{h:"État",v:b=>b.etat}]);
 const fBr=useFiltres(brs,[{h:"Code BR",v:b=>b.code},{h:"Article",v:b=>b.pieceNom},{h:"Qté",v:b=>b.qte},{h:"Prix",v:b=>da(b.prix*b.qte)}]);
 const fc=CAT[section]?fArt:{decharges:fDech,ds:fDs,bs:fBs,br:fBr}[section];
 const exportSection=()=>{
  // magasin par unité : chaque export ne contient que le magasin de l'unité affichée, nommée dans le fichier et le titre
  const U=unit?" — "+unit:"";
  const F={fichier:"Magasin_"+(unit?unit.replace(/[^A-Za-z0-9]/g,"")+"_":"")+titre.split(" (")[0].split(" — ")[0]};
  if(CAT[section]) return exporterXlsx({...F,feuilles:[{nom:titre,titre:titre+" — Gestion de stock"+U,
   colonnes:[{h:"Code"},...(ARTICLES_COMMUNS?[{h:"Code ART"}]:[]),{h:"Désignation"},{h:"Référence"},{h:"N° de série"},{h:"Prix unitaire (DA)",t:"num"},{h:"Stock",t:"num"},{h:"Unité stock"},{h:"Seuil min",t:"num"},{h:"Seuil max",t:"num"},{h:"Sous le seuil min"},{h:"Valeur du stock (DA)",t:"num"},{h:"Constructeur"},{h:"Fournisseur 1"},{h:"Fournisseur 2"}],
   lignes:fArt.lignes.map(p=>[p.code,...(ARTICLES_COMMUNS?[p.codeArt||""]:[]),p.nom,p.ref||"",p.serie||"",p.prix,p.stock,p.uniteStock||"",p.min,p.max,ouiNon(p.stock<p.min),p.prix*p.stock,(p.constructeur||{}).nom||"",fmtFourn([p.fourn1]),fmtFourn([p.fourn2])])}]});
  if(section==="decharges") return exporterXlsx({...F,feuilles:[{nom:"Décharges",titre:"Décharges (Outillage / Consommables)"+U,
   colonnes:[{h:"Code"},{h:"Date",t:"date"},{h:"Code article"},{h:"Article"},{h:"Catégorie"},{h:"Quantité",t:"num"},{h:"Valeur (DA)",t:"num"},{h:"Reçu par"},{h:"OT lié"}],
   lignes:fDech.lignes.map(d=>[d.code,d.date,d.piece,d.pieceNom,d.categorie,d.qte,d.prix*d.qte,d.recu,d.bt||""])}]});
  if(section==="ds") return exporterXlsx({...F,feuilles:[{nom:"DS",titre:"Demandes de Sortie (DS) — Pièces"+U,
   colonnes:[{h:"Code DS"},{h:"Code équipement"},{h:"Équipement"},{h:"Désignation",max:50},{h:"Code article"},{h:"Article"},{h:"Quantité",t:"num"},{h:"Montant (DA)",t:"num"},{h:"OT lié"},{h:"État"},{h:"Motif d'annulation"}],
   // une ligne Excel par pièce (une DS globale occupe plusieurs lignes, même code DS)
   lignes:fDs.lignes.flatMap(d=>lignesDS(d).map(l=>[d.code,d.eq,d.nom,d.designation,l.piece,l.pieceNom,l.qte,l.prix*l.qte,d.bt||"",d.etat,d.motif||""]))}]});
  if(section==="bs") return exporterXlsx({...F,feuilles:[{nom:"BS",titre:"Bons de Sortie (BS)"+U,
   colonnes:[{h:"Code BS"},{h:"DS liée"},{h:"Code article"},{h:"Article"},{h:"Quantité",t:"num"},{h:"Montant (DA)",t:"num"},{h:"État"}],
   lignes:fBs.lignes.flatMap(b=>lignesDS(b).map(l=>[b.code,b.ds,l.piece,l.pieceNom,l.qte,l.prix*l.qte,b.etat]))}]});
  return exporterXlsx({...F,feuilles:[{nom:"BR",titre:"Bons de Retour (BR)"+U,
   colonnes:[{h:"Code BR"},{h:"Article"},{h:"Quantité",t:"num"},{h:"Montant (DA)",t:"num"}],
   lignes:fBr.lignes.map(b=>[b.code,b.pieceNom,b.qte,b.prix*b.qte])}]});
 };

 const Articles=()=>{
  const liste=fArt.lignes;
  return (<div className="overflow-x-auto"><table className="w-full text-sm">
   <thead><Entetes f={fArt}/></thead>
   <tbody>{liste.length===0 && <tr><td colSpan="6" className="text-xs text-slate-500 py-2">Aucun article dans cette catégorie.</td></tr>}
   {liste.map(p=>{
    const under=p.stock<p.min;
    return (<tr key={p.code} onClick={()=>onOpenPiece(p)} className="border-t border-slate-700 cursor-pointer hover:bg-slate-700/40">
     <td className="py-1.5 text-sky-400">{p.code}</td><td>{p.nom}{p.obsolescence?.obsolete && <span className="ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-700 text-amber-50" title={p.obsolescence.motif||"Pièce obsolète"} data-testid="badge-obsolete">Obsolète</span>}</td>
     <td className="text-xs text-slate-400">{p.fourn1.nom}<br/>{p.fourn1.tel}</td>
     <td>{p.prix.toLocaleString()} DA</td>
     <td className={under?"text-rose-400 font-semibold":""}>{p.stock}{p.uniteStock?" "+p.uniteStock:""}{under && <div className="flex items-center gap-1 text-rose-400 text-xs font-normal">{I.alert} Sous le seuil min</div>}</td>
     <td className="text-xs text-slate-400">min {p.min} / max {p.max}</td>
    </tr>);
   })}</tbody>
  </table></div>);
 };

 return (<div className="space-y-4">
  <Card>
   <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="flex-1 min-w-[220px] max-w-sm">
     <div className="text-xs text-slate-400 mb-1">Rubrique{unit?" — magasin de "+unit:""}</div>
     <select value={section} onChange={e=>setSection(e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100">
      {SECTIONS.map(([k,l])=><option key={k} value={k}>{l}</option>)}
     </select>
    </div>
    <div className="flex gap-2">
     <ExportBtn onClick={exportSection}/>
     {CAT[section] && <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>{const l=pieces.filter(p=>p.categorie===CAT[section]).map(p=>({code:p.code,nom:p.nom,emplacement:p.ref?"Réf. "+p.ref:"",niveau:p.categorie})); if(l.length) imprimerEtiquettesQr(l,{type:"piece",titre:"Étiquettes stock — scanner pour ouvrir la fiche article",pied:"Scanner = ouvrir la fiche"});}}>🏷 Étiquettes QR</Btn>}
     {CAT[section] && <Btn cls="bg-emerald-700 hover:bg-emerald-600" onClick={()=>onAddPiece(CAT[section])}><span className="flex items-center gap-1">{I.plus} Ajouter {section==="pieces"?"une pièce":section==="outillage"?"un outillage":"un consommable"}</span></Btn>}
     {CAT[section] && <Btn cls="bg-slate-700 hover:bg-slate-600" onClick={()=>onNewAchat("")}><span className="flex items-center gap-1">{I.plus} Nouvel achat</span></Btn>}
     {(section==="outillage"||section==="consommables"||section==="decharges") && <Btn cls="bg-amber-700 hover:bg-amber-600" onClick={()=>onNewDecharge("")}><span className="flex items-center gap-1">{I.plus} Nouvelle décharge</span></Btn>}
     {section==="ds" && <Btn onClick={onNewDS}><span className="flex items-center gap-1">{I.plus} Nouvelle DS</span></Btn>}
     {section==="br" && <Btn onClick={onNewBR}><span className="flex items-center gap-1">{I.plus} Nouveau BR</span></Btn>}
    </div>
   </div>
  </Card>

  <Card>
   <h2 className="font-semibold text-slate-100 mb-2">{titre}</h2>
   <EffacerFiltres f={fc}/>

   {CAT[section] && Articles()}

   {section==="decharges" && <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead><Entetes f={fDech}/></thead>
    <tbody>{fDech.lignes.length===0 && <tr><td colSpan="8" className="text-xs text-slate-500 py-2">Aucune décharge pour le moment.</td></tr>}
    {fDech.lignes.map(d=><tr key={d.code} className="border-t border-slate-700">
     <td className="py-1.5">{d.code}</td><td className="text-xs text-slate-400">{d.date}</td><td>{d.pieceNom}</td><td className="text-xs text-slate-400">{d.categorie}</td>
     <td>{d.qte}</td><td>{(d.prix*d.qte).toLocaleString()} DA</td><td>{d.recu}</td><td className="text-xs text-slate-400">{d.bt||"—"}</td>
    </tr>)}</tbody>
   </table></div>}

   {section==="ds" && <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead><Entetes f={fDs} actions/></thead>
    <tbody>{fDs.lignes.length===0 && <tr><td colSpan="9" className="text-xs text-slate-500 py-2">Aucune DS pour le moment.</td></tr>}
    {fDs.lignes.map(d=><tr key={d.code} className="border-t border-slate-700 align-top">
     <td className="py-1.5">{d.code}</td><td>{d.eq}<br/><span className="text-xs text-slate-400">{d.nom}</span></td>
     <td className="text-xs text-slate-400 max-w-xs">{d.designation}</td>
     <td data-testid={"ds-lignes-"+d.code}>{(()=>{const ls=lignesDS(d);const modif=DS_MODIFIABLES.includes(d.etat);const rupt=lignesEnRupture(ls,pieces).map(l=>l.piece);
      return ls.map((l,i)=><div key={l.piece+i} className="flex items-center gap-1 whitespace-nowrap">
       <span className={modif&&rupt.includes(l.piece)?"text-rose-400":""} title={modif&&rupt.includes(l.piece)?"Stock insuffisant":undefined}>{l.pieceNom} × {l.qte}</span>
       {modif && onRetirerLigneDS && <button type="button" aria-label={"Retirer "+l.pieceNom+" de la DS "+d.code} title="Retirer cette pièce de la DS" className="text-rose-400 hover:text-rose-300 text-xs px-1" onClick={()=>onRetirerLigneDS(d.code,i)}>✕</button>}
      </div>);})()}</td>
     <td>{quantiteDS(d)}</td><td>{totalDS(d).toLocaleString()} DA</td><td className="text-xs text-slate-400">{d.bt||"—"}</td>
     <td><Badge t={d.etat}/>{d.motif && <div className="text-xs text-slate-500 mt-0.5">Motif: {d.motif}</div>}</td>
     <td>{DS_MODIFIABLES.includes(d.etat) && <div className="flex gap-1">
      <Btn cls="bg-emerald-600 hover:bg-emerald-500 text-xs" onClick={()=>onGenererBS(d.code)}>Générer BS</Btn>
      <Btn cls="bg-rose-700 hover:bg-rose-600 text-xs" onClick={()=>onAnnulerDS(d.code)}>Annuler</Btn>
     </div>}{d.bs && <div className="text-xs text-slate-500 mt-0.5">{d.bs}</div>}
     {onStatutDS && <StatutManuel etats={ETATS_MANUELS.ds} valeur={d.etat} quoi={d.code} onAppliquer={(e,m)=>onStatutDS(d.code,e,m)}/>}</td>
    </tr>)}</tbody>
   </table></div>}

   {section==="bs" && <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead><Entetes f={fBs} actions/></thead>
    <tbody>{fBs.lignes.length===0 && <tr><td colSpan="7" className="text-xs text-slate-500 py-2">Aucun BS pour le moment.</td></tr>}
    {fBs.lignes.map(b=><tr key={b.code} className="border-t border-slate-700">
     <td className="py-1.5">{b.code}</td><td className="text-xs text-slate-400">{b.ds}</td><td>{lignesDS(b).map((l,i)=><div key={i} className="whitespace-nowrap">{l.pieceNom} × {l.qte}</div>)}</td>
     <td>{quantiteDS(b)}</td><td>{totalDS(b).toLocaleString()} DA</td><td><Badge t={b.etat}/></td>
     <td>{b.etat==="À traiter" && <Btn cls="bg-emerald-600 hover:bg-emerald-500 text-xs" onClick={()=>onTraiterBS(b.code)}>Traiter / Délivrer</Btn>}
      {onStatutBS && <StatutManuel etats={ETATS_MANUELS.bs} valeur={b.etat} quoi={b.code+" (le stock n'est pas modifié)"} onAppliquer={(e,m)=>onStatutBS(b.code,e,m)}/>}</td>
    </tr>)}</tbody>
   </table></div>}

   {section==="br" && <div className="overflow-x-auto"><table className="w-full text-sm">
    <thead><Entetes f={fBr}/></thead>
    <tbody>{fBr.lignes.length===0 && <tr><td colSpan="4" className="text-xs text-slate-500 py-2">Aucun BR pour le moment.</td></tr>}
    {fBr.lignes.map(b=><tr key={b.code} className="border-t border-slate-700">
     <td className="py-1.5">{b.code}</td><td>{b.pieceNom}</td><td>{b.qte}</td><td>{(b.prix*b.qte).toLocaleString()} DA</td>
    </tr>)}</tbody>
   </table></div>}

  </Card>
 </div>);
}

export function ArticleForm({actifCommun=ARTICLES_COMMUNS,mode,piece,categorie,piecesUnite=[],modele=null,onSubmit,unitesStock=UNITES_STOCK_BASE,onSaveUnites}){
 const isEdit=mode==="edit";
 const cat=isEdit?piece.categorie:(modele?modele.categorie:categorie);
 const e0={nom:"",tel:"",email:""};
 const [f,setF]=useState(isEdit?{uniteStock:piece.uniteStock||"",nom:piece.nom,codeArt:piece.codeArt||"",ref:piece.ref,serie:piece.serie,prix:piece.prix,stock:piece.stock,min:piece.min,max:piece.max,constructeur:{...piece.constructeur},fourn1:{...piece.fourn1},fourn2:{...piece.fourn2}}
  :modele?{uniteStock:modele.uniteStock||"",nom:modele.nom,codeArt:"",ref:"",serie:"",prix:modele.prix||0,stock:0,min:modele.min||0,max:modele.max||0,constructeur:{nom:"",contact:"",tel:"",email:"",...modele.constructeur},fourn1:{...e0,...modele.fourn1},fourn2:{...e0,...modele.fourn2}}   // remplaçant : copie de la pièce remplacée, sans référence ni n° de série ni stock
  :{uniteStock:unitesStock.includes("Pcs")?"Pcs":"",nom:"",codeArt:"",ref:"",serie:"",prix:0,stock:0,min:0,max:0,constructeur:{nom:"",contact:"",tel:"",email:""},fourn1:{...e0},fourn2:{...e0}});
 const [err,setErr]=useState("");
 const set=(k,v)=>setF(x=>({...x,[k]:v}));
 const setSub=(k,sk,v)=>setF(x=>({...x,[k]:{...x[k],[sk]:v}}));
 const num=(k)=><Inp type="number" min="0" value={f[k]} onChange={e=>set(k,Number(e.target.value))}/>;
 function valider(){
  if(!f.nom.trim()){setErr("Le nom / la désignation est obligatoire.");return;}
  if(f.max<f.min){setErr("Le seuil max doit être supérieur ou égal au seuil min.");return;}
  const eArt=actifCommun?erreurCodeArt(f.codeArt):""; if(eArt){setErr(eArt);return;}
  const doublon=actifCommun&&doublonCodeArt(f.codeArt,piecesUnite,isEdit?piece.code:null);
  if(doublon){setErr("Le code "+normaliserCodeArt(f.codeArt)+" est déjà utilisé dans cette unité par "+doublon.code+" ("+doublon.nom+").");return;}
  onSubmit({mode,code:isEdit?piece.code:null,data:{...f,codeArt:normaliserCodeArt(f.codeArt),nom:f.nom.trim(),categorie:cat}});
 }
 return (<div>
  {modele && <div className="text-xs text-amber-300 bg-amber-900/20 border border-amber-700 rounded-lg px-2 py-1.5 mb-2" data-testid="bandeau-remplacant">Pièce de remplacement de <b>{modele.code}</b> : données copiées — saisissez la <b>nouvelle référence</b> et corrigez le constructeur et les fournisseurs si ils changent. L'ancienne pièce sera marquée obsolète à l'enregistrement.</div>}
  <div className="text-xs text-slate-400">Catégorie : {cat}{isEdit && " — Code : "+piece.code}{!isEdit && " — le code sera généré automatiquement"}</div>
  <Field label="Nom / Désignation"><Inp value={f.nom} onChange={e=>set("nom",e.target.value)}/></Field>
  {actifCommun && <Field label="Code ART (facultatif — pièce commune à plusieurs unités)"><Inp value={f.codeArt} placeholder="ART-0001" onChange={e=>set("codeArt",e.target.value)} data-testid="code-art"/></Field>}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Référence"><Inp value={f.ref} onChange={e=>set("ref",e.target.value)}/></Field>
   <Field label="N° de série"><Inp value={f.serie} onChange={e=>set("serie",e.target.value)}/></Field>
   <Field label="Prix unitaire (DA)">{num("prix")}</Field>
   <Field label="Stock actuel">{num("stock")}</Field>
    <div><Field label="Unité stock"><select aria-label="Unité stock" value={f.uniteStock} onChange={e=>set("uniteStock",e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1"><option value="">—</option>{[...new Set([...unitesStock,f.uniteStock])].filter(Boolean).map(u=><option key={u}>{u}</option>)}</select></Field>
    {onSaveUnites && <GestionUnites liste={unitesStock} onSave={(l)=>{onSaveUnites(l); if(!l.includes(f.uniteStock)) set("uniteStock","");}}/>}</div>
   <Field label="Seuil min">{num("min")}</Field>
   <Field label="Seuil max">{num("max")}</Field>
  </div>
  <div className="text-xs text-slate-400 mt-3 font-medium">Constructeur</div>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Nom"><Inp value={f.constructeur.nom} onChange={e=>setSub("constructeur","nom",e.target.value)}/></Field>
   <Field label="Contact"><Inp value={f.constructeur.contact} onChange={e=>setSub("constructeur","contact",e.target.value)}/></Field>
   <Field label="Téléphone"><Inp value={f.constructeur.tel} onChange={e=>setSub("constructeur","tel",e.target.value)}/></Field>
   <Field label="Email"><Inp value={f.constructeur.email} onChange={e=>setSub("constructeur","email",e.target.value)}/></Field>
  </div>
  {["fourn1","fourn2"].map((k,i)=><div key={k}>
   <div className="text-xs text-slate-400 mt-3 font-medium">Fournisseur {i+1}{i===1&&" (optionnel)"}</div>
   <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
    <Field label="Nom"><Inp value={f[k].nom} onChange={e=>setSub(k,"nom",e.target.value)}/></Field>
    <Field label="Téléphone"><Inp value={f[k].tel} onChange={e=>setSub(k,"tel",e.target.value)}/></Field>
    <Field label="Email"><Inp value={f[k].email} onChange={e=>setSub(k,"email",e.target.value)}/></Field>
   </div>
  </div>)}
  {err && <div className="text-xs text-rose-400 text-right mt-2">{err}</div>}
  <div className="flex justify-end mt-3"><Btn onClick={valider}>{isEdit?"Enregistrer les modifications":"Ajouter"}</Btn></div>
 </div>);
}

export function AchatForm({pieces,prefill,onSubmit}){
 const [f,setF]=useState({piece:prefill||"",qte:1,prix:(pieces.find(x=>x.code===prefill)||{}).prix||0,date:new Date().toISOString().slice(0,10),ref:""});
 const [err,setErr]=useState("");
 const art=pieces.find(p=>p.code===f.piece);
 const selCls="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1";
 function choisir(code){const a=pieces.find(p=>p.code===code);setF({...f,piece:code,prix:a?a.prix:0});}
 return (<div>
  <Field label="Article (pièce / consommable / outillage)">
   <select value={f.piece} onChange={e=>choisir(e.target.value)} className={selCls}>
    <option value="">— Choisir un article —</option>
    {pieces.map(p=><option key={p.code} value={p.code}>{p.code} — {p.nom} ({p.categorie}, stock: {p.stock})</option>)}
   </select>
  </Field>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label="Quantité achetée"><Inp type="number" min="1" value={f.qte} onChange={e=>setF({...f,qte:Number(e.target.value)})}/></Field>
   <Field label="Prix unitaire (DA)"><Inp type="number" min="0" value={f.prix} onChange={e=>setF({...f,prix:Number(e.target.value)})}/></Field>
   <Field label="Date de l'achat"><input type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1"/></Field>
   <Field label="N° facture / BL (optionnel)"><Inp value={f.ref} onChange={e=>setF({...f,ref:e.target.value})}/></Field>
  </div>
  <div className="text-xs text-slate-500 mt-2">La quantité est ajoutée au stock et un mouvement « Achat » est enregistré. Le prix unitaire de la fiche est mis à jour avec le prix saisi.</div>
  {err && <div className="text-xs text-rose-400 text-right mt-1">{err}</div>}
  <div className="flex justify-end mt-3"><Btn onClick={()=>{
   if(!f.piece){setErr("Choisissez un article.");return;}
   if(!(f.qte>0)){setErr("La quantité doit être supérieure à 0.");return;}
   onSubmit({...f,prix:f.prix||art.prix});
  }}>Enregistrer l'achat</Btn></div>
 </div>);
}

export function DechargeForm({pieces,inter,bts,prefill,onSubmit}){
 const [f,setF]=useState({piece:prefill||"",qte:1,recu:"",bt:"",date:new Date().toISOString().slice(0,10)});
 const [err,setErr]=useState("");
 const art=pieces.find(p=>p.code===f.piece);
 const selCls="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1";
 return (<div>
  <Field label="Article (outillage / consommable)">
   <select value={f.piece} onChange={e=>setF({...f,piece:e.target.value})} className={selCls}>
    <option value="">— Choisir un article —</option>
    {pieces.map(p=><option key={p.code} value={p.code}>{p.code} — {p.nom} ({p.categorie}, stock: {p.stock})</option>)}
   </select>
  </Field>
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
   <Field label={"Quantité"+(art?" (stock : "+art.stock+")":"")}><Inp type="number" min="1" value={f.qte} onChange={e=>setF({...f,qte:Number(e.target.value)})}/></Field>
   <Field label="Date"><input type="date" value={f.date} onChange={e=>setF({...f,date:e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-slate-100 mt-1"/></Field>
  </div>
  <Field label="Reçu par (décharge signée)">
   <select value={f.recu} onChange={e=>setF({...f,recu:e.target.value})} className={selCls}>
    <option value="">— Choisir un intervenant —</option>
    {inter.map(i=><option key={i.mat} value={i.nom}>{i.nom} — {i.poste}</option>)}
   </select>
  </Field>
  <Field label="OT associé (optionnel)">
   <select value={f.bt} onChange={e=>setF({...f,bt:e.target.value})} className={selCls}>
    <option value="">—</option>{bts.map(b=><option key={b.code} value={b.code}>{b.code} — {b.nom}</option>)}
   </select>
  </Field>
  <div className="text-xs text-slate-500 mt-2">L'outillage et les consommables sortent par décharge : le stock est diminué immédiatement et un mouvement de sortie est enregistré (sans demande de sortie).</div>
  {err && <div className="text-xs text-rose-400 text-right mt-1">{err}</div>}
  <div className="flex justify-end mt-3"><Btn onClick={()=>{
   if(!f.piece){setErr("Choisissez un article.");return;}
   if(!f.recu){setErr("Choisissez la personne qui reçoit.");return;}
   if(!(f.qte>0)){setErr("La quantité doit être supérieure à 0.");return;}
   if(f.qte>art.stock){setErr("Stock insuffisant (disponible : "+art.stock+").");return;}
   onSubmit(f);
  }}>Enregistrer la décharge</Btn></div>
 </div>);
}

// DS « globale » : une seule demande pour toutes les pièces d'une intervention (une ligne par pièce, retirables avant envoi)
export function DSForm({pieces,bts,prefill,onSubmit}){
 const premier=(pieces[0]||{}).code||"";
 const initLignes=prefill?.lignes?.length?prefill.lignes.map(l=>({piece:l.piece||l.code,qte:l.qte||1})):[{piece:prefill?.piece||premier,qte:prefill?.qte||1}];
 const [f,setF]=useState({eq:prefill?.eq||"",nom:prefill?.nom||"",designation:"",bt:prefill?.bt||""});
 const [lignes,setLignes]=useState(initLignes);
 const [err,setErr]=useState("");
 const majLigne=(i,ch)=>setLignes(ls=>ls.map((l,j)=>j===i?{...l,...ch}:l));
 const retirer=(i)=>setLignes(ls=>ls.filter((_,j)=>j!==i));
 const ajouter=()=>setLignes(ls=>[...ls,{piece:premier,qte:1}]);
 let propres=[],erreur="";
 try{ propres=construireLignes(lignes,pieces); }catch(e){ erreur=e.message; }
 const rupture=lignesEnRupture(propres,pieces);
 const total=propres.reduce((s,l)=>s+l.prix*l.qte,0);
 const envoyer=()=>{ if(erreur){setErr(erreur);return;} setErr(""); onSubmit({...f,lignes:propres}); };
 return (<div>
  {prefill?.bt && <div className="text-xs text-sky-400 mb-2">Préremplie depuis l'OT {prefill.bt}</div>}
  <Field label="Code équipement"><Inp value={f.eq} onChange={e=>setF({...f,eq:e.target.value})} placeholder="ex: TRAM-004"/></Field>
  <Field label="Nom de l'équipement"><Inp value={f.nom} onChange={e=>setF({...f,nom:e.target.value})}/></Field>
  <Field label="Désignation équipement"><Inp value={f.designation} onChange={e=>setF({...f,designation:e.target.value})}/></Field>
  <div className="mt-3">
   <div className="flex items-center justify-between"><div className="text-xs text-slate-400 font-medium">Pièces demandées ({propres.length})</div>
    <Btn cls="bg-slate-700 hover:bg-slate-600 text-xs" onClick={ajouter}>+ Ajouter une pièce</Btn></div>
   {lignes.length===0 && <div className="text-xs text-slate-500 mt-1">Aucune pièce : ajoutez-en au moins une.</div>}
   {lignes.map((l,i)=>{const p=pieces.find(x=>x.code===l.piece);const manque=p&&p.stock<l.qte;return (
    <div key={i} className="flex gap-1 mt-1 items-center" data-testid="ds-ligne">
     <select aria-label={"Pièce "+(i+1)} value={l.piece} onChange={e=>majLigne(i,{piece:e.target.value})} className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm">
      {pieces.map(p=><option key={p.code} value={p.code}>{p.code} — {p.nom} (stock: {p.stock})</option>)}
     </select>
     <input aria-label={"Quantité "+(i+1)} type="number" min="1" value={l.qte} onChange={e=>majLigne(i,{qte:Number(e.target.value)})} className={"w-20 bg-slate-900 border rounded-lg px-2 py-1.5 text-sm "+(manque?"border-rose-500":"border-slate-700")}/>
     <button type="button" aria-label={"Retirer la pièce "+(i+1)} title="Retirer cette pièce" className="text-rose-400 hover:text-rose-300 px-2" onClick={()=>retirer(i)}>✕</button>
    </div>);})}
   {propres.length>0 && <div className="text-right text-xs text-slate-400 mt-1">Montant estimé : <b>{total.toLocaleString()} DA</b></div>}
   {rupture.length>0 && <div className="text-xs text-rose-400 mt-1">Stock insuffisant pour : {rupture.map(l=>l.pieceNom).join(", ")} — la DS partira « En attente pièce ».</div>}
  </div>
  <Field label="OT associé (optionnel)">
   <select value={f.bt} onChange={e=>setF({...f,bt:e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1">
    <option value="">—</option>{bts.map(b=><option key={b.code} value={b.code}>{b.code}</option>)}
   </select>
  </Field>
  <div className="text-xs text-slate-500 mt-2">Une seule DS pour toutes les pièces. État initial : « Transmis au Magasinier », ou « En attente pièce » si une des pièces manque (l'OT lié reste « En attente pièce » jusqu'au traitement du bon de sortie). Tant que le bon de sortie n'est pas généré, le magasin peut retirer une pièce de la DS.</div>
  {err && <div className="text-xs text-rose-400 text-right mt-1">{err}</div>}
  <div className="flex justify-end mt-3"><Btn onClick={envoyer}>Créer la Demande de Sortie (DS)</Btn></div>
 </div>);
}

export function BRForm({pieces,onSubmit}){
 const [f,setF]=useState({piece:(pieces[0]||{}).code||"",qte:1});
 return (<div>
  <Field label="Pièce / Outillage / Consommable">
   <select value={f.piece} onChange={e=>setF({...f,piece:e.target.value})} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm mt-1">
    {pieces.map(p=><option key={p.code} value={p.code}>{p.code} — {p.nom}</option>)}
   </select>
  </Field>
  <Field label="Quantité retournée"><Inp type="number" min="1" value={f.qte} onChange={e=>setF({...f,qte:Number(e.target.value)})}/></Field>
  <div className="text-xs text-slate-500 mt-2">La quantité sera recréditée automatiquement sur le stock de la pièce.</div>
  <div className="flex justify-end mt-3"><Btn onClick={()=>onSubmit(f)}>Créer le Bon de Retour (BR)</Btn></div>
 </div>);
}


/* =====================================================================
   INDICATEURS DE PERFORMANCE — méthodes de calcul reprises de l'ancienne GMAO
   (Suivi des performances, Équipements, RH, Stock, AMDEC/MBF) et adaptées au
   modèle de données de cette GMAO : DI + OT liés, durées saisies sur l'OT,
   arborescence technique, intervenants (temps individuel), magasin.
   ===================================================================== */

// ajout / retrait des unités, sous le champ (super administrateur) ; les articles déjà enregistrés gardent leur unité
function GestionUnites({liste,onSave}){
 const [ouvert,setOuvert]=useState(false); const [nom,setNom]=useState("");
 function ajouter(){
  const u=nom.trim(); if(!u) return;
  if(!liste.some(x=>x.toLowerCase()===u.toLowerCase())) onSave([...liste,u]);
  setNom("");
 }
 return (<div className="text-xs mt-1">
  <button type="button" className="text-sky-400 underline" onClick={()=>setOuvert(!ouvert)}>Ajouter / retirer des unités</button>
  {ouvert && <div className="mt-1 space-y-1">
   <div className="flex flex-wrap gap-1">{liste.map(u=><span key={u} className="border border-slate-700 rounded-lg px-2 py-0.5">{u} <button type="button" aria-label={"Retirer l’unité "+u} className="text-rose-400" onClick={()=>onSave(liste.filter(x=>x!==u))}>✕</button></span>)}</div>
   <div className="flex gap-2"><input aria-label="Nouvelle unité de stock" maxLength={20} value={nom} onChange={e=>setNom(e.target.value)} placeholder="ex. Litre" className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1"/><Btn onClick={ajouter}>+ Ajouter</Btn></div>
  </div>}
 </div>);
}
