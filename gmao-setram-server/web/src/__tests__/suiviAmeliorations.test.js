import {describe,it,expect} from "vitest";
import {lignesOT} from "../lib/suiviOT.js";
import {controleJustif} from "../../../server/src/justif-core.js";

describe("délais à l'heure près (correctif)",()=>{
 const h=(heureIntervention)=>lignesOT({nature:"correctif",aujourdhui:"2026-03-20",bts:[{code:"K",type:"Corrective",etat:"En cours",eq:"E",dateGeneration:"2026-03-01 08:00",dateIntervention:"2026-03-03",heureIntervention}]})[0];
 it("47 h n'est pas rattrapé, 49 h l'est",()=>{
  const debut=new Date("2026-03-01T08:00Z"), a=(n)=>new Date(debut.getTime()+n*36e5).toTimeString().slice(0,5);
  expect(h(a(47))).toMatchObject({heures:47,statut:"Réalisé dans l'échéance"});
  expect(h(a(49))).toMatchObject({heures:49,statut:"Rattrapé"});
 });
});

describe("validation des justifications",()=>{
 const j={categorie:"autre",cause:"Absence ou congé",com:"x"}, v={...j,validation:{statut:"acceptée"}};
 const ecrire=(def,apres)=>controleJustif(def,"bts",{justif:j},{justif:apres});
 it("réservée aux responsables, motif obligatoire au renvoi",()=>{
  expect(ecrire({valideOT:true},v)).toBeNull();
  expect(ecrire({cloture:true},v)).toMatch(/responsables/);
  expect(ecrire({valideOT:true},{...j,validation:{statut:"renvoyée"}})).toMatch(/motif/);
  expect(ecrire({cloture:true},{...v,com:"y"})).toMatch(/de nouveau/);
 });
});
