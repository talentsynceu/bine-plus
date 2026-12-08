/**
 * BINE+ branch statistics. Bind this script to the private reporting spreadsheet.
 * @OnlyCurrentDoc
 * The public receiver writes anonymous counters to Script Properties only.
 * Only the owner's scheduled trigger accesses the bound spreadsheet.
 */
const BP_BRANCHES_ = [['F43','F43'],['F31','F31'],['F9','F9'],['F4','F4'],['F8','F8'],['BALTI1','Bălți 1'],['HINCESTI1','Hîncești 1']];
const BP_CATEGORIES_ = ['copii','vitamine','imunitate','femei','barbati','digestie','somn','articulatii','circulatie','frumusete','urinar'];
const BP_TZ_ = 'Europe/Chisinau';
const BP_SITE_ = 'https://talentsynceu.github.io/bine-plus/';
const BP_ENDPOINT_ = 'https://script.google.com/macros/s/AKfycbyMyMpv3-K6t7YSpPahqWObPJN0zRhXu73EFJuIpVmiGa9-ca1M6JzQDTqgPrGt8pK76w/exec';
const BP_METRIC_COUNT_ = 10;

function configureazaBinePlus() {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if (!ss || !ss.getSheetByName('Date primite')) throw new Error('Deschide scriptul din tabelul BINE+.');
  ss.setSpreadsheetTimeZone(BP_TZ_);
  const props=PropertiesService.getScriptProperties();
  const keys=JSON.parse(props.getProperty('branchKeys')||'{}');
  BP_BRANCHES_.forEach(([code])=>{if(!keys[code])keys[code]=(Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,'');});
  props.setProperty('branchKeys',JSON.stringify(keys));
  const catalog=ss.getSheetByName('Catalog');
  const sku=readRows_(catalog,2,2).map(r=>String(r[0])).filter(k=>/^\d{5,6}$/.test(k));
  if(sku.length<300)throw new Error('Catalogul de produse nu este complet.');
  props.setProperty('productIds',JSON.stringify(sku));
  // In the editor getService().getUrl() can point to the /dev test deployment.
  const endpoint=BP_ENDPOINT_;
  if(!endpoint || !/\/exec$/.test(endpoint))throw new Error('Publică mai întâi aplicația web, apoi rulează configurarea.');
  const branchSheet=ss.getSheetByName('Filiale');
  BP_BRANCHES_.forEach(([code,name],i)=>{
    const link=BP_SITE_+'?filiala='+code+'#conectare='+keys[code];
    branchSheet.getRange(i+8,4).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Configurează tableta '+name).setLinkUrl(link).build());
  });
  if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='actualizareProgramata_')) {
    ScriptApp.newTrigger('actualizareProgramata_').timeBased().everyMinutes(5).create();
  }
  props.setProperty('enabled','1');
  ss.getSheetByName('Sinteză').getRange('D6').setValue('Activă');
  ss.getSheetByName('Sinteză').getRange('H5').setValue('21:00 Chișinău');
  actualizeazaAcum();
  console.log('Colectare activă pentru 7 filiale. Raport după 21:00 Europe/Chisinau. Endpoint: '+endpoint);
}

