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
