/* =====================================================================
   OFFICE EXPORTS — zero-dependency .xlsx and .pptx generation.
   A minimal ZIP (stored entries) plus the OOXML parts Excel and PowerPoint
   require. XLSX cells carry real formulas WITH cached values and the
   workbook is flagged for full recalculation on open, so the model is
   auditable cell-by-cell in Excel, not just a value dump.
   Pure builders return Uint8Array — no DOM — so node tests cover them.
   ===================================================================== */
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
export function xlsxBuild(sheets){
  const ct=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>','<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    ...sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`),
    '</Types>'].join('');
  const wb=[`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    '<sheets>',...sheets.map((s,i)=>`<sheet name="${xmlEsc(s.name.slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`),'</sheets><calcPr calcId="191029" fullCalcOnLoad="true"/></workbook>'].join('');
  const wbRels=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    ...sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`),
    `<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,'</Relationships>'].join('');
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0" fontId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs></styleSheet>`;
  const files=[{name:'[Content_Types].xml',data:ct},{name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
    {name:'xl/workbook.xml',data:wb},{name:'xl/_rels/workbook.xml.rels',data:wbRels},{name:'xl/styles.xml',data:styles}];
  sheets.forEach((sheet,si)=>{
    const body=sheet.rows.map((row,ri)=>{
      const cells=(row||[]).map((c,ci)=>{
        if(c==null||c==='')return '';
        const ref=`${colName(ci)}${ri+1}`,style=typeof c==='object'&&c.style?` s="${c.style}"`:'';
        if(typeof c==='object'&&c.f!=null)return `<c r="${ref}"${style}><f>${xmlEsc(c.f)}</f><v>${Number.isFinite(+c.v)?+c.v:0}</v></c>`;
        if(typeof c==='number'&&Number.isFinite(c))return `<c r="${ref}"${style}><v>${c}</v></c>`;
        return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(c)}</t></is></c>`;
      }).join('');
      return `<row r="${ri+1}">${cells}</row>`;
    }).join('');
    files.push({name:`xl/worksheets/sheet${si+1}.xml`,data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`});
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
const M=v=>Number.isFinite(v)?Math.round(v):0; // engine values are currency units
export function analysisWorkbook(a,extra={}){
  const {co,base:b,dcfRes:d,compsRes:C,scen,ledgerRes,decision,sizing,review,methods,cwRes,rIndex}=a;
  if(d.error)throw new Error('Workbook valuation unavailable: '+d.error);
  const hdr=(...xs)=>xs;
  // Assumption ledger: every DCF formula references cells through this map, so the
  // workbook stays auditable and references can never silently drift from the labels.
  const A=[hdr('VANTAGE — assumption ledger (all values in '+co.cur+')')];
  const ref={};const put=(k,v)=>{A.push([k,v]);ref[k]=A.length}; // 1-based sheet row in column B
  put('Base revenue',b.baseRevenue);put('WACC',b.wacc);put('Terminal growth',b.tgr);
  put('D&A % revenue',b.daPct);put('Capex % revenue',b.capexPct);put('NWC % revenue',b.nwcPct);put('Tax rate',b.tax);
  put('Net claims',b.netDebt);put('Diluted shares',b.shares);put('Exit multiple',b.exitMult??null);
  put('Beta',+(b.beta??co.beta??0).toFixed(3));put('Beta basis',b.betaProv||'provider');put('Size premium',+(b.sizePremium??0).toFixed(4));
  put('Risk-free rate',+(b.rf??0).toFixed(4));put('Equity risk premium',+(b.erp??0).toFixed(4));
  if(b.terminal){for(const k of ['roic','ebitMargin','tax','daPct','nwcPct'])put('Terminal '+k,b.terminal[k]);}
  const AR=k=>`Assumptions!B${ref[k]}`;
  const dcf=[hdr('FCFF DCF — live formulas; change Assumptions and Excel re-solves'),['Line','Y1','Y2','Y3','Y4','Y5'],
    ['Revenue growth',...b.growth.map(g=>+(g??0).toFixed(4))],['EBITDA margin',...b.margin.map(m=>+(m??0).toFixed(4))]];
  const R=5,cols=[1,2,3,4,5],linked=Boolean(b.forecastRows),rows=d.rows||[];
  const line=(label,key,formula,freeze=false)=>[label,...cols.map((i)=>freeze?(rows[i-1]?.[key]??null):({f:formula(colName(i),i),v:rows[i-1]?.[key]??0}))];
  dcf[0]=hdr('DCF formulas; linked operating inputs are snapshots. Independent Excel recalculation remains required.');
  dcf[2]=['Revenue growth',...b.growth];dcf[3]=['EBITDA margin',...b.margin];
  dcf.push(line('Revenue','rev',(c,i)=>`${i===1?AR('Base revenue'):colName(i-1)+'5'}*(1+${c}3)`,linked));
  dcf.push(line('EBITDA','ebitda',c=>`${c}5*${c}4`,linked));
  dcf.push(line('D&A','da',c=>`${c}5*${AR('D&A % revenue')}`,linked));
  dcf.push(line('EBIT','ebit',c=>`${c}6-${c}7`));
  dcf.push(line('Cash tax','tax',c=>`MAX(0,${c}8)*${AR('Tax rate')}`,linked));
  dcf.push(line('NOPAT','nopat',c=>`${c}8-${c}9`));
  dcf.push(line('Capex','capex',c=>`${c}5*${AR('Capex % revenue')}`,linked));
  dcf.push(line('Delta NWC','dn',(c,i)=>`(${c}5-${i===1?AR('Base revenue'):colName(i-1)+'5'})*${AR('NWC % revenue')}`,linked));
  dcf.push(line('FCFF','fcf',c=>`${c}10+${c}7-${c}11-${c}12`));
  dcf.push(line('Discount factor','df',(c,i)=>`1/(1+${Number.isFinite(b.waccPath?.[i-1])?b.waccPath[i-1]:AR('WACC')})^${b.midYear?i-.5:i}`));
  dcf.push(line('PV of FCFF','pv',c=>`${c}13*${c}14`));
  const terminalFCF=b.terminal?`F5*(1+${AR('Terminal growth')})*${AR('Terminal ebitMargin')}*(1-${AR('Terminal tax')})*(1-${AR('Terminal growth')}/${AR('Terminal roic')})`:`F13*(1+${AR('Terminal growth')})`;
  const tvF=b.tvMethod==='GORDON'?`${terminalFCF}/(${AR('WACC')}-${AR('Terminal growth')})`:`F6*${AR('Exit multiple')}`;
  dcf.push(['Terminal value',{f:tvF,v:d.tv}]);
  dcf.push(['PV of terminal value',{f:`B16/(1+${AR('WACC')})^${b.tvMethod==='GORDON'&&b.midYear?4.5:5}`,v:d.pvTv}]);
  dcf.push(['Enterprise value',{f:'SUM(B15:F15)+B17',v:d.evv}]);
  dcf.push(['Less: net claims',{f:`-${AR('Net claims')}`,v:-b.netDebt}]);
  dcf.push(['Equity value',{f:'B18+B19',v:d.eq}]);
  dcf.push(['Implied price / share',{f:`MAX(0,B20)/${AR('Diluted shares')}`,v:d.price}]);
  dcf.push(['PV terminal / EV',{f:'B17/B18',v:d.tvShare}]);
  dcf.push(['TV / final explicit-year EBITDA',{f:'B16/F6',v:d.tvImpliedExitMultiple}]);
  dcf.push(['Stage-6 concentration threshold',0.65]);
  dcf.push(['Terminal concentration',d.tvTrigger?'BREACH — independent terminal assumption review required':'Not triggered']);
  dcf.push(['Terminal FCFF basis',d.terminal?.basis||b.tvMethod]);
  if(b.tvMethod==='GORDON')dcf.push(['Next-year terminal FCFF',{f:terminalFCF,v:d.terminal?.fcff}]);
  if(d.error){dcf.length=0;dcf.push(['DCF unavailable',d.error]);}
  const comps=[hdr('Trading comparables (same calculation path as the app)'),['Peer','EV/EBITDA','EV/Revenue','P/E'],
    ...C.rows.map(p=>[p.ticker,+(p.evEbitda??0).toFixed(2),+(p.evRev??0).toFixed(2),+(p.pe??0).toFixed(2)]),
    ['Subject implied (blend)',+(C.blend??0).toFixed(2),'','']];
  const scenTab=[hdr('Scenarios, probability ledger and decision'),['Scenario','Probability','Price','Return'],
    ...scen.map(s=>[s.nm,+s.prob.toFixed(4),+(s.price??0).toFixed(2),+(s.price&&co.price?s.price/co.price-1:0).toFixed(4)]),
    ['Probability-weighted V_PW',+(ledgerRes.v_pw??0).toFixed(2)],['Confidence-weighted V_CW',+(cwRes.v_cw??0).toFixed(2)],
    ['Rating',decision.rating],['R_idx',+rIndex.r_idx.toFixed(2)],['Released position cap (blocked)',+(sizing.s??0).toFixed(4)],
    ['Review status',review.status],['Blockers',review.blockers.join(' | ')||'none']];
  const qoe=extra.qoe||[];
  const qoeTab=[hdr('Quality of earnings — normalized EBITDA bridge (each line cites a source ID)'),['Reported LTM EBITDA',M(co.ltm?.ebitda||0),'',''],
    ...qoe.map(q=>[q.label,M(q.amount),q.type||'adjustment',q.sourceId||'UNSOURCEDED']),
    ['Normalized EBITDA',{f:qoe.length?`B2+SUM(B3:B${2+qoe.length})`:'B2',v:M((co.ltm?.ebitda||0)+qoe.reduce((s,q)=>s+(q.amount||0),0))},'','']];
  const srcs=[hdr('Source register')];(extra.sources||a.dossier.sources||[]).forEach(s=>srcs.push([s.id,s.url,s.period,s.accessedAt]));
  if(srcs.length===1)srcs.push(['No sources registered']);
  const proc=[hdr('Transaction process log')];(extra.process||[]).forEach(p=>proc.push([p.date,p.stage,p.counterparty||'',p.note||'']));
  if(proc.length===1)proc.push(['No process entries recorded']);
  return xlsxBuild([
    {name:'Assumptions',rows:A},{name:'DCF',rows:dcf},{name:'Comps',rows:comps},
    {name:'Scenarios & Decision',rows:scenTab},{name:'QoE',rows:qoeTab},{name:'Sources',rows:srcs},{name:'Process',rows:proc}]);
}
export function analysisDeck(a,extra={}){
  const {co,dcfRes:d,compsRes:C,scen,ledgerRes,decision,review,methods,cwRes,rIndex,sizing}=a;
  const px=v=>Number.isFinite(v)?v.toFixed(2):'N/A';
  const prices=[d.price,C.blend,a.precPx,...scen.map(s=>s.price)].filter(Number.isFinite);
  const central=Number.isFinite(ledgerRes.v_pw)?ledgerRes.v_pw:d.price??null;
  const upside=Number.isFinite(central)&&co.price>0?(central/co.price-1)*100:null;
  return pptxBuild(`${co.name} (${co.ticker})`,
    `VANTAGE 2.0 · IRM 2026-01 · ${decision.rating} · ${new Date().toISOString().slice(0,10)} · ${co.prov} data`,
    [
      {title:'Executive summary',bullets:[
        `Recommendation: ${decision.dualRating||decision.rating}`,
        `Terminal concentration ${Number.isFinite(d.tvShare)?(d.tvShare*100).toFixed(1)+'%':'unavailable'} (65% trigger); TV / final-year EBITDA ${px(d.tvImpliedExitMultiple)}x; ${d.terminal?.basis||'terminal inputs unavailable'}`,
        `Price ${px(co.price)} · central fair value ${px(central)} (${Number.isFinite(upside)?(upside>=0?'+':'')+upside.toFixed(1)+'%':'N/A'})`,
        `Range across methods: ${px(Math.min(...prices))} – ${px(Math.max(...prices))}`,
        `Decision required: ${review.blockers.length?review.blockers.length+' open requirement(s), then independent review':'outcome validation and authenticated authorization are unavailable'}`,
        `Valuation date ${new Date().toISOString().slice(0,10)} · ${co.cur} absolute units · ${co.ltm?.basis||'—'} as of ${co.ltm?.asOf||'—'} · review status ${review.status}`
      ],note:'One-page summary mirroring the Report tab; evidence lives in the workbook and dossier.'},
      {title:'Investment thesis',bullets:(extra.thesis||[]).length?extra.thesis:['See REVIEW — thesis sections must be completed before this deck is client-ready.'],note:'Analyst-authored; every claim traces to the source register.'},
      {title:'Valuation triangulation',bullets:[...methods.map(m=>`${m.name}: ${px(m.value)} (${m.conf} confidence)`),`Probability-weighted (V_PW): ${px(ledgerRes.v_pw)} · Confidence-weighted (V_CW): ${px(cwRes.v_cw)}`,`Scenario prices — ${scen.map(s=>`${s.nm} ${px(s.price)}`).join(' · ')}`],note:'Same calculation path as the workbook and app.'},
      {title:'Valuation range vs market',bullets:[`Market price: ${px(co.price)}`,`DCF base: ${px(d.price)} · Comps blend: ${px(C.blend)}`,`Dispersion D = ${Number.isFinite(a.D)?a.D.toFixed(2):'N/A'} · TV share ${Number.isFinite(d.tvShare)?(d.tvShare*100).toFixed(0)+'%':'N/A'} of EV`]},
      {title:'Risk & decision',bullets:[`R_idx ${rIndex.r_idx.toFixed(2)} (${rIndex.tier}) · triggers fired: ${decision.firedArms.length}/7`,`Review: ${review.status} — ${review.blockers.length} open item(s)`,`Position cap ${((sizing.s??0)*100).toFixed(2)}% NAV, zero: outcome validation and authenticated authorization unavailable`],note:review.blockers.slice(0,2).join(' | ')||'No automated blockers.'},
      {title:'Recommendation & next steps',bullets:[...((extra.nextSteps)||['Complete QoE sourcing','Independent review record','Complete independent outcome validation before considering investment use'])]}
    ]);
}
