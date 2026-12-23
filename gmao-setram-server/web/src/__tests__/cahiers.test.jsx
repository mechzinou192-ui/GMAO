import {describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import React from "react";
vi.mock("../api.js",()=>({api:{annuaire:vi.fn(async()=>({users:[{id:"u1",nom:"Karim B.",role:"Chargé système"},{id:"u2",nom:"Sara M.",role:"Directeur DG"}]})),uploadFile:vi.fn(async()=>({id:"f1",name:"cdc.pdf",mime:"application/pdf",size:5})),deleteFile:vi.fn(),fileUrl:(i)=>"/f/"+i}}));
vi.mock("../sync.js",()=>({flushAll:vi.fn(async()=>{})}));
vi.mock("../excel.js",()=>({exporterXlsx:vi.fn()}));
const {CahiersSection}=await import("../pages/Cahiers.jsx");
const cahier={code:"CDC-ALG-2026-001",unit:"ALG",nom:"Rames",type:"Matériel roulant",createurId:"u1",createur:"Karim B.",dateRedaction:"2026-01-10",dateTransmissionAchats:"2026-01-20",destinataires:[],fichiers:[],reserves:[],etat:"En cours"};
describe("cahiers des charges",()=>{
 it("crée un cahier avec le créateur choisi dans la liste des utilisateurs",async()=>{
  const onCreer=vi.fn(async(f)=>({...f,code:"CDC-ALG-2026-001"}));
  render(<CahiersSection cahiers={[]} unitesEcriture={["ALG"]} sa={false} onCreer={onCreer} onSave={()=>{}} onSupprimer={()=>{}}/>);
  fireEvent.click(screen.getByText(/Nouveau cahier des charges/));
  await screen.findByText("Karim B. (Chargé système)");
  fireEvent.change(screen.getByLabelText("Nom / référence du contrat"),{target:{value:"Rames"}});
  fireEvent.change(screen.getByLabelText("Type du cahier"),{target:{value:"Matériel roulant"}});
  fireEvent.change(screen.getByLabelText("Créateur du cahier des charges"),{target:{value:"u1"}});
  fireEvent.change(screen.getByLabelText("Date de rédaction"),{target:{value:"2026-01-10"}});
  fireEvent.change(screen.getByLabelText("Procédure"),{target:{value:"Consultation"}});
  fireEvent.change(screen.getByLabelText("Date de transmission aux achats"),{target:{value:"2026-01-20"}});
  fireEvent.click(screen.getByText("Créer le cahier des charges"));
  await waitFor(()=>expect(onCreer).toHaveBeenCalled());
  expect(onCreer.mock.calls[0][0]).toMatchObject({createurId:"u1",createur:"Karim B.",etat:"Envoyé aux achats",reserves:[]});
 });
 it("ajoute des destinataires (liste + saisie à la main), puis réserve n°1, clôture bloquée tant qu'elle est ouverte",async()=>{
  const onSave=vi.fn(); let c=cahier;
  const {rerender}=render(<CahiersSection cahiers={[c]} unitesEcriture={["ALG"]} sa={false} onCreer={()=>{}} onSave={onSave} onSupprimer={()=>{}}/>);
  fireEvent.click(screen.getByTestId("cahier-CDC-ALG-2026-001"));
  await screen.findByText("Sara M. (Directeur DG)");
  fireEvent.change(screen.getByLabelText("Ajouter un destinataire"),{target:{value:"u2"}});
  expect(onSave.mock.calls[0][0].destinataires).toEqual([{id:"u2",nom:"Sara M."}]);
  fireEvent.change(screen.getByLabelText("Destinataire saisi à la main"),{target:{value:"Bureau d'études X"}});
  fireEvent.click(screen.getByText("Ajouter"));
  expect(onSave.mock.calls[1][0].destinataires).toEqual([{nom:"Bureau d'études X"}]);
  await waitFor(()=>expect(screen.getByText(/\+ Réserve n°1/).disabled).toBe(false));
  fireEvent.click(screen.getByText(/\+ Réserve n°1/));
  expect(onSave.mock.calls[2][0].reserves).toHaveLength(1);
  c={...cahier,reserves:[{numero:1,dateRemise:"2026-02-01"}]}; rerender(<CahiersSection cahiers={[c]} unitesEcriture={["ALG"]} sa={false} onCreer={()=>{}} onSave={onSave} onSupprimer={()=>{}}/>);
  expect(screen.getByText("Clôturer le cahier des charges").disabled).toBe(true);
  expect(screen.getByText(/\+ Réserve n°2/).disabled).toBe(true);
 });
});

describe("clôture d'un cahier",()=>{
 it("exige toutes les versions",async()=>{
  const {versionsManquantes,controleCahier}=await import("../../../server/src/cahiers-core.js");
  const c={...cahier,etat:"Clôturé",dateSortieFinale:"2026-03-01",fichiers:[{id:"a",version:0}],reserves:[{numero:1,dateRemise:"2026-02-01",dateFinTraitement:"2026-02-10"}]};
  expect(versionsManquantes(c).length).toBe(3);
  expect(controleCahier({...c,etat:"En cours"},c)).toMatch(/Clôture impossible/);
  const complet={...c,fichiers:[...c.fichiers,{id:"b",version:1,nature:"reserve"},{id:"c",version:1},{id:"d",version:1,nature:"final"}]};
  expect(controleCahier({...c,etat:"En cours"},complet)).toBeNull();
 });
});
