import {describe,it,expect} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import React from "react";
import {PlanForm} from "../pages/Preventif.jsx";

describe("pièces d'un plan préventif",()=>{
 it("propose de choisir une pièce du magasin et l'ajoute à la liste",()=>{
  render(<PlanForm mode="add" systemsList={[["CFO","Courant fort"]]} equipements={[]} inter={[]} onSubmit={()=>{}}
   pieces={[{code:"P-1",nom:"Fusible",categorie:"Pièce",prix:10}]}/>);
  expect(screen.getByText(/Pièces à prévoir/)).toBeTruthy();
  fireEvent.click(screen.getByText("+ Ajouter / modifier une pièce"));
  fireEvent.change(screen.getByDisplayValue("— Choisir —"),{target:{value:"P-1"}});
  fireEvent.click(screen.getAllByText("+ Ajouter").at(-1));
  expect(screen.getByText(/P-1 — Fusible × 1/)).toBeTruthy();
 });
});
