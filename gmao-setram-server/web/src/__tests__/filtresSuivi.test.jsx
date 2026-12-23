import {describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import React from "react";
vi.mock("../api.js",()=>({api:{fileUrl:(i)=>"/f/"+i}}));
vi.mock("../sync.js",()=>({flushAll:vi.fn()}));
vi.mock("../excel.js",()=>({exporterXlsx:vi.fn()}));
const {ContratsPage}=await import("../pages/Contrats.jsx");
const c=(code,nom,dateDebut,montant)=>({code,unit:"Alger",nom,type:"Hors matériel roulant",dateDebut,dureeMois:12,montant,etat:"Actif",fichiers:[]});
const codes=()=>screen.getAllByTestId(/^contrat-CTR/).map(x=>x.getAttribute("data-testid").slice(-1));
describe("filtres d'en-tête des contrats",()=>{
 it("trie les dates et montants par valeur et filtre par recherche",()=>{
  render(<ContratsPage contrats={[c("CTR-1","Zeta","2027-01-05",9000),c("CTR-2","Alpha","2025-03-20",10000)]} unitesEcriture={[]} sa={false}/>);
  const trier=(col,sens)=>{fireEvent.click(screen.getByLabelText("Filtrer "+col)); fireEvent.click(screen.getByText(sens));};
  trier("Début","↑ Trier A → Z"); expect(codes()).toEqual(["2","1"]);
  trier("Montant","↓ Trier Z → A"); expect(codes()).toEqual(["2","1"]);
  trier("Nom / référence","↑ Trier A → Z"); expect(codes()).toEqual(["2","1"]);
  fireEvent.click(screen.getByLabelText("Filtrer Nom / référence"));
  fireEvent.change(screen.getByLabelText("Chercher une valeur"),{target:{value:"zet"}});
  expect(codes()).toEqual(["1"]);
 });
});

const {RapportsPage}=await import("../pages/Rapports.jsx");
describe("filtres d'en-tête des rapports d'activité",()=>{
 it("trie la période dans le temps et non par nom de mois",()=>{
  const r=(code,periode)=>({code,unit:"Alger",periode,titre:code,etat:"Brouillon",fichiers:[]});
  render(<RapportsPage rapports={[r("RAP-1","2026-11"),r("RAP-2","2026-10")]} role="lecture" unitesUO={[]} sa={false} setOuvert={()=>{}}/>);
  const ordre=()=>screen.getAllByTestId(/^rapport-RAP/).map(x=>x.getAttribute("data-testid").slice(-1));
  fireEvent.click(screen.getByLabelText("Filtrer Période")); fireEvent.click(screen.getByText("↑ Trier A → Z"));
  expect(ordre()).toEqual(["2","1"]);
 });
});
