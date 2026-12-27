import React,{useState} from "react";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {EditeurProfils} from "../pages/Administration.jsx";

let dernier;
function H(){const [l,setL]=useState([]); dernier=l; return <EditeurProfils profilsPerso={l} setProfilsPerso={setL}/>;}
const caseValide=()=>screen.getByRole("checkbox",{name:/Valide les OT clôturés/});
afterEach(cleanup);

it("donne la validation à un profil de base et la retire",()=>{
 render(<H/>);
 fireEvent.click(screen.getByText("Chargé système",{selector:"b"}));
 expect(caseValide().checked).toBe(false);
 fireEvent.click(caseValide()); fireEvent.click(screen.getByText("Enregistrer"));
 expect(dernier).toEqual([{nom:"Chargé système",surcharge:true,valideOT:true}]);
 fireEvent.click(screen.getByText("Responsable système",{selector:"b"}));
 expect(caseValide().checked).toBe(true);
 fireEvent.click(caseValide()); fireEvent.click(screen.getByText("Enregistrer"));
 expect(dernier).toContainEqual({nom:"Responsable système",surcharge:true,valideOT:false});
});

it("case cochable aussi pour un profil en consultation seulement",()=>{
 render(<H/>);
 fireEvent.click(screen.getByText("Directeur UO",{selector:"b"}));
 fireEvent.click(caseValide()); fireEvent.click(screen.getByText("Enregistrer"));
 expect(dernier).toEqual([{nom:"Directeur UO",surcharge:true,valideOT:true}]);
});
