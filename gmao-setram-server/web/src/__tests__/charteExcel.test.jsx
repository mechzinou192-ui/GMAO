import {describe,it,expect,vi} from "vitest";
import ExcelJS from "exceljs";
let excel=null;
vi.mock("../marque.js",()=>({marque:()=>({excel,police:null,logo:null})}));
const {xlConstruire}=await import("../excel.js");
const cfg={feuilles:[{titre:"T",colonnes:[{h:"A",w:60},{h:"B",w:20}],lignes:[["x","y"]]}]};
const feuille=()=>xlConstruire(cfg,ExcelJS).worksheets[0];
describe("charte Excel",()=>{
 it("applique les réglages puis revient à l'origine",()=>{
  excel={principal:"#ffee00",reference:"REF-1",suffixe:"",date:false,orientation:"portrait"};
  let ws=feuille();
  expect(ws.getCell("A11").fill.fgColor.argb).toBe("FFFFEE00");
  expect(ws.getCell("A14").font.color.argb).toBe("FF000000");
  expect(ws.getCell("A8").value).toBe("Référence : REF-1");
  expect(ws.getCell("A9").value).toBe("T");
  expect(ws.pageSetup.orientation).toBe("portrait");
  excel=null; ws=feuille();
  expect(ws.getCell("A11").fill.fgColor.argb).toBe("FF2B3593");
  expect(ws.getCell("A14").font.color.argb).toBe("FFFFFFFF");
  expect(ws.getCell("A9").value).toBe("T — GMAO SETRAM");
 });
});
