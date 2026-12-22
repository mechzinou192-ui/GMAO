// Export à partir d'un modèle .xlsx importé. Repère {{tableau}} en colonne A = ligne des en-têtes ;
// ligne suivante = style des données, celle d'après = style d'une ligne sur deux.
import {xlToDate,xlFR,XL,XL_LOGO} from "./excel.js";
const copie=(s)=>JSON.parse(JSON.stringify(s||{}));
const colNum=(l)=>[...l].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
export function ligneTableau(ws){
 for(let r=1;ws&&r<=Math.min(ws.rowCount,100);r++) if(String(ws.getCell(r,1).value||"").trim()==="{{tableau}}") return r;
 return 0;
}
export function xlFeuilleModele(wb,modele,f){
 const src=modele.worksheets[0], T=ligneTableau(src), cols=f.colonnes, n=cols.length, lignes=f.lignes||[];
 if(!T) throw new Error("Modèle : repère {{tableau}} introuvable en colonne A.");
 const ws=wb.addWorksheet(String(f.nom||f.titre).replace(/[\\\/\?\*\[\]:]/g,"-").slice(0,31),{views:[{showGridLines:false}],pageSetup:{...copie(src.pageSetup),printArea:undefined,printTitlesRow:T+":"+T}});
 ws.headerFooter=copie(src.headerFooter);
 const zones=(src.model.merges||[]).map(z=>{const [,a,b,c,d]=z.match(/([A-Z]+)(\d+):([A-Z]+)(\d+)/);return {l:colNum(a),t:+b,r:colNum(c),b:+d};}).filter(z=>z.b<T);
 const large=Math.max(1,src.columnCount,...zones.map(z=>z.r));
 const srcW=(i)=>src.getColumn(i).width||9;
 for(let i=1;i<=Math.max(n,large);i++){
  const c=cols[i-1]; let w=srcW(i);
  if(c) w=c.w||Math.max(14,Math.min(c.max||46,lignes.reduce((m,r)=>Math.max(m,String(r[i-1]??"").length*1.15+2),String(c.h).length*1.15+3)));
  ws.getColumn(i).width=w;
 }
 const now=new Date(), mots={titre:f.titreDoc||f.titre,feuille:f.titre,date:xlFR(now),lignes:lignes.length};
 const remplir=(v)=>typeof v==="string"?v.replace(/\{\{(titre|feuille|date|lignes)\}\}/g,(_,k)=>mots[k]):v?.richText?remplir(v.richText.map(x=>x.text).join("")):v;
 for(let r=1;r<T;r++){
  ws.getRow(r).height=src.getRow(r).height;
  for(let c=1;c<=large;c++){const s=src.getCell(r,c), d=ws.getCell(r,c); d.style=copie(s.style); if(!s.isMerged||s.master===s) d.value=remplir(s.value);}
 }
 // les zones qui vont jusqu'au bord droit du modèle s'étirent avec le tableau
 zones.forEach(z=>ws.mergeCells(z.t,z.l,z.b,z.r===large&&n>large?n:z.r));
 // images : taille d'origine conservée
 src.getImages().forEach(({imageId,range})=>{
  const img=modele.getImage(Number(imageId)), {tl,br}=range;
  const x=(a)=>{let p=(a.nativeColOff||0)/9525; for(let i=1;i<=a.nativeCol;i++) p+=srcW(i)*7+5; return p;};
  const y=(a)=>{let p=(a.nativeRowOff||0)/9525; for(let i=1;i<=a.nativeRow;i++) p+=(src.getRow(i).height||15)*4/3; return p;};
  const ext=range.ext||{width:x(br)-x(tl),height:y(br)-y(tl)};
  ws.addImage(wb.addImage({buffer:img.buffer,extension:img.extension}),{tl:{nativeCol:tl.nativeCol,nativeColOff:tl.nativeColOff,nativeRow:tl.nativeRow,nativeRowOff:tl.nativeRowOff},ext,editAs:"oneCell"});
 });
 const style=(r)=>copie(src.getCell(r,1).style);
 const entete=style(T), pair=style(T+1), impair=src.getCell(T+2,1).fill?style(T+2):pair;
 ws.getRow(T).height=src.getRow(T).height||22;
 cols.forEach((c,i)=>{const d=ws.getCell(T,i+1); d.style=copie(entete); d.value=c.h;});
 lignes.forEach((ligne,ri)=>cols.forEach((c,i)=>{
  const d=ws.getCell(T+1+ri,i+1), t=c.t||"txt"; let v=ligne[i]??""; d.style=copie(ri%2?impair:pair);
  if(v===""&&f.vide) v=f.vide;
  else if(t==="date"||t==="datetime"){const x=xlToDate(v); if(x){v=x; d.numFmt=t==="date"?"dd/mm/yyyy":"dd/mm/yyyy hh:mm";}}
  else if(["num","dec","pct"].includes(t)&&v!==""&&!isNaN(Number(v))){v=Number(v); d.numFmt=t==="num"?"#,##0":t==="dec"?"#,##0.00":'0"%"';}
  d.value=v; d.alignment={...d.alignment,wrapText:true,vertical:"middle"};
 }));
 ws.autoFilter={from:{row:T,column:1},to:{row:T,column:n}};
}
// Modèle de départ, aux couleurs SETRAM, à modifier dans Excel
export function modeleDepart(ExcelJS){
 const wb=new ExcelJS.Workbook(), ws=wb.addWorksheet("Modèle",{pageSetup:{orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0}});
 ws.columns=Array(6).fill({width:18});
 ws.addImage(wb.addImage({base64:XL_LOGO,extension:"png"}),{tl:{col:2.4,row:0.1},ext:{width:141,height:82}});
 const font=(o)=>({name:XL.font,size:11,...o}), fond=(a)=>({type:"pattern",pattern:"solid",fgColor:{argb:a}});
 const ligne=(r,v,o)=>{ws.mergeCells(r,1,r,6); Object.assign(ws.getCell(r,1),{value:v,alignment:{horizontal:"center",vertical:"middle"},...o});};
 ligne(6,"Référence : Site-Structure-Type Doc-00xx-20xx — Date : {{date}}",{font:font()});
 ligne(7,"{{titre}} — GMAO SETRAM",{font:font({bold:true,color:{argb:XL.navy}})});
 ligne(8,"{{feuille}} • {{lignes}} ligne(s)",{font:font({color:{argb:XL.blanc}}),fill:fond(XL.navy)});
 Object.assign(ws.getCell("A10"),{value:"{{tableau}}",font:font({bold:true,color:{argb:XL.blanc}}),fill:fond(XL.navy),alignment:{horizontal:"center",vertical:"middle"}});
 [[11,XL.blanc],[12,XL.zebra]].forEach(([r,a])=>{const h={style:"hair",color:{argb:XL.hair}}; Object.assign(ws.getCell(r,1),{font:font(),fill:fond(a),border:{top:h,bottom:h,left:h,right:h}});});
 return wb;
}