function doGet(e) {
  const callback=String(e?.parameter?.callback||'');
  const receipt=String(e?.parameter?.receipt||'');
  if(/^bpReceipt_[a-f0-9]{24}$/.test(callback)&&/^[a-f0-9]{32}$/.test(receipt)){
    const accepted=CacheService.getScriptCache().get('receipt:'+receipt)==='1';
    return ContentService.createTextOutput(callback+'('+JSON.stringify({accepted:accepted})+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_({service:'BINE+ statistics receiver',version:1});
}

function doPost(e) {
  let lock;
  try {
    const body=e?.postData?.contents||'';
    if(body.length>12000)throw new Error('packet_size');
    const input=JSON.parse(body);
    const props=PropertiesService.getScriptProperties();
    if(props.getProperty('enabled')!=='1')throw new Error('not_configured');
    const keys=JSON.parse(props.getProperty('branchKeys')||'{}');
    if(!keys[input.branch] || input.token!==keys[input.branch])throw new Error('unauthorized');
    const ids=new Set(JSON.parse(props.getProperty('productIds')||'[]'));
    const packet=validatePacket_(input,ids,new Date());
    lock=LockService.getScriptLock();
    if(!lock.tryLock(10000))throw new Error('busy');
    const key=queueKey_(packet);
    const previous=props.getProperty(key);
    const merged=previous?mergePacket_(JSON.parse(previous),packet):packet;
    merged.received=Date.now();
    const json=JSON.stringify(merged);
    if(Utilities.newBlob(json).getBytes().length>8500)throw new Error('packet_size');
    props.setProperty(key,json);
    // Acknowledge only after the snapshot has been durably stored. No counters are public.
    CacheService.getScriptCache().put('receipt:'+input.receipt,'1',1800);
    return json_({accepted:true});
  } catch(error) {
    return json_({accepted:false,error:['packet_size','unauthorized','not_configured','busy'].includes(error.message)?error.message:'invalid_packet'});
  } finally {if(lock&&lock.hasLock())lock.releaseLock();}
}

function validatePacket_(p,ids,now) {
  const allowed=['v','branch','device','token','receipt','day','m','p','c','active'];
  if(!p||Object.keys(p).some(k=>!allowed.includes(k))||p.v!==1)throw new Error('fields');
  if(!BP_BRANCHES_.some(b=>b[0]===p.branch)||!/^[A-Za-z0-9_-]{10,64}$/.test(p.device)||!/^[a-f0-9]{32}$/.test(p.receipt))throw new Error('identity');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.day)||!Number.isFinite(Date.parse(p.day+'T00:00:00Z'))||new Date(p.day+'T00:00:00Z').toISOString().slice(0,10)!==p.day)throw new Error('day');
  const today=day_(now),minimum=day_(new Date(now.getTime()-90*86400000));
  if(p.day>today||p.day<minimum)throw new Error('day_range');
  if(!Array.isArray(p.m)||p.m.length!==BP_METRIC_COUNT_||p.m.some((v,i)=>!Number.isSafeInteger(v)||v<0||v>(i===9?1000000000:1000000)))throw new Error('metrics');
  const product=validatedCounts_(p.p,ids,500),category=validatedCounts_(p.c,new Set(BP_CATEGORIES_),11);
  if(p.m[5]!==sumValues_(product)||p.m[8]>p.m[0]||p.m[1]<sumValues_(category))throw new Error('totals');
  if(!Number.isSafeInteger(p.active)||p.active<0||p.active>now.getTime()+86400000)throw new Error('active');
  return {day:p.day,branch:p.branch,device:p.device,m:p.m.slice(),p:product,c:category,active:p.active};
}
function validatedCounts_(obj,allowed,limit){
  if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length>limit)throw new Error('counts');
  const out={};Object.keys(obj).sort().forEach(k=>{const n=obj[k];if(!allowed.has(k)||!Number.isSafeInteger(n)||n<0||n>1000000)throw new Error('count');if(n)out[k]=n;});return out;
}
function mergePacket_(old,packet){
  const next={...packet,m:packet.m.map((v,i)=>Math.max(v,old.m[i]||0)),p:{...old.p},c:{...old.c},active:Math.max(packet.active,old.active||0)};
  for(const field of ['p','c'])Object.entries(packet[field]).forEach(([k,v])=>next[field][k]=Math.max(next[field][k]||0,v));
  next.m[5]=sumValues_(next.p);next.m[1]=Math.max(next.m[1],sumValues_(next.c));return next;
}
function queueKey_(p){return 'queue:'+p.day+':'+p.branch+':'+p.device;}
function sumValues_(o){return Object.values(o).reduce((a,b)=>a+b,0);}
function json_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);}
function day_(date){return Utilities.formatDate(date,BP_TZ_,'yyyy-MM-dd');}
function sheetDate_(day){return Utilities.parseDate(day,BP_TZ_,'yyyy-MM-dd');}
function readRows_(sheet,startColumn,width){const n=sheet.getLastRow()-7;return n>0?sheet.getRange(8,startColumn,n,width).getValues():[];}
function ensureRows_(sheet,count){if(sheet.getMaxRows()<count)sheet.insertRowsAfter(sheet.getMaxRows(),count-sheet.getMaxRows());}
function packetFromRow_(r){return {day:String(r[0]),branch:r[1],device:r[2],received:new Date(r[3]).getTime(),m:r.slice(4,14).map(Number),p:JSON.parse(r[14]||'{}'),c:JSON.parse(r[15]||'{}'),active:r[16]?new Date(r[16]).getTime():0};}
function rowFromPacket_(p){return [p.day,p.branch,p.device,new Date(p.received),...p.m,JSON.stringify(p.p),JSON.stringify(p.c),p.active?new Date(p.active):''];}

