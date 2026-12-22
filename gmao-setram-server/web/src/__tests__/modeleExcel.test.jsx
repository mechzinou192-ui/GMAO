import {it,expect} from "vitest";
import ExcelJS from "exceljs";
import {xlFeuilleModele,modeleDepart} from "../excelModele.js";
it("remplit le modèle relu depuis un fichier, sur 8 colonnes",async()=>{
 const m=new ExcelJS.Workbook(); await m.xlsx.load(await modeleDepart(ExcelJS).xlsx.writeBuffer());
 const wb=new ExcelJS.Workbook();
 xlFeuilleModele(wb,m,{titre:"Stock",colonnes:Array.from({length:8},(_,i)=>({h:"C"+i})),lignes:[["a"],["b"]]});
 const r=new ExcelJS.Workbook(); await r.xlsx.load(await wb.xlsx.writeBuffer()); const ws=r.worksheets[0];
 expect(ws.getCell("A7").value).toBe("Stock — GMAO SETRAM");
 expect(ws.getCell("H7").master.address).toBe("A7");
 expect(ws.getCell("H10").value).toBe("C7");
 expect(ws.getCell("A12").value).toBe("b");
 expect(ws.getImages().length).toBe(1);
});
