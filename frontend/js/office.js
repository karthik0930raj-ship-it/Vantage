/* =====================================================================
   OFFICE EXPORTS — zero-dependency .xlsx and .pptx generation.
   A minimal ZIP (stored entries) plus the OOXML parts Excel and PowerPoint
   require. Analysis exports are coherent, frozen value snapshots. They
   never mix recalculating DCF formulas with stale scenario/comps outputs.
   Pure builders return Uint8Array — no DOM — so node tests cover them.
   ===================================================================== */
import {caseSheets} from './msft.js';
const CRC_TABLE=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u8){let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC_TABLE[(c^u8[i])&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
const te=new TextEncoder();

/* Minimal ZIP: stored (no compression) — every consumer (Excel, PowerPoint,
   unzip, Office viewers) accepts method 0. */
export function zip(files){ // files: [{name, data:Uint8Array|string}]
  const enc=f=>typeof f.data==='string'?te.encode(f.data):f.data;
  const locals=[],centers=[];let offset=0;
  const dosTime=d=>{const dt=new Date();return{t:(dt.getHours()<<11)|(dt.getMinutes()<<5)|(dt.getSeconds()>>1),d:((dt.getFullYear()-1980)<<9)|((dt.getMonth()+1)<<5)|dt.getDate()}};
  const {t,d}=dosTime();
  for(const f of files){
    const data=enc(f),name=te.encode(f.name),crc=crc32(data);
    const lh=new Uint8Array(30+name.length),lv=new DataView(lh.buffer);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0,true);lv.setUint16(8,0,true);
    lv.setUint16(10,t,true);lv.setUint16(12,d,true);lv.setUint32(14,crc,true);
    lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);
    lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);lh.set(name,30);
    locals.push(lh,data);
    const ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0,true);cv.setUint16(10,0,true);
    cv.setUint16(12,t,true);cv.setUint16(14,d,true);cv.setUint32(16,crc,true);
    cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);
    cv.setUint16(28,name.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);
    cv.setUint16(34,0,true);cv.setUint16(36,0,true);cv.setUint32(38,0,true);cv.setUint32(42,offset,true);ch.set(name,46);
    centers.push(ch);offset+=lh.length+data.length;
  }
  const cdSize=centers.reduce((s,c)=>s+c.length,0);
  const eocd=new Uint8Array(22),ev=new DataView(eocd.buffer);
  ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
  ev.setUint32(12,cdSize,true);ev.setUint32(16,offset,true);
  const total=offset+cdSize+22,out=new Uint8Array(total);let p=0;
  for(const chunk of [...locals,...centers,eocd]){out.set(chunk,p);p+=chunk.length}
  return out;
}
const xmlEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colName=i=>{let s='';i++;while(i){i--;s=String.fromCharCode(65+i%26)+s;i=Math.floor(i/26)}return s};

/* XLSX ----------------------------------------------------------------
   sheets: [{name, rows:[[cell,...],...]}] where a cell is a number, a
   string, or {f:'formula WITHOUT =', v:cachedNumber, style?}. */
export function xlsxBuild(sheets,{frozen=false}={}){
  const ct=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>','<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    ...sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`),
    '</Types>'].join('');
  const wb=[`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets>',...sheets.map((s,i)=>`<sheet name="${xmlEsc(s.name.slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`),`</sheets><calcPr calcId="191029" fullCalcOnLoad="${!frozen}"/></workbook>`].join('');
  const wbRels=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`),
    `<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,'</Relationships>'].join('');
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><color rgb="FF1256B8"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf xfId="0" fontId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" fontId="2" applyFont="1"/><xf xfId="0" fontId="2" applyFont="1" numFmtId="10" applyNumberFormat="1"/><xf xfId="0" numFmtId="10" applyNumberFormat="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`;
  const files=[{name:'[Content_Types].xml',data:ct},{name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
    {name:'xl/workbook.xml',data:wb},{name:'xl/_rels/workbook.xml.rels',data:wbRels},{name:'xl/styles.xml',data:styles}];
  sheets.forEach((sheet,si)=>{
    const body=sheet.rows.map((row,ri)=>{
      const cells=(row||[]).map((c,ci)=>{
        if(c==null||c==='')return '';
        const ref=`${colName(ci)}${ri+1}`,style=typeof c==='object'&&c.style?` s="${c.style}"`:'';
        if(c.resultText)return `<c r="${ref}" t="str"><f>${xmlEsc(c.f)}</f><v>${xmlEsc(c.resultText)}</v></c>`;
        if(Number.isFinite(c.number))return `<c r="${ref}"${style}><v>${c.number}</v></c>`;
        if(typeof c==='object'&&c.f!=null)return `<c r="${ref}"${style}><f>${xmlEsc(c.f)}</f><v>${Number.isFinite(+c.v)?+c.v:0}</v></c>`;
        if(typeof c==='number'&&Number.isFinite(c))return `<c r="${ref}"${style}><v>${c}</v></c>`;
        return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(c.text??c)}</t></is></c>`;
      }).join('');
      return `<row r="${ri+1}">${cells}</row>`;
    }).join('');
    const columns=sheet.widths ? "<cols>"+sheet.widths.map((width,i)=>`<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join("")+"</cols>" : "";
    files.push({name:`xl/worksheets/sheet${si+1}.xml`,data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${columns}<sheetData>${body}</sheetData></worksheet>`});
  });
  return zip(files);
}