function actualizareProgramata_(){runReport_(false);}
function actualizeazaAcum(){runReport_(true);}

function runReport_(force){
  const props=PropertiesService.getScriptProperties();if(props.getProperty('enabled')!=='1')return;
  const lock=LockService.getScriptLock();if(!lock.tryLock(20000))return;
  try{
    const ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw new Error('Bound spreadsheet unavailable');
    const now=new Date(),today=day_(now),isEvening=Number(Utilities.formatDate(now,BP_TZ_,'H'))>=21;
    const rawSheet=ss.getSheetByName('Date primite');
    const rows=readRows_(rawSheet,2,17).filter(r=>r[0]);
    const indices=new Map(rows.map((r,i)=>[r[0]+':'+r[1]+':'+r[2],i]));
    const allProps=props.getProperties(),queueKeys=Object.keys(allProps).filter(k=>k.startsWith('queue:'));
    const dirty=new Set(JSON.parse(props.getProperty('dirtyDays')||'[]'));
    for(const key of queueKeys){
      let packet=JSON.parse(allProps[key]);const id=packet.day+':'+packet.branch+':'+packet.device;const existing=indices.get(id);
      if(existing!==undefined)packet=mergePacket_(packetFromRow_(rows[existing]),packet);
      const row=rowFromPacket_(packet);
      if(existing!==undefined)rows[existing]=row;else{indices.set(id,rows.length);rows.push(row);}
      dirty.add(packet.day);
    }
    if(queueKeys.length){
      props.setProperty('dirtyDays',JSON.stringify([...dirty]));
      ensureRows_(rawSheet,rows.length+7);
      rawSheet.getRange(8,2,rows.length,1).setNumberFormat('@');
      rawSheet.getRange(8,2,rows.length,17).setValues(rows);
      rawSheet.getRange(8,2,rows.length,17).setFontFamily('Helvetica Neue').setFontSize(10).setVerticalAlignment('middle');
      rawSheet.getRange(8,5,rows.length,1).setNumberFormat('dd.mm.yyyy hh:mm');rawSheet.getRange(8,18,rows.length,1).setNumberFormat('dd.mm.yyyy hh:mm');
      SpreadsheetApp.flush();queueKeys.forEach(k=>props.deleteProperty(k));
    }
    updateBranchStatus_(ss,rows);
    const last=props.getProperty('lastReportDay');
    if(force||(isEvening&&last!==today))dirty.add(today);
    const reportDays=[...dirty].filter(d=>force||d<today||isEvening||d===last).sort();
    for(const d of reportDays){writeDay_(ss,d,rows,now);dirty.delete(d);}
    props.setProperty('dirtyDays',JSON.stringify([...dirty]));
    if(force||(isEvening&&last!==today)){
      ss.getSheetByName('Sinteză').getRange('D5').setValue(sheetDate_(today)).setNumberFormat('dd.mm.yyyy');
      props.setProperty('lastReportDay',today);
    }
    ss.getSheetByName('Sinteză').getRange('D6').setValue('Activă');
    SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
}

function updateBranchStatus_(ss,rows){
  const values=BP_BRANCHES_.map(([code])=>{
    const matching=rows.filter(r=>r[1]===code),devices=new Set(matching.map(r=>r[2]));
    const latest=matching.reduce((a,r)=>Math.max(a,new Date(r[3]).getTime()||0),0);
    return [latest?new Date(latest):'',devices.size||'',latest?'Conectată':'Neconectată'];
  });
  ss.getSheetByName('Filiale').getRange('E8:G14').setValues(values);
}

function writeDay_(ss,day,raw,now){
  const catalog=ss.getSheetByName('Catalog'),names=new Map(readRows_(catalog,2,2).map(r=>[String(r[0]),r[1]]));
  const categoryNames=new Map(catalog.getRange('E8:F18').getValues());
  const dayRows=[],productRows=[],categoryRows=[];
  for(const [code,label]of BP_BRANCHES_){
    const packets=raw.filter(r=>r[0]===day&&r[1]===code).map(packetFromRow_);
    if(!packets.length){dayRows.push([sheetDate_(day),label,'Fără date',...Array(14).fill('')]);continue;}
    const metrics=Array(BP_METRIC_COUNT_).fill(0),products={},categories={};let last=0;
    for(const p of packets){p.m.forEach((n,i)=>metrics[i]+=n);last=Math.max(last,p.received);for(const [k,v]of Object.entries(p.p))products[k]=(products[k]||0)+v;for(const [k,v]of Object.entries(p.c))categories[k]=(categories[k]||0)+v;}
    dayRows.push([sheetDate_(day),label,'Date primite',new Date(last),...metrics,'','',packets.length]);
    Object.entries(products).sort((a,b)=>b[1]-a[1]).forEach(([sku,n])=>productRows.push([sheetDate_(day),label,sku,plainText_(names.get(sku)||sku),n]));
    Object.entries(categories).sort((a,b)=>b[1]-a[1]).forEach(([slug,n])=>categoryRows.push([sheetDate_(day),label,plainText_(categoryNames.get(slug)||slug),n]));
  }
  const daily=ss.getSheetByName('Zilnic');
  replaceDayRows_(daily,day,dayRows,17);
  const count=daily.getLastRow()-7;
  if(count>0){
    daily.getRange(8,5,count,1).setNumberFormat('dd.mm.yyyy hh:mm');
    daily.getRange(8,16,count,1).setFormulasR1C1(Array.from({length:count},()=>['=IFERROR((RC[-7]+RC[-6])/RC[-8],"n.a.")'])).setNumberFormat('0.0%');
    daily.getRange(8,17,count,1).setFormulasR1C1(Array.from({length:count},()=>['=IFERROR(RC[-2]/RC[-3],"n.a.")'])).setNumberFormat('0');
  }
  replaceDayRows_(ss.getSheetByName('Produse'),day,productRows,5);
  replaceDayRows_(ss.getSheetByName('Categorii'),day,categoryRows,4);
}
function replaceDayRows_(sheet,day,newRows,width){
  const old=readRows_(sheet,2,width),kept=old.filter(r=>r[0]&&day_(new Date(r[0]))!==day);
  const all=kept.concat(newRows).sort((a,b)=>new Date(b[0])-new Date(a[0]));
  ensureRows_(sheet,all.length+7);
  if(all.length){const range=sheet.getRange(8,2,all.length,width);range.setValues(all).setFontFamily('Helvetica Neue').setFontSize(10).setVerticalAlignment('middle');sheet.getRange(8,2,all.length,1).setNumberFormat('dd.mm.yyyy');sheet.setRowHeights(8,all.length,20);}
  if(old.length>all.length)sheet.getRange(all.length+8,2,old.length-all.length,width).clearContent();
}
function plainText_(value){const s=String(value);return /^[=+@-]/.test(s)?"'"+s:s;}
