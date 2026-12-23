import {describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import React from "react";
vi.mock("../api.js",()=>({api:{uploadFile:vi.fn(async()=>({id:"f1",name:"c.pdf",mime:"application/pdf",size:10})),deleteFile:vi.fn(),fileUrl:(i)=>"/f/"+i}}));
vi.mock("../sync.js",()=>({flushAll:vi.fn(async()=>{})}));
vi.mock("../excel.js",()=>({exporterXlsx:vi.fn()}));
const {ContratsPage}=await import("../pages/Contrats.jsx");
const rempli=()=>{
 fireEvent.change(screen.getByLabelText("Nom / référence du contrat"),{target:{value:"Contrat rames"}});
 fireEvent.change(screen.getByLabelText("Type de contrat"),{target:{value:"Matériel roulant"}});
 fireEvent.change(screen.getByLabelText("Date de début de contrat"),{target:{value:"2026-01-31"}});
 fireEvent.change(screen.getByLabelText("Durée du contrat (mois)"),{target:{value:"36"}});
 fireEvent.change(screen.getByLabelText("Montant du contrat"),{target:{value:"1500000"}});
};
describe("page Contrats",()=>{
 it("refuse l'enregistrement sans pièce jointe, puis crée le contrat Actif avec la pièce",async()=>{
  const rec=[]; const onCreer=vi.fn(async(f)=>({...f,code:"CTR-ALG-2026-001"})); const onSave=vi.fn();
  render(<ContratsPage contrats={rec} unitesEcriture={["ALG"]} userId="u" userNom="U" sa={false} onCreer={onCreer} onSave={onSave} onSupprimer={()=>{}}/>);
  fireEvent.click(screen.getByText(/Nouveau contrat/));
  rempli(); fireEvent.click(screen.getByText("Enregistrer le contrat"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/obligatoire/); expect(onCreer).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Joindre le contrat"),{target:{files:[new File(["x"],"c.pdf",{type:"application/pdf"})]}});
  expect(screen.getByTestId("dates-contrat").textContent).toMatch(/31\/01\/2029.*31\/01\/2028/);
  fireEvent.click(screen.getByText("Enregistrer le contrat"));
  await waitFor(()=>expect(onSave).toHaveBeenCalled());
  expect(onCreer.mock.calls[0][0].etat).toBe("Incomplet");
  expect(onSave.mock.calls[0][0]).toMatchObject({etat:"Actif",montant:1500000,dureeMois:36,fichiers:[{id:"f1"}]});
 });
 it("refuse un fichier Excel",()=>{
  render(<ContratsPage contrats={[]} unitesEcriture={["ALG"]} userId="u" userNom="U" sa={false} onCreer={()=>{}} onSave={()=>{}} onSupprimer={()=>{}}/>);
  fireEvent.click(screen.getByText(/Nouveau contrat/));
  fireEvent.change(screen.getByLabelText("Joindre le contrat"),{target:{files:[new File(["x"],"c.xlsx")]}});
  expect(screen.getByRole("alert").textContent).toMatch(/Word.*PDF/);
 });
 it("en lecture seule : liste sans bouton de création",()=>{
  const c={code:"CTR-ALG-2026-001",unit:"ALG",nom:"N",type:"Hors matériel roulant",dateDebut:"2026-01-01",dureeMois:12,montant:10,etat:"Actif",fichiers:[{id:"a",nom:"c.pdf",mime:"application/pdf"}]};
  render(<ContratsPage contrats={[c]} unitesEcriture={[]} userId="u" userNom="U" sa={false} onCreer={()=>{}} onSave={()=>{}} onSupprimer={()=>{}}/>);
  expect(screen.queryByText(/Nouveau contrat/)).toBeNull(); expect(screen.getByTestId("contrat-CTR-ALG-2026-001")).toBeTruthy();
 });
});
