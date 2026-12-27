import {describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import React from "react";
import {lignesOT,tachesNonRealisees,topCauses,vuePeriode} from "../lib/suiviOT.js";
import {noterSautees,visitesSautees} from "../lib/suiviPreventif.js";
import {previsionPieces} from "../lib/previsionPieces.js";
import {controleProfil} from "../../../server/src/profils-core.js";
vi.mock("../excel.js",()=>({exporterXlsx:vi.fn()}));
const {SuiviOT}=await import("../pages/SuiviOT.jsx");

const plan={code:"PREV-1",unit:"Alger",sys:"CFO",eq:"CFO.ALG.SST.01",nom:"Poste",periode:"Mensuel",date:"2026-01-15",taches:["a"],assignes:["A"]};
const ot=(code,etat,echeance,plus={})=>({code,plan:"PREV-1",type:"Préventive",eq:plan.eq,nom:"Poste",etat,echeance,taches:[],...plus});

describe("visites sautées",()=>{
 it("sont comptées puis mémorisées à la clôture sans doublon",()=>{
  expect(visitesSautees(plan,[plan],"2026-04-20")).toEqual(["2026-02-15","2026-03-15","2026-04-15"]);
  const apres=noterSautees(plan,{...plan,date:"2026-05-20"},[plan],"OT-1","2026-04-20");
  expect(apres.manquees).toHaveLength(3);
  expect(noterSautees({...plan,manquees:apres.manquees},{},[plan],"OT-1","2026-04-20").manquees).toBeUndefined();
 });
});

describe("vue d'une période",()=>{
 const bts=[ot("A","Clôturé","2026-03-05",{dateCloture:"2026-03-05 10:00"}),
  ot("B","Clôturé","2026-02-10",{dateCloture:"2026-03-20 10:00"}),
  ot("C","En attente pièce","2026-03-10"),
  ot("D","En cours","2026-03-12",{taches:[{lib:"graisser",res:"NOK",com:"pas de graisse"}]})];
 const l=lignesOT({bts,planning:[],aujourdhui:"2026-03-25"});
 const v=vuePeriode(l,{du:"2026-03-01",au:"2026-03-31",aujourdhui:"2026-03-25"});
 it("sépare attente pièce, autres causes et rattrapés",()=>{
  expect(v.piece.map(x=>x.ot)).toEqual(["C"]);
  expect(v.autre.map(x=>x.ot)).toEqual(["D"]);
  expect(v.recuperes.map(x=>x.ot)).toEqual(["B"]);   // prévu en février, rattrapé en mars
  expect(v.bilan).toMatchObject({planifies:3,aTemps:1,nonRealises:2,tauxPiece:33.3,sansJustif:2});
 });
 it("liste les tâches non réalisées et les causes",()=>{
  expect(tachesNonRealisees(v.prevues)).toMatchObject([{ot:"D",justif:"pas de graisse"}]);
  expect(topCauses([...v.piece,...v.autre])).toMatchObject([{cause:"Non justifié",n:2,part:100}]);
 });
});

describe("droits de justification (serveur)",()=>{
 const u=(role)=>({role,droits:{Alger:{systems:["*"],volets:[2,3]}}});
 const j=(categorie)=>({categorie,cause:"Autre",causeAutre:"grève",com:"x",...(categorie==="piece"?{blocage:"Service Achats"}:{})});
 const ecrire=(role,etat,categorie)=>controleProfil(u(role),"bts",{etat,taches:[]},{etat,taches:[],justif:j(categorie)});
 it("réserve l'attente pièce à l'administrateur UO et le reste au chargé",()=>{
  expect(ecrire("Administrateur UO","En attente pièce","piece")).toBeNull();
  expect(ecrire("Chargé système","En attente pièce","piece")).toMatch(/administrateur UO/);
  expect(ecrire("Chargé système","En attente pièce","autre")).toMatch(/administrateur UO/);
  expect(ecrire("Chargé système","En cours","autre")).toBeNull();
  expect(ecrire("Administrateur UO","En cours","autre")).toMatch(/chargé/);
  expect(ecrire("Technicien","En cours","autre")).toBeTruthy();
  expect(controleProfil(u("Chargé système"),"planning",{code:"P"},{code:"P",justifs:{"2026-01-01":j("autre")}})).toBeNull();
  expect(controleProfil(u("Technicien"),"planning",{code:"P"},{code:"P",justifs:{"2026-01-01":j("autre")}})).toBeTruthy();
 });
});

describe("délai de 7 jours et « Autre »",()=>{
 const rendre=(echeance,cloture)=>render(<SuiviOT nature="correctif" unit="Alger" bts={[ot("K","Clôturé",echeance,{type:"Corrective",plan:"",dateCloture:cloture,dateGeneration:echeance})]} dis={[{code:"DI-1",eq:plan.eq,typeMaintenance:"Corrective",dateCreation:echeance+" 08:00",etat:"Traité"}]} onOpenBT={()=>{}} onJustifier={()=>{}} peutJustifier={()=>true}/>);
 it("correctif : ne demande rien à 2 jours, demande à 3 jours",()=>{
  const a=rendre("2020-01-01","2020-01-03"); fireEvent.click(screen.getByText("Tout"));
  expect(screen.queryByText("Justifier")).toBeNull(); a.unmount();
  rendre("2020-01-01","2020-01-04"); fireEvent.click(screen.getByText("Tout"));
  expect(screen.getByText("Justifier")).toBeTruthy();
  expect(screen.getByText("OT générés")).toBeTruthy(); expect(screen.getByText("DI créées")).toBeTruthy();
  expect(screen.queryByRole("tab",{name:"Tâches non réalisées"})).toBeNull();
 });
 it("oblige à préciser « Autre »",()=>{
  rendre("2020-01-01","2020-02-01"); fireEvent.click(screen.getByText("Tout")); fireEvent.click(screen.getByText("Justifier"));
  fireEvent.change(screen.getByLabelText("Cause"),{target:{value:"Autre"}});
  fireEvent.change(screen.getByLabelText("Commentaire"),{target:{value:"x"}});
  expect(screen.getByText("Enregistrer").closest("button").disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Précisez la cause (obligatoire)"),{target:{value:"grève"}});
  expect(screen.getByText("Enregistrer").closest("button").disabled).toBe(false);
 });
});

describe("retard correctif",()=>{
 const c=(plus)=>lignesOT({nature:"correctif",aujourdhui:"2026-03-20",bts:[ot("K","En cours","2026-04-30",{type:"Corrective",plan:"",dateGeneration:"2026-03-01 08:00",...plus})]})[0];
 it("va de la création du BT à l'intervention, sans date planifiée",()=>{
  expect(c({dateIntervention:"2026-03-08"})).toMatchObject({echeance:"2026-03-01",faitLe:"2026-03-08",retard:7});
  expect(c({})).toMatchObject({retard:19,statut:"Non réalisé — autre cause"});
  expect(c({etat:"En attente pièce",dateIntervention:"2026-03-02"})).toMatchObject({faitLe:"",retard:19});
  expect(c({dateGeneration:"2026-03-20 08:00"}).statut).toBe("En cours (dans la tolérance)");
 });
});

describe("rattrapés hors période",()=>{
 it("liste les OT de la période rattrapés après sa fin",()=>{
  const l=lignesOT({aujourdhui:"2026-05-01",bts:[ot("H","Clôturé","2026-03-10",{dateCloture:"2026-04-05 10:00"}),ot("I","Clôturé","2026-03-10",{dateCloture:"2026-03-20 10:00"})]});
  const v=vuePeriode(l,{du:"2026-03-01",au:"2026-03-31",aujourdhui:"2026-05-01"});
  expect(v.rattrapesHors.map(x=>x.ot)).toEqual(["H"]);
  expect(v.recuperes.map(x=>x.ot)).toEqual(["I"]);
 });
});

describe("seuils d'affichage des rattrapés",()=>{
 const rattrapes=(nature,jours)=>{
  const fin="2026-03-"+String(1+jours).padStart(2,"0");
  const plus=nature==="correctif"?{type:"Corrective",plan:"",dateGeneration:"2026-03-01"}:{};
  return vuePeriode(lignesOT({nature,aujourdhui:"2026-04-01",bts:[ot("R","Clôturé","2026-03-01",{dateCloture:fin,...plus})]}),{du:"2026-03-01",au:"2026-03-31",aujourdhui:"2026-04-01"}).recuperes.length;
 };
 it("préventif à partir de 7 jours, correctif à partir de 2 jours",()=>{
  expect([rattrapes("preventif",6),rattrapes("preventif",7)]).toEqual([0,1]);
  expect([rattrapes("correctif",1),rattrapes("correctif",2)]).toEqual([0,1]);
 });
});

describe("décompte sans OT oublié",()=>{
 it("échéance + en cours + rattrapés + retard = total",()=>{
  const c=(code,etat,cree,fin)=>ot(code,etat,cree,{type:"Corrective",plan:"",dateGeneration:cree,...(fin?{dateCloture:fin}:{})});
  const l=lignesOT({nature:"correctif",aujourdhui:"2026-03-20",bts:[c("A","Clôturé","2026-03-01","2026-03-02"),c("B","En cours","2026-03-19"),c("C","Clôturé","2026-03-01","2026-03-05"),c("D","En cours","2026-03-01")]});
  const v=vuePeriode(l,{du:"2026-03-01",au:"2026-03-31",aujourdhui:"2026-03-20"});
  expect([v.bilan.aTemps,v.bilan.enCours,v.recuperes.length,v.bilan.nonRealises]).toEqual([1,1,1,1]);
 });
});

describe("prévision des pièces",()=>{
 it("utilise la consommation réelle et signale les écarts",()=>{
  const p={...plan,date:"2027-01-15",piecesPrevues:[{code:"F",qte:1}]};
  const bts=[ot("A","Clôturé","2026-01-15",{dateCloture:"2026-01-15",pieces:[{code:"F",qte:2},{code:"J",qte:1}]})];
  const r=previsionPieces({planning:[p],bts,pieces:[{code:"F",nom:"Fusible",stock:4}],annee:2027});
  expect(r.lignes.find(x=>x.code==="F")).toMatchObject({total:24,stock:4,manque:20});
  expect(r.ecarts.map(e=>e.code).sort()).toEqual(["F","J"]);
 });
});

describe("écran",()=>{
 it("justifie un OT et ouvre tous les onglets",()=>{
  const enregistrer=vi.fn();
  render(<SuiviOT nature="preventif" unit="Alger" planning={[]} bts={[ot("C","En attente pièce","2020-01-01")]} onOpenBT={()=>{}} onJustifier={enregistrer} peutJustifier={()=>true}/>);
  fireEvent.click(screen.getByText("Tout"));
  fireEvent.click(screen.getByText("Justifier"));
  fireEvent.change(screen.getByLabelText("Lieu du blocage"),{target:{value:"Service Achats"}});
  fireEvent.change(screen.getByLabelText("Cause"),{target:{value:"Livraison en attente"}});
  fireEvent.change(screen.getByLabelText("Commentaire"),{target:{value:"commande passée"}});
  fireEvent.click(screen.getByText("Enregistrer"));
  expect(enregistrer.mock.calls[0][1]).toMatchObject({categorie:"piece",blocage:"Service Achats"});
  for(const t of ["Non réalisés","Rattrapés","Tâches non réalisées","Top causes","Prévision des pièces"]) fireEvent.click(screen.getByRole("tab",{name:t}));
 });
});
