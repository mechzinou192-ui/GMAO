import {describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,within} from "@testing-library/react";
import React from "react";
import {previsionPieces} from "../lib/previsionPieces.js";
vi.mock("../excel.js",()=>({exporterXlsx:vi.fn()}));
const {SuiviOT}=await import("../pages/SuiviOT.jsx");
const {exporterXlsx}=await import("../excel.js");

const pieces=[{code:"P",nom:"Carte",categorie:"Pièce",stock:0},{code:"C",nom:"Graisse",categorie:"Consommable",stock:0},{code:"O",nom:"Pince",categorie:"Outillage",stock:0}];
const plan={code:"PREV-1",unit:"Alger",eq:"CFO.ALG.SST.01",nom:"Poste",periode:"Mensuel",date:"2027-01-15",taches:["a"],piecesPrevues:[{code:"P",qte:1}],consommables:[{code:"C",qte:2}],outillage:[{code:"O",qte:1}]};

describe("type d'article et filtres du suivi",()=>{
 it("donne le type et ne cumule pas l'outillage",()=>{
  const l=Object.fromEntries(previsionPieces({planning:[plan],pieces,annee:2027}).lignes.map(x=>[x.code,[x.type,x.total]]));
  expect(l).toEqual({P:["Pièce de rechange",12],C:["Consommable",24],O:["Outillage",1]});
 });
 it("filtre le tableau par type et l'export suit le filtre",async()=>{
  render(<SuiviOT nature="preventif" unit="Alger" planning={[plan]} bts={[]} pieces={pieces} onOpenBT={()=>{}} onJustifier={()=>{}} peutJustifier={()=>true}/>);
  fireEvent.click(screen.getByRole("tab",{name:"Prévision des pièces"}));
  const t=screen.getByTestId("table-besoin");
  fireEvent.click(within(t).getByLabelText("Filtrer Type"));
  fireEvent.change(screen.getByLabelText("Chercher une valeur"),{target:{value:"consom"}});
  expect(within(t).getByText("C Graisse")).toBeTruthy();
  expect(within(t).queryByText("P Carte")).toBeNull();
  fireEvent.click(screen.getAllByText(/Exporter Excel/).at(-1));
  expect(exporterXlsx.mock.calls.at(-1)[0].feuilles[0].lignes.map(x=>x[0])).toEqual(["C"]);
 });
});
