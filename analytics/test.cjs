const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let clock=Date.parse('2026-12-08T18:59:00Z'),blocked=false,failWrite=false;
class Clock extends Date{constructor(...a){super(...(a.length?a:[clock]));}static now(){return clock;}}
const props=new Map(),cache=new Map();
const properties={getProperty:k=>props.get(k)||null,setProperty(k,v){props.set(k,v);},deleteProperty:k=>props.delete(k),getProperties:()=>Object.fromEntries(props)};
const fmt=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Chisinau',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const Utilities={formatDate(d,tz,pattern){if(pattern==='H')return new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',hourCycle:'h23'}).format(d);return fmt(d);},parseDate:d=>new Date(d+'T00:00:00+02:00'),newBlob:s=>({getBytes:()=>Buffer.from(s)}),getUuid:()=>require('node:crypto').randomUUID()};
class Range{
 constructor(s,r,c,n=1,w=1){Object.assign(this,{s,r,c,n,w});}
 getValues(){return Array.from({length:this.n},(_,i)=>Array.from({length:this.w},(_,j)=>this.s.cells.get((this.r+i)+':'+(this.c+j))??''));}
 setValues(a){if(failWrite){failWrite=false;throw Error('simulated_write_failure');}assert.equal(a.length,this.n);for(let i=0;i<this.n;i++){assert.equal(a[i].length,this.w);for(let j=0;j<this.w;j++)this.s.cells.set((this.r+i)+':'+(this.c+j),a[i][j]);}return this;}
 setValue(v){return this.setValues([[v]]);}
 clearContent(){return this.setValues(Array.from({length:this.n},()=>Array(this.w).fill('')));}
 setFontFamily(){return this;}setFontSize(){return this;}setVerticalAlignment(){return this;}setNumberFormat(){return this;}setFormulasR1C1(a){this.formulas=a;return this;}
}
class Sheet{
 constructor(){this.cells=new Map();this.rows=1000;}
 getRange(r,c,n,w){if(typeof r==='string'){const m=r.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/),col=t=>[...t].reduce((v,x)=>v*26+x.charCodeAt(0)-64,0);return new Range(this,+m[2],col(m[1]),m[4]?+m[4]-m[2]+1:1,m[3]?col(m[3])-col(m[1])+1:1);}return new Range(this,r,c,n,w);}
 getLastRow(){return Math.max(7,...[...this.cells].filter(([,v])=>v!=='').map(([key])=>+key.split(':')[0]));}
 getMaxRows(){return this.rows;}insertRowsAfter(_,n){this.rows+=n;}setRowHeights(){}
}
const sheets=Object.fromEntries(['Sinteză','Zilnic','Produse','Categorii','Filiale','Date primite','Catalog'].map(n=>[n,new Sheet()]));
const sku=JSON.parse(fs.readFileSync(__dirname+'/../data/products.json'));sku.forEach((p,i)=>sheets.Catalog.getRange(i+8,2,1,2).setValues([[p.id,p.n]]));
sheets.Catalog.getRange('E8:F8').setValues([['vitamine','Vitamine & Minerale']]);
const ss={getSheetByName:n=>sheets[n]},lock={held:false,tryLock(){if(blocked)return false;this.held=true;return true;},hasLock(){return this.held;},releaseLock(){this.held=false;}};
const context=vm.createContext({Date:Clock,console,Utilities,PropertiesService:{getScriptProperties:()=>properties},CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v)})},LockService:{getScriptLock:()=>lock},ContentService:{MimeType:{JSON:'json',JAVASCRIPT:'js'},createTextOutput:text=>({text,setMimeType(){return this;}})},SpreadsheetApp:{getActiveSpreadsheet:()=>ss,flush(){}},assert});
vm.runInContext(fs.readFileSync(__dirname+'/Code.gs','utf8'),context);
const call=(fn,...a)=>context[fn](...a);
const keys=Object.fromEntries(['F43','F31','F9','F4','F8','BALTI1','HINCESTI1'].map(k=>[k,'a'.repeat(64)]));props.set('branchKeys',JSON.stringify(keys));props.set('productIds',JSON.stringify(sku.map(p=>p.id)));props.set('enabled','1');
let receipt=0;
const packet=(extra={})=>({v:1,branch:'F43',device:'qa-tablet-000001',day:'2026-12-08',token:keys.F43,receipt:(++receipt).toString(16).padStart(32,'0'),m:[2,5,2,1,1,3,1,2,2,40],p:{'101594':3},c:{vitamine:2},active:clock-1000,...extra});
const post=p=>JSON.parse(call('doPost',{postData:{contents:JSON.stringify(p)}}).text);
const queues=()=>[...props.keys()].filter(k=>k.startsWith('queue:'));
let assertions=0;
function check(value){assert(value);assertions++;}
const first=packet();check(post(first).accepted);check(cache.get('receipt:'+first.receipt)==='1');check(queues().length===1);
check(post(packet()).accepted);check(queues().length===1);
const high=packet({m:[3,7,3,2,1,4,2,3,3,60],p:{'101594':4},c:{vitamine:3}});check(post(high).accepted);check(post(packet()).accepted);check(JSON.parse(props.get(queues()[0])).m[0]===3);
for(const bad of [packet({token:'wrong'}),packet({branch:'F93'}),packet({answers:{allergy:'yes'}}),packet({name:'private'}),packet({m:[-1,0,0,0,0,0,0,0,0,0]}),packet({p:{'999999':3}}),packet({day:'2026-12-09'}),packet({day:'2026-02-30'}),packet({device:'=formula'}),packet({m:[2,5,2,1,1,99,1,2,2,40]})]){check(!post(bad).accepted);check(!cache.has('receipt:'+bad.receipt));}
blocked=true;check(post(packet()).error==='busy');blocked=false;
failWrite=true;assert.throws(()=>call('actualizareProgramata_'),/simulated_write_failure/);check(queues().length===1);
call('actualizareProgramata_');check(queues().length===0);check(sheets['Date primite'].getLastRow()===8);check(sheets.Zilnic.getLastRow()===7);
check(post(packet()).accepted);call('actualizareProgramata_');check(sheets['Date primite'].getLastRow()===8);check(sheets['Date primite'].getRange('F8').getValues()[0][0]===3);
check(post(packet({device:'qa-tablet-000002'})).accepted);
check(post(packet({branch:'F31',m:Array(10).fill(0),p:{},c:{},active:0})).accepted);
clock=Date.parse('2026-12-08T19:01:00Z');call('actualizareProgramata_');
check(sheets.Zilnic.getLastRow()===14);const report=sheets.Zilnic.getRange('B8:R14').getValues();
check(report[0][1]==='F43'&&report[0][4]===5&&report[0][9]===7&&report[0][16]===2);
check(report[1][1]==='F31'&&report[1][2]==='Date primite'&&report[1][4]===0);
check(report[2][2]==='Fără date'&&report[2][4]==='');
check(sheets.Produse.getRange('F8').getValues()[0][0]===7);
call('actualizareProgramata_');check(sheets.Zilnic.getLastRow()===14&&sheets.Produse.getLastRow()===8);
clock=Date.parse('2026-12-09T19:01:00Z');call('actualizareProgramata_');check(sheets.Zilnic.getLastRow()===21);
check(post(packet({m:[4,8,4,3,1,6,3,4,4,90],p:{'101594':6},c:{vitamine:4}})).accepted);
call('actualizareProgramata_');const yesterday=sheets.Zilnic.getRange('B8:R21').getValues().filter(r=>fmt(new Date(r[0]))==='2026-12-08');check(yesterday[0][4]===6&&yesterday[0][9]===9);
const health=call('doGet',{}).text;check(!health.includes('token')&&!health.includes('F43'));
const ack=call('doGet',{parameter:{callback:'bpReceipt_'+'b'.repeat(24),receipt:first.receipt}}).text;check(ack.includes('"accepted":true')&&!ack.includes('m:'));
check(call('doGet',{parameter:{callback:'alert(1)',receipt:first.receipt}}).text===health);
console.log(JSON.stringify({assertions,scenario:'authentication, privacy, validation, retries, idempotency, multiple devices, zero vs missing, 21:00 Chisinau cutoff, next-day and late data'}));
