// The collector accepts anonymous daily counters from registered branch tablets only.
// Branch activation tokens are issued privately in the reporting spreadsheet.
const STATS_ENDPOINT='https://script.google.com/macros/s/AKfycbyMyMpv3-K6t7YSpPahqWObPJN0zRhXu73EFJuIpVmiGa9-ca1M6JzQDTqgPrGt8pK76w/exec';
const SYNC_KEY='bineplus.sync.v1';
const ACK_KEY='bineplus.sync.ack.v1';
const BRANCH_CODES=['F43','F31','F9','F4','F8','BALTI1','HINCESTI1'];
let statsConnection=null,statsSyncTimer=null,statsSyncBusy=false,statsSyncState='unconfigured',statsLastSent=0;
function canonicalBranch(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'').toUpperCase();}
function connectionMatches(){return statsConnection&&statsConnection.branch===canonicalBranch(branch);}
function statsSyncMessage(){
 if(!statsConnection)return tr('Sincronizarea nu este configurată. Deschide linkul filialei din tabelul de statistici.','Синхронизация не настроена. Откройте ссылку филиала из таблицы статистики.','Sync is not configured. Open this branch’s setup link from the statistics spreadsheet.');
 if(!connectionMatches())return tr('Filiala selectată diferă de cea conectată. Folosește linkul corect din tabel.','Выбран другой филиал. Используйте правильную ссылку из таблицы.','The selected branch differs from the connected branch. Use the correct setup link.');
 if(statsSyncState==='sending')return tr('Se transmit statisticile…','Статистика отправляется…','Sending statistics…');
 if(statsSyncState==='waiting')return tr('Datele așteaptă transmiterea. Vom reîncerca automat când există conexiune.','Данные ожидают отправки. Повторим автоматически при наличии соединения.','Data is waiting to be sent. We will retry automatically when connected.');
 if(statsLastSent)return tr('Ultima transmitere confirmată: ','Последняя подтверждённая отправка: ','Last confirmed transmission: ')+new Date(statsLastSent).toLocaleString(tr('ro-MD','ru-RU','en-GB'),{timeZone:'Europe/Chisinau',dateStyle:'short',timeStyle:'short'})+'. '+tr('Raportul zilnic se pregătește de la 21:00, ora Chișinăului.','Ежедневный отчёт формируется с 21:00 по Кишинёву.','The daily report is prepared from 21:00, Chișinău time.');
 return tr('Tableta este configurată. Statisticile se vor transmite automat.','Планшет настроен. Статистика будет отправляться автоматически.','The tablet is configured. Statistics will be sent automatically.');
}
function statsSyncPanel(){return '<section class="box stats-sync"><h2>'+tr('Raportul celor 7 filiale','Отчёт по 7 филиалам','Seven-branch report')+'</h2><p id="stats-sync-status" role="status">'+esc(statsSyncMessage())+'</p>'+(connectionMatches()?'<button class="btn" data-sync-stats>'+tr('Transmite acum','Отправить сейчас','Send now')+'</button>':'')+'</section>';}
function updateStatsSyncStatus(){const el=document.getElementById('stats-sync-status');if(el)el.textContent=statsSyncMessage();}
function configureStatistics(){
 try{
   const saved=JSON.parse(localStorage.getItem(SYNC_KEY)||'null');
   if(saved&&BRANCH_CODES.includes(saved.branch)&&/^[a-f0-9]{64}$/.test(saved.token)&&/^[A-Za-z0-9_-]{10,64}$/.test(saved.device)){statsConnection=saved;statsLastSent=Number(saved.lastSent)||0;}
   const activation=location.hash.match(/^#conectare=([a-f0-9]{64})$/);
   const code=canonicalBranch(new URL(location.href).searchParams.get('filiala'));
   if(activation&&BRANCH_CODES.includes(code)){
     statsConnection={branch:code,token:activation[1],device:statsConnection?.branch===code?statsConnection.device:randomKey(),lastSent:0};
     localStorage.setItem(SYNC_KEY,JSON.stringify(statsConnection));
     branch=code;localStorage.setItem('bineplus.branch',branch);visit=null;
     const clean=new URL(location.href);clean.hash='statistica';history.replaceState(null,'',clean);
   }
 }catch{statsConnection=null;}
 if(statsConnection){
   setTimeout(()=>syncStatistics(true),1500);
   setInterval(()=>syncStatistics(true),5*60*1000);
   window.addEventListener('online',()=>syncStatistics(true));
   document.addEventListener('visibilitychange',()=>syncStatistics(true));
   window.addEventListener('pagehide',()=>syncStatistics(true));
 }
}
function queueStatisticsSync(){
 if(!connectionMatches())return;
 clearTimeout(statsSyncTimer);statsSyncTimer=setTimeout(()=>syncStatistics(false),10000);
}
function dailyStatistics(){
 const groups=new Map(),today=dateKey(new Date()),minimum=dateKey(new Date(Date.now()-89*86400000));
 for(const r of readVisits()){
   if(canonicalBranch(r.branch)!==statsConnection.branch||r.day<minimum||r.day>today)continue;
   if(!groups.has(r.day))groups.set(r.day,[]);groups.get(r.day).push(r);
 }
 if(!groups.has(today))groups.set(today,[]);
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([day,rows])=>{
   const m=metricsFor(rows),productCounts=Object.fromEntries(tally(rows,'products').filter(([id])=>byId.has(id)).sort(([a],[b])=>a.localeCompare(b)));
   const categoryCounts=Object.fromEntries(tally(rows,'pages').filter(([slug])=>Object.hasOwn(catBySlug,slug)).sort(([a],[b])=>a.localeCompare(b)));
   return {v:1,branch:statsConnection.branch,device:statsConnection.device,day,m:[m.visits,m.pages,m.starts,m.finished,m.referrals,sumCounts(Object.entries(productCounts)),m.handoffs,sumCounts(tally(rows,'queries')),m.firstCount,m.firstSeconds],p:productCounts,c:categoryCounts,active:rows.reduce((a,r)=>Math.max(a,r.lastActive||r.start||0),0)};
 });
}
function randomHex(bytes){const values=new Uint8Array(bytes);crypto.getRandomValues(values);return Array.from(values,v=>v.toString(16).padStart(2,'0')).join('');}
function receiptConfirmed(receipt){
 return new Promise(resolve=>{
   const callback='bpReceipt_'+randomHex(12),script=document.createElement('script');let timer;
   const done=ok=>{clearTimeout(timer);script.remove();delete window[callback];resolve(ok);};
   window[callback]=result=>done(result?.accepted===true);
   script.onerror=()=>done(false);script.referrerPolicy='no-referrer';
   script.src=STATS_ENDPOINT+'?receipt='+receipt+'&callback='+callback;
   timer=setTimeout(()=>done(false),15000);document.head.append(script);
 });
}
async function syncStatistics(force=false){
 if(statsSyncBusy||!connectionMatches()||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(STATS_ENDPOINT))return;
 if(!navigator.onLine){statsSyncState='waiting';updateStatsSyncStatus();return;}
 statsSyncBusy=true;statsSyncState='sending';updateStatsSyncStatus();
 try{
   let acks={};try{acks=JSON.parse(localStorage.getItem(ACK_KEY)||'{}');}catch{}
   const packets=dailyStatistics(),today=dateKey(new Date());
   for(const packet of packets){
     const key=packet.branch+':'+packet.device+':'+packet.day;
     const fingerprint=JSON.stringify(packet);
     if(acks[key]===fingerprint&&!(force&&packet.day===today))continue;
     const receipt=randomHex(16),body=JSON.stringify({...packet,token:statsConnection.token,receipt});
     if(new TextEncoder().encode(body).length>11500)throw new Error('size');
     const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
     try{await fetch(STATS_ENDPOINT,{method:'POST',mode:'no-cors',credentials:'omit',headers:{'Content-Type':'text/plain;charset=UTF-8'},referrerPolicy:'no-referrer',body,keepalive:true,signal:controller.signal});}
     finally{clearTimeout(timer);}
     // An opaque POST response is not proof of delivery. Require the server receipt.
     if(!await receiptConfirmed(receipt))throw new Error('unconfirmed');
     acks[key]=fingerprint;statsLastSent=Date.now();statsConnection.lastSent=statsLastSent;
     const keep=new Set(packets.map(p=>p.branch+':'+p.device+':'+p.day));
     for(const old of Object.keys(acks))if(!keep.has(old))delete acks[old];
     try{localStorage.setItem(ACK_KEY,JSON.stringify(acks));localStorage.setItem(SYNC_KEY,JSON.stringify(statsConnection));}catch{}
   }
   statsSyncState='sent';
 }catch{statsSyncState='waiting';}
 finally{statsSyncBusy=false;updateStatsSyncStatus();}
}
