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

const {ValidationDG}=await import("../pages/ValidationDG.jsx");
describe("filtres de la Validation",()=>{
 it("« Tout valider » ne valide que les lignes affichées",()=>{
  const ot=(code,eq)=>({code,eq,nom:code,etat:"Clôturé",validationDG:{etat:"À valider"}});
  const onSaveOT=vi.fn(); vi.spyOn(window,"confirm").mockReturnValue(true);
  render(<ValidationDG user="u" bts={[ot("OT-1","A"),ot("OT-2","A"),ot("OT-3","B")]} equipements={[]} planning={[]} treeStruct={{}} uniteDe={()=>"Alger"} systemeDe={(e)=>e} onSaveOT={onSaveOT} valideRef={false}/>);
  fireEvent.click(screen.getByLabelText("Filtrer Système"));
  fireEvent.change(screen.getByLabelText("Chercher une valeur"),{target:{value:"a"}});
  fireEvent.click(screen.getByText("Tout valider"));
  expect(onSaveOT.mock.calls.map(c=>c[0].code)).toEqual(["OT-1","OT-2"]);
 });
});