/* PPTX ----------------------------------------------------------------
   16:9 deck: title slide + one slide per {title, bullets[], note?}. */
const THEME=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="VANTAGE"><a:themeElements><a:clrScheme name="VANTAGE"><a:dk1><a:srgbClr val="0D1117"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="161B22"/></a:dk2><a:lt2><a:srgbClr val="F2F5F8"/></a:lt2><a:accent1><a:srgbClr val="D9A441"/></a:accent1><a:accent2><a:srgbClr val="2563EB"/></a:accent2><a:accent3><a:srgbClr val="10B981"/></a:accent3><a:accent4><a:srgbClr val="6366F1"/></a:accent4><a:accent5><a:srgbClr val="EF4444"/></a:accent5><a:accent6><a:srgbClr val="8B5CF6"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="6366F1"/></a:folHlink></a:clrScheme><a:fontScheme name="VANTAGE"><a:majorFont><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Segoe UI"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="VANTAGE"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const MASTER=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
const LAYOUT=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
const slideXml=sp=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${sp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
const box=(id,x,y,w,h,paragraphs)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="tb${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>${paragraphs||'<a:p/>'}</p:txBody></p:sp>`;
const para=(t,sz=1800,b='0',color='0D1117')=>`<a:p><a:pPr/><a:r><a:rPr lang="en-US" sz="${sz}" b="${b}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:rPr><a:t>${xmlEsc(t)}</a:t></a:r></a:p>`;
export function pptxBuild(title,subtitle,slides){ // slides: [{title, bullets:[], note?}]
  const titleSp=box(2,914400,2743200,10363200,1828800,para(title,4000,'1'))+box(3,914400,4800600,10363200,914400,para(subtitle,2000,'0','64748B'));
  const slideFiles=slides.map((s,i)=>{
    const runs=(s.bullets||[]).map(b=>para('• '+b,1600)).join('')+ (s.note?para(s.note,1200,'0','64748B'):'');
    return slideXml(box(2,914400,457200,10363200,914400,para(s.title,2800,'1'))+box(3,914400,1600200,10363200,4800600,runs));
  });
  const n=slides.length+1;
  const ct=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>','<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
    '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
    ...Array.from({length:n},(_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`),
    '</Types>'].join('');
  const pres=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>','<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>',
    `<p:sldIdLst>${Array.from({length:n},(_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`).join('')}</p:sldIdLst>`,
    '<p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'].join('');
  const presRels=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
    ...Array.from({length:n},(_,i)=>`<Relationship Id="rId${i+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i+1}.xml"/>`),
    `<Relationship Id="rId${n+2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>`,'</Relationships>'].join('');
  const files=[
    {name:'[Content_Types].xml',data:ct},
    {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>'},
    {name:'ppt/presentation.xml',data:pres},{name:'ppt/_rels/presentation.xml.rels',data:presRels},
    {name:'ppt/theme/theme1.xml',data:THEME},
    {name:'ppt/slideMasters/slideMaster1.xml',data:MASTER},
    {name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>'},
    {name:'ppt/slideLayouts/slideLayout1.xml',data:LAYOUT},
    {name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>'},
    {name:'ppt/slides/slide1.xml',data:slideXml(titleSp)},
    ...slideFiles.map((x,i)=>({name:`ppt/slides/slide${i+2}.xml`,data:x})),
    ...Array.from({length:n},(_,i)=>({name:`ppt/slides/_rels/slide${i+1}.xml.rels`,data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>'}))];
  return zip(files);
}

/* ---- analysis → workbook / deck adapters ---------------------------- */
const snapshotValue=v=>v==null||typeof v==='number'&&!Number.isFinite(v)?'UNAVAILABLE':v;
const snapshotPairs=(value,prefix='')=>value&&typeof value==='object'?Object.entries(value).flatMap(([key,v])=>snapshotPairs(v,prefix?`${prefix}.${key}`:key)):[[prefix,snapshotValue(value)]];
export function analysisWorkbook(a,extra={}){
  const {co,base:b,dcfRes:d,compsRes:C,scen,ledgerRes,decision,sizing,review,cwRes,rIndex}=a;
  if(d.error)throw new Error('Workbook valuation unavailable: '+d.error);
  const exportedAt=extra.exportedAt||new Date().toISOString(),valuationDate=a.dossier?.valuationDate||b.valuationDate||'UNAVAILABLE';
  const notice='FROZEN SNAPSHOT — editing cells does not recalculate any valuation; edit in VANTAGE and export again.';
  const A=[['VANTAGE 2.0 — '+notice],['Company',co.name],['Ticker',co.ticker],['Valuation date',valuationDate],['Exported at (UTC)',exportedAt],['Currency and scale',`${co.cur} absolute currency units and shares`],['Rates','Decimal fractions: 0.09 means 9%.'],['Financial reference basis',co.ltm?.basis||'UNAVAILABLE'],['Financial period ending',co.ltm?.asOf||'UNAVAILABLE'],['Observed market price',co.price],['Provider retrieved at (not exchange quote time)',co.retrievedAt||'UNAVAILABLE'],['Source freshness',co.stale?'STALE — confirm before use':'Verify original source timestamps'],['Data mode',co.prov],['Model review',review.status],['Independent review',review.independentReview||'NOT PERFORMED'],['Editing rule',notice],['Model basis','Values captured together from one analysisFor result; formulas are not embedded.'],['Missing values','UNAVAILABLE is not zero.'],[],['DCF assumptions / frozen inputs']];
  for(const [label,value] of [['Base revenue',b.baseRevenue],['WACC',b.wacc],['Terminal growth',b.tgr],['D&A % revenue',b.daPct],['Capex % revenue',b.capexPct],['NWC % revenue',b.nwcPct],['Tax rate',b.tax],['Net claims',b.netDebt],['Diluted shares',b.shares],['Exit multiple',b.exitMult],['Beta',b.beta??co.beta],['Beta basis',b.betaProv],['Size premium',b.sizePremium],['Risk-free rate',b.rf],['Equity risk premium',b.erp],['DCF valuation date',b.valuationDate]])A.push([label,snapshotValue(value)]);
  if(b.terminal)A.push(...snapshotPairs(b.terminal,'Terminal'));
  const rows=d.rows||[],line=(label,key)=>[label,...rows.map(row=>snapshotValue(row[key]))];
  const dcf=[['DCF — '+notice],['Line',...rows.map((row,i)=>row.endDate||row.date||`Y${i+1}`)],['Revenue growth',...rows.map((row,i)=>snapshotValue(row.g??b.growth?.[i]))],['EBITDA margin',...rows.map((row,i)=>snapshotValue(row.m??b.margin?.[i]))],
    ...[['Revenue','rev'],['EBITDA','ebitda'],['D&A','da'],['EBIT','ebit'],['Cash tax','tax'],['NOPAT','nopat'],['Capex','capex'],['Delta NWC','dn'],['FCFF','fcf'],['Discount factor','df'],['PV of FCFF','pv']].map(([label,key])=>line(label,key)),
    ['Terminal value',d.tv],['PV of terminal value',d.pvTv],['Enterprise value',d.evv],['Less: net claims',Number.isFinite(b.netDebt)?-b.netDebt:null],['Equity value',d.eq],['Implied price / share',d.price],['PV terminal / EV',d.tvShare],['TV / final explicit-year EBITDA',d.tvImpliedExitMultiple],['Stage-6 concentration threshold',.65],['Terminal concentration',d.tvTrigger?'BREACH — independent terminal assumption review required':'Not triggered'],['Terminal FCFF basis',d.terminal?.basis||b.tvMethod],['Next-year terminal FCFF',d.terminal?.fcff],['Valuation date',valuationDate],['Exported at (UTC)',exportedAt]];
  const comps=[['Trading comparables — '+notice],['Peer','EV/EBITDA','EV/Revenue','P/E'],...C.rows.map(row=>[row.ticker||row.p?.ticker,row.evEbitda,row.evRev,row.pe]),['Subject implied (blend)',C.blend]];
  const scenarios=[['Scenarios and decision — '+notice],['Scenario','Probability','Price','Return to observed market price'],...scen.map(s=>[s.nm,s.prob,s.price,Number.isFinite(s.price)&&Number.isFinite(co.price)&&co.price>0?s.price/co.price-1:null]),['Probability-weighted V_PW',ledgerRes.v_pw],['Confidence-weighted V_CW',cwRes.v_cw],['Rating',decision.rating],['R_idx',rIndex.r_idx],['Released position cap (blocked)',sizing.s],['Review status',review.status],['Blockers',review.blockers.join(' | ')||'none']];
  const qoe=extra.qoe||[],reported=co.ltm?.ebitda;
  const normalized=Number.isFinite(reported)&&qoe.every(q=>Number.isFinite(q.amount))?reported+qoe.reduce((total,q)=>total+q.amount,0):null;
  const qoeRows=[['QoE — frozen disclosure; adjustments are not automatically applied to valuation'],['Reported reference EBITDA',reported],...qoe.map(q=>[q.label,q.amount,q.type||'adjustment',q.sourceId||'UNSOURCED']),['Normalized EBITDA',normalized]];
  const sources=[['Source register — '+notice],['ID','URL','Period','Accessed at'],...(extra.sources||a.dossier?.sources||[]).map(s=>[s.id,s.url,s.period,s.accessedAt])];
  if(sources.length===2)sources.push(['No source documents registered; provider data is not independently verified.']);
  const process=[['Transaction process log — frozen recorded entries'],['Date','Stage','Counterparty','Note'],...(extra.process||[]).map(p=>[p.date,p.stage,p.counterparty||'',p.note||''])];
  if(process.length===2)process.push(['No process entries recorded']);
  const model=review.statements,statementRows=model?.quarterRows||model?.rows||[];
  const statementKeys=[...new Set(statementRows.flatMap(row=>Object.keys(row)))];
  const statement=[['Complete available linked statements — '+notice],['Model convention',model?.convention||'No linked statement model supplied.'],['Model status',model?.error||(!model?'UNAVAILABLE':model.passed?'Checks passed':'CHECKS FAILED')],['Line',...statementRows.map((row,i)=>row.endDate||row.date||`Period ${i+1}`)],...statementKeys.map(key=>[key,...statementRows.map(row=>snapshotValue(row[key]))])];
  const opening=a.dossier?.quarterlyStatement?.opening||a.dossier?.threeStatement?.opening;
  if(opening)statement.push([],['Opening accounts / supplied inputs'],...snapshotPairs(opening));
  const cashFlows=b.forecastCashFlows||[];
  const dated=[['Dated valuation cash flows — '+notice],['Date','FCFF','EBITDA','PV (if supplied)'],...cashFlows.map(row=>[row.endDate||row.date,row.fcff,row.ebitda,row.pv])];
  if(!cashFlows.length)dated.push(['No separate dated quarterly valuation cash flows supplied.']);
  const debt=[['Debt schedules and financing inputs — frozen, not a credit agreement'],['Field / period','Value']];
  if(a.dossier?.debtSchedule)debt.push(...snapshotPairs(a.dossier.debtSchedule,'Source debt schedule'));
  else debt.push(['Source debt schedule','UNAVAILABLE — do not infer a maturity schedule from a single debt balance']);
  if(statementRows.length)debt.push([],['Linked forecast debt, interest and financing'],...statementRows.flatMap((row,i)=>['debt','interest','cff'].map(key=>[`${row.endDate||row.date||`Period ${i+1}`} / ${key}`,snapshotValue(row[key])])));
  const financing=a.dossier?.quarterlyStatement||a.dossier?.threeStatement;
  if(financing)debt.push([],['Complete supplied financing/operating drivers'],...snapshotPairs(financing.quarters||financing.years||[]));
  const sheets=[{name:'Assumptions',rows:A},{name:'DCF',rows:dcf},{name:'Comps',rows:comps},{name:'Scenarios & Decision',rows:scenarios},{name:'QoE',rows:qoeRows},{name:'Sources',rows:sources},{name:'Process',rows:process},{name:'Linked Statements',rows:statement},{name:'Dated Cash Flows',rows:dated},{name:'Debt Schedule',rows:debt}];
  if(extra.sponsorInput||extra.sponsorResult)sheets.push({name:'Sponsor Snapshot',rows:[['Separate sponsor case — frozen; may be fictional and is not the issuer valuation'],...snapshotPairs(extra.sponsorInput,'Input'),...snapshotPairs(extra.sponsorResult,'Output')]});
  if(co.ticker==='MSFT')sheets.push(...caseSheets());
  return xlsxBuild(sheets.map(sheet=>({...sheet,rows:sheet.rows.map(row=>row.map(snapshotValue))})),{frozen:true});
}
export function analysisDeck(a,extra={}){
  const {co,dcfRes:d,compsRes:C,scen,ledgerRes,decision,review,methods,cwRes,rIndex,sizing}=a;
  const valuationDate=a.dossier?.valuationDate||a.base?.valuationDate||'UNAVAILABLE',exportedAt=extra.exportedAt||new Date().toISOString();
  const px=v=>Number.isFinite(v)?v.toFixed(2):'N/A';
  const prices=[d.price,C.blend,a.precPx,...scen.map(s=>s.price)].filter(Number.isFinite);
  const central=Number.isFinite(ledgerRes.v_pw)?ledgerRes.v_pw:d.price??null;
  const upside=Number.isFinite(central)&&co.price>0?(central/co.price-1)*100:null;
  return pptxBuild(`${co.name} (${co.ticker})`,
    `VANTAGE 2.0 · valuation ${valuationDate} · exported ${exportedAt} · ${co.prov} data · FROZEN SNAPSHOT`,
    [
      {title:'Executive summary',bullets:[
        `Recommendation: ${decision.dualRating||decision.rating}`,
        `Terminal concentration ${Number.isFinite(d.tvShare)?(d.tvShare*100).toFixed(1)+'%':'unavailable'} (65% trigger); TV / final-year EBITDA ${px(d.tvImpliedExitMultiple)}x; ${d.terminal?.basis||'terminal inputs unavailable'}`,
        `Price ${px(co.price)} · central fair value ${px(central)} (${Number.isFinite(upside)?(upside>=0?'+':'')+upside.toFixed(1)+'%':'N/A'})`,
        `Range across methods: ${px(Math.min(...prices))} – ${px(Math.max(...prices))}`,
        `Decision required: ${review.blockers.length?review.blockers.length+' open requirement(s), then independent review':'outcome validation and authenticated authorization are unavailable'}`,
        `Valuation date ${valuationDate} · exported ${exportedAt} · ${co.cur} absolute units · ${co.ltm?.basis||'—'} as of ${co.ltm?.asOf||'—'} · review status ${review.status}`
      ],note:'One-page summary mirroring the Report tab; evidence lives in the workbook and dossier.'},
      {title:'Investment thesis',bullets:(extra.thesis||[]).length?extra.thesis:['See REVIEW — thesis sections must be completed before this deck is client-ready.'],note:'Analyst-authored; every claim traces to the source register.'},
      {title:'Valuation triangulation',bullets:[...methods.map(m=>`${m.name}: ${px(m.value)} (${m.conf} confidence)`),`Probability-weighted (V_PW): ${px(ledgerRes.v_pw)} · Confidence-weighted (V_CW): ${px(cwRes.v_cw)}`,`Scenario prices — ${scen.map(s=>`${s.nm} ${px(s.price)}`).join(' · ')}`],note:'Same calculation path as the workbook and app.'},
      {title:'Valuation range vs market',bullets:[`Market price: ${px(co.price)}`,`DCF base: ${px(d.price)} · Comps blend: ${px(C.blend)}`,`Dispersion D = ${Number.isFinite(a.D)?a.D.toFixed(2):'N/A'} · TV share ${Number.isFinite(d.tvShare)?(d.tvShare*100).toFixed(0)+'%':'N/A'} of EV`]},
      {title:'Risk & decision',bullets:[`R_idx ${rIndex.r_idx.toFixed(2)} (${rIndex.tier}) · triggers fired: ${decision.firedArms.length}/7`,`Review: ${review.status} — ${review.blockers.length} open item(s)`,`Position cap ${((sizing.s??0)*100).toFixed(2)}% NAV, zero: outcome validation and authenticated authorization unavailable`],note:review.blockers.slice(0,2).join(' | ')||'No automated blockers.'},
      {title:'Recommendation & next steps',bullets:[...((extra.nextSteps)||['Complete QoE sourcing','Independent review record','Complete independent outcome validation before considering investment use'])]},
      {title:'Sources and limitations',bullets:[`Source period: ${co.ltm?.basis||'UNAVAILABLE'} ending ${co.ltm?.asOf||'UNAVAILABLE'}; provider ${co.source||co.prov||'UNAVAILABLE'}`,`Valuation date ${valuationDate}; export timestamp ${exportedAt}. This deck and workbook are frozen snapshots. Editing them does not recompute analysis.`,...(a.dossier?.sources||[]).slice(0,3).map(s=>`${s.id}: ${s.url}`)],note:`${(a.dossier?.sources||[]).length>3?'Additional source documents remain in the complete workbook/dossier. ':''}Missing inputs, independent review and investment-validity limitations remain unresolved; no approval is implied.`}
    ]);
}
