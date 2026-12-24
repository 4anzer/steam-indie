import {createIcons, LayoutDashboard, ChartLine, Compass, Tags, CalendarDays, Telescope, Plus,
  SlidersHorizontal, Download, Moon, Sun, Menu, ArrowRight, ArrowUpRight, ChevronRight,
  BookOpen, X, Gamepad2, Users, CircleDollarSign, ThumbsUp} from 'lucide';
import {money,pct,num} from './format.js';
import {clear,plot,scatter} from './charts.js';

const icons=()=>createIcons({icons:{LayoutDashboard,ChartLine,Compass,Tags,CalendarDays,Telescope,Plus,SlidersHorizontal,
  Download,Moon,Sun,Menu,ArrowRight,ArrowUpRight,ChevronRight,BookOpen,X,Gamepad2,Users,CircleDollarSign,ThumbsUp}});
const $=id=>document.getElementById(id);
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=name=>`<i data-lucide="${name}"></i>`;
const months='Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ');
const mo=m=>months[m-1];
const band=['Gratis','<5','5–<10','10–<20','20–30','>30'];
const views={
  overview:['Ringkasan','layout-dashboard','Pasar game indie'],
  trend:['Tren rilis','chart-line','Tren rilis game'],
  market:['Persaingan','compass','Peta persaingan'],
  price:['Harga','tags','Harga dan permintaan'],
  season:['Musim rilis','calendar-days','Musim rilis'],
  choice:['Rekomendasi','telescope','Rencana rilis'],
  data:['Data sendiri','plus','Data sendiri']
};
const dataIntro='Game yang ditambahkan kelompok. Angka analisis di halaman lain tetap memakai katalog Steam.';
const dataForm=$('dataform');
let dataLocal=false,dataEdit=null,dataBusy=false,dataItems=[];
const root=document.documentElement;
const panel=$('panel');
const initial={from:'2020',to:'2025',min:'0',max:'999.99',genre:'',tag:'',mode:'all',indie:'1'};
let filters={...initial}, view='overview', result,controller,by='genre',axis='rev',interval='year';
let selection='',budget='20',csv=[], charts=[],tableId=0;

function nav(){
  $('nav').innerHTML=Object.entries(views).map(([key,[title,symbol]])=>
    `<a href="#${key}" ${view===key?'aria-current="page"':''}>${icon(symbol)}${title}</a>`).join('');
  $('crumb').textContent=views[view][0];
  $('brief').hidden=view!=='choice';
  const analysis=view!=='data';
  dataForm.hidden=view!=='data'||!dataLocal;
  document.querySelector('.quick').hidden=!analysis;
  $('filters').hidden=!analysis;
  $('download').hidden=!analysis;
  $('title').textContent=view==='data'?views.data[2]:view==='overview'&&filters.indie==='0'?'Pasar game Steam':views[view][2];
  if(view==='data')$('context').textContent=dataIntro;
  document.title=views[view][0]+' · Rilis Indie';
  icons();
}
function drawer(open){
  document.body.classList.toggle('open',open);
  $('menu').setAttribute('aria-expanded',String(open));
}
function filtersOpen(on){
  panel.hidden=!on;
  $('filters').setAttribute('aria-expanded',String(on));
}
function setOptions(el,arr){
  const old=el.value;
  el.length=1;
  for(const item of arr)el.add(new Option(item,item));
  if(arr.includes(old))el.value=old;
}
function theme(dark){
  root.classList.toggle('dark',dark);
  $('theme').innerHTML=icon(dark?'sun':'moon')+(dark?'Tema terang':'Tema gelap');
  icons();
  if(result)render();
}
function apply(next){
  filters={...next};
  const {from,to,mode}=filters;
  $('period').value=from==='1997'&&to==='2026'?'all':
    (to==='2025'&&['2020','2021','2023'].includes(from)?from:'custom');
  for(const [key,v] of Object.entries(filters)){
    if(key==='indie')panel.elements.indie.checked=v==='1';
    else panel.elements[key].value=v;
  }
  $('budget').disabled=mode==='free';
  if(mode==='free')budget='0';
  else if(budget==='0'&&mode==='paid')budget='20';
  $('budget').value=budget;
  $('error').textContent='';
  filtersOpen(false);
  load();
}
const splitCsv=s=>String(s??'').split(',').map(x=>x.trim()).filter(Boolean);
const joinCsv=a=>Array.isArray(a)?a.join(', '):'';
const rowId=r=>r?.id??r?._id??'';
function setDataFormMode(edit){
  dataEdit=edit||null;
  $('data-submit').textContent=edit?'Simpan perubahan':'Tambah game';
  $('data-delete').hidden=!edit||!dataLocal;
  $('data-cancel').hidden=!edit||!dataLocal;
}
function fillDataForm(item){
  const f=dataForm.elements;
  f.name.value=item?.name??'';
  f.year.value=item?.year??'';
  f.month.value=item?.month??'';
  f.price_usd.value=item?.price_usd??'';
  f.genres.value=joinCsv(item?.genres);
  f.tags.value=joinCsv(item?.tags);
  f.note.value=item?.note??'';
}
function clearDataForm(){
  dataForm.reset();
  $('data-error').textContent='';
  setDataFormMode(null);
}
function validDataBody(body){
  if(!String(body.name??'').trim())return false;
  const year=Number(body.year);
  if(!Number.isFinite(year))return false;
  const price=Number(body.price_usd);
  if(!Number.isFinite(price)||price<0)return false;
  return true;
}
function dataTable(items){
  if(!items.length)return `<div class="empty data-empty"><strong>Belum ada data kelompok.</strong><p>Isi formulir di atas untuk menambahkan game.</p></div>`;
  const rows=items.map(r=>{
    const id=html(rowId(r));
    const genres=html(joinCsv(r.genres));
    const tags=html(joinCsv(r.tags));
    const month=r.month?html(mo(r.month)):'—';
    return `<tr data-id="${id}"><td>${html(r.name)}</td><td>${html(r.year??'—')}</td><td>${month}</td><td>${html(money(r.price_usd))}</td><td>${genres}</td><td>${tags}</td><td>${html(r.note??'')}</td><td class="data-act">${dataLocal?`<button type="button" data-edit="${id}">Ubah</button>`:''}</td></tr>`;
  }).join('');
  return `<article class="box data-box"><div class="sectionhead"><h2>Daftar game kelompok</h2></div><div class="scroll"><table class="data-table"><thead><tr><th>Nama game</th><th>Tahun</th><th>Bulan</th><th>Harga</th><th>Genre</th><th>Tag</th><th>Catatan</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></article>`;
}
function syncDataFormAccess(){
  const ro=!dataLocal||dataBusy;
  for(const el of dataForm.elements)if(el.name)el.disabled=ro;
  $('data-submit').disabled=ro;
  $('data-delete').disabled=ro;
  $('data-cancel').disabled=ro;
  setDataFormMode(dataEdit);
}
async function loadData(){
  controller?.abort();
  const current=new AbortController();
  controller=current;
  nav();
  $('notice').textContent='';
  $('data-error').textContent='';
  $('download').disabled=true;
  clear();
  $('report').setAttribute('aria-busy','true');
  $('report').innerHTML='<p class="loading">Memuat data kelompok…</p>';
  dataLocal=false;
  dataForm.hidden=view!=='data'||!dataLocal;
  try{
    const response=await fetch('/api/masukan',{signal:current.signal});
    let payload={};
    try{payload=await response.json()}catch{}
    if(current.signal.aborted)return;
    if(!response.ok)throw new Error(payload.error||'Basis data belum tersambung. Jalankan situs dari komputer kelompok.');
    dataLocal=payload.local===true;
    dataItems=Array.isArray(payload.items)?payload.items:Array.isArray(payload)?payload:[];
    clearDataForm();
    dataForm.hidden=view!=='data'||!dataLocal;
    const notice=dataLocal?'':'<p class="note data-public" role="status">Data sendiri hanya bisa diubah di komputer kelompok.</p>';
    $('report').innerHTML=notice+dataTable(dataItems);
    syncDataFormAccess();
    icons();
  }catch(e){
    if(current.signal.aborted)return;
    dataLocal=false;
    dataItems=[];
    clearDataForm();
    dataForm.hidden=view!=='data'||!dataLocal;
    $('report').innerHTML=`<div class="empty">${html(e.message||'Basis data belum tersambung. Jalankan situs dari komputer kelompok.')}</div>`;
    syncDataFormAccess();
    console.error(e);
  }finally{dataBusy=false;syncDataFormAccess();if(!current.signal.aborted)$('report').removeAttribute('aria-busy')}
}
async function saveData(body){
  const edit=dataEdit;
  const url=edit?'/api/masukan?id='+encodeURIComponent(edit):'/api/masukan';
  const response=await fetch(url,{method:edit?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  let payload={};
  try{payload=await response.json()}catch{}
  if(!response.ok)throw new Error(payload.error||'Basis data belum tersambung. Jalankan situs dari komputer kelompok.');
}
async function removeData(){
  const response=await fetch('/api/masukan?id='+encodeURIComponent(dataEdit),{method:'DELETE'});
  let payload={};
  try{payload=await response.json()}catch{}
  if(!response.ok)throw new Error(payload.error||'Basis data belum tersambung. Jalankan situs dari komputer kelompok.');
}

async function load(){
  if(view==='data'){loadData();return}
  controller?.abort();
  const current=new AbortController();
  controller=current;
  nav();
  $('notice').textContent='';
  $('download').disabled=true;
  $('report').setAttribute('aria-busy','true');
  const {from,to,indie,genre,tag,mode,min,max}=filters;
  const bits=[from+'–'+to,indie==='1'?'Indie':'Semua game',genre,tag,({paid:'Berbayar',free:'Gratis'})[mode]];
  if(+min||+max<999.99)bits.push('USD '+num(+min,2)+'–'+num(+max,2));
  $('context').textContent=bits.filter(Boolean).join('  /  ');
  $('nfilters').textContent=Object.keys(initial).filter(k=>filters[k]!==initial[k]).length||'';
  result=null;clear();
  $('report').innerHTML='<p class="loading">Mengolah data…</p>';
  try{
    const params=new URLSearchParams({...filters,view,by,choice:selection,budget});
    const response=await fetch('/api/analisis?'+params,{signal:current.signal});
    const incoming=await response.json();
    if(current.signal.aborted)return;
    if(!response.ok)throw new Error(incoming.error||'Tidak dapat memuat data.');
    result=incoming;
    const {info,summary}=incoming;
    $('source').textContent=info.source;
    $('stamp').textContent=num(info.total)+' game · 13 Des 2026';
    $('context').textContent+='  /  '+num(summary.n)+' game';
    $('audit').textContent=`Kaggle memuat ${num(info.before)} baris. Setelah dibersihkan, ${num(info.total)} game tersimpan di MongoDB. SteamSpy melengkapi ${num(info.spy)} game dan Steam Store ${num(info.store)} game. Data web berasal dari ${info.source}.`;
    setOptions(panel.elements.genre,incoming.genres);
    setOptions(panel.elements.tag,incoming.tags);
    setOptions($('choice'),incoming.genres);
    if(+to===2026)$('notice').textContent='Tahun 2026 belum lengkap. Data mencakup rilis hingga 12 Desember.';
    render();
  }catch(e){
    if(current.signal.aborted)return;
    $('report').innerHTML=`<div class="empty">${html(e.message)} <button id="retry">Coba lagi</button></div>`;
    $('retry').onclick=load;
    console.error(e);
  }finally{if(!current.signal.aborted)$('report').removeAttribute('aria-busy')}
}
function boxes(items){
  return `<div class="stats">${items.map(([label,value,more,symbol])=>`<div class="stat"><span>${symbol?icon(symbol):''}${html(label)}</span><strong>${html(value)}</strong><small>${html(more)}</small></div>`).join('')}</div>`;
}
const box=(head,desc,body,tool='')=>`<article class="box"><div class="sectionhead"><div><h2>${head}</h2>${desc?`<small>${desc}</small>`:''}</div>${tool}</div>${body}</article>`;
const canvas=(id,title,big=false)=>`<div class="chart${big?' big':''}"><canvas role="img" aria-label="${title}" id="${id}"></canvas></div>`;
const switches=(action,options,current)=>`<div class="switch">${Object.entries(options).map(([id,name])=>`<button data-action="${action}" data-val="${id}" aria-pressed="${id===current}">${name}</button>`).join('')}</div>`;
const empty=(text='Belum ada game untuk filter ini. Perluas periode atau rentang harga.')=>`<div class="empty">${text}</div>`;
const fmt={n:num,price:money,own:num,rev:x=>money(x,0),approval:pct,score:v=>num(v,2),risk:pct,count:num,reviews:num,season:v=>num(v,2),index:v=>num(v,2)};
const labels={label:'Kelompok',n:'Game',price:'Harga median',own:'Pemilik',rev:'Omzet',approval:'Positif',risk:'Risiko',score:'Skor',reviews:'Diulas',count:'Ada pemilik',season:'Indeks musim',index:'Indeks',month:'Bulan',band:'Harga (USD)'};
let tables=[];
function table(data,cols,heading,download=false){
  if(!data.length)return empty('Kelompok belum tersedia.');
  const id=tableId++;
  const heads=cols.map(k=>k==='label'?heading:labels[k]);
  const raw=row=>cols.map(k=>k==='month'?mo(row[k]):k==='band'?band[row[k]]:row[k]);
  if(download)csv=[heads,...data.map(raw)];
  let state={data:data.slice(),cols,heads,raw};
  tables.push(state);
  return `<div class="scroll"><table id="t${id}">${content(state)}</table></div>`;
}
function content(state){
  const {data,cols,heads,raw,sort,asc}=state;
  const head=heads.map((h,i)=>`<th><button data-sort="${i}">${h} ${sort===i?(asc?'↑':'↓'):'↕'}</button></th>`).join('');
  const rows=data.map(r=>`<tr>${raw(r).map((v,i)=>`<td>${html(fmt[cols[i]]?fmt[cols[i]](v):v)}</td>`).join('')}</tr>`).join('');
  return `<thead><tr>${head}</tr></thead><tbody>${rows}</tbody>`;
}
function yearly(d){
  const high=d.years.reduce((a,b)=>a.n>=b.n?a:b);
  charts.push(()=>plot('year',d.years.map(r=>r.label),[['Rilis',d.years.map(r=>r.n)]],d.years.length===1?'bar':'line'));
  return box('Rilis per tahun','Jumlah game baru di Steam',canvas('year','Jumlah game menurut tahun rilis')+
    `<small>Rilis terbanyak pada ${high.label} dengan ${num(high.n)} game.</small>`);
}
function overview(d){
  const s=d.summary, groups=d.market.filter(r=>r.label!=='Indie').slice(0,7);
  const kpi=boxes([['Game unik',num(s.n),num(s.free)+' gratis','gamepad-2'],
    ['Median pemilik',num(s.own),num(s.count)+' game terukur','users'],
    ['Median omzet',money(s.rev,0),'Estimasi per game','circle-dollar-sign'],
    ['Ulasan positif',pct(s.approval),num(s.reviews)+' game diulas','thumbs-up']]);
  const ranking=groups.map(r=>`<div class="row"><span>${html(r.label)}</span><span class="track"><span style="width:${100*r.n/groups[0].n}%"></span></span><b>${num(r.n)}</b></div>`).join('');
  return kpi+`<div class="grid">${yearly(d)}${box('Genre teratas','Jumlah rilis per genre, di luar label Indie',ranking?'<div class="ranking">'+ranking+'</div>':empty('Tidak ada genre lain.'))}</div>`+
    box('Perbandingan genre','Pemilik dan omzet memakai median. Satu game bisa masuk beberapa genre.',
      table(d.market,['label','n','own','rev','approval','risk','score'],'Genre',true),'<a href="#market">Lihat peta ↗</a>');
}
function trend(d){
  const toggle=switches('interval',{year:'Tahunan',month:'Bulanan',genre:'Per genre'},interval);
  let axisLabels,sets,rows,heading;
  if(interval==='genre'){
    axisLabels=d.years.map(y=>y.label);
    sets=d.series.filter(r=>r.label!=='Indie').slice(0,5).map(g=>[g.label,axisLabels.map(y=>g.series.find(a=>a.label===y)?.n||0)]);
    rows=d.series.flatMap(s=>s.series.map(t=>({label:s.label+' · '+t.label,n:t.n})));heading='Genre dan tahun';
  }else{
    rows=(interval==='year'?d.years:d.monthly).map(g=>({n:g.n,label:interval==='year'?g.label:mo(g.label%100).slice(0,3)+' '+Math.floor(g.label/100)}));
    axisLabels=rows.map(r=>r.label);sets=[['Rilis',rows.map(r=>r.n)]];heading='Periode';
  }
  charts.push(()=>plot('trend',axisLabels,sets,interval==='year'||axisLabels.length<2?'bar':'line'));
  return box('Jumlah rilis',interval==='genre'?'Lima genre terbesar di luar label Indie. Tabel memuat seluruh genre.':'Periode tanpa observasi tidak ditampilkan.',canvas('trend','Tren rilis game',true),toggle)+
    box('Data rilis','',table(rows,['label','n'],heading,true));
}
function market(d){
  const eligible=d.market.filter(r=>r.eligible);
  const ranked=d.market.slice().sort((a,b)=>(b.score??-1)-(a.score??-1));
  charts.push(()=>scatter(eligible,axis));
  return box('Saturasi '+(by==='tag'?'tag':'genre'),'Kiri atas menunjukkan lebih sedikit pesaing dengan median lebih tinggi.',
    switches('axis',{rev:'Omzet',own:'Pemilik'},axis)+(eligible.length?canvas('map','Persaingan dan nilai median',true):empty('Data belum cukup untuk peta.'))+
    '<small>Arahkan kursor atau sentuh titik untuk detail. Warna jingga menandai skor minimal 50.</small>',switches('by',{genre:'Genre',tag:'Tag'},by))+
    box('Peringkat peluang','Skor kosong berarti data belum memenuhi ambang sampel.',
    table(ranked,['label','score','n','own','rev','approval','risk','count','reviews'],by==='tag'?'Tag':'Genre',true));
}
function breakdown(d){
  const season=view==='season';
  const rows=season?d.seasons.map(r=>({...r,label:mo(r.label)})):d.bands;
  const keys=season?['season','n']:['own','approval'];
  const titles=season?['Indeks musim','Jumlah rilis']:['Median pemilik','Rasio ulasan positif'];
  let lead='';
  if(season){
    const best=rows.filter(r=>r.eligible).sort((a,b)=>b.season-a.season)[0];
    lead=best?boxes([['Bulan teratas',best.label,'Semua tahun terpilih'],['Rilis',num(best.n),'Jumlah pesaing'],['Median pemilik',num(best.own),'Estimasi per game'],['Indeks musim',num(best.season,2),'Median ÷ rilis']]):'<p>Belum cukup data untuk menentukan bulan teratas.</p>';
  }
  const plots=keys.map((key,i)=>{
    charts.push(()=>plot('graph'+i,rows.map(r=>season?r.label.slice(0,3):r.label),[[titles[i],rows.map(r=>r[key])]],'bar',key==='approval'?'pct':key==='season'?'index':'count'));
    return box(titles[i],season?'Per bulan kalender':'Menurut harga dalam USD',canvas('graph'+i,titles[i]));
  }).join('');
  return lead+'<div class="grid">'+plots+'</div>'+box(season?'Persaingan tiap bulan':'Perbandingan harga',
    season?'Jika median pemilik sama, bulan yang lebih sepi mendapat indeks lebih tinggi.':'Harga 0 termasuk gratis. US$30 masuk kelompok 20–30.',
    table(rows,['label','n','own','rev','approval','risk',...(season?['season']:[]),'count','reviews'],season?'Bulan':'Harga (USD)',true));
}

function choice(d){
  const r=d.decision;
  if(!r||r.empty)return empty(+budget===0
    ?'Belum ada kombinasi gratis dengan data yang memadai. Coba periode 2015–2021 tanpa filter genre atau tag dan pastikan harga minimum nol.'
    :'Belum cukup pembanding. Perluas filter, periksa batas harga, atau pilih genre lain. Batas nol khusus game gratis.');
  const b=r.best;
  const safe=r.safe;
  const first=`<div class="result"><h2>${html(b.label)} pada ${mo(b.month)}</h2><p>${b.band===0?'Rilis gratis':`Harga acuan <b>${money(b.price)}</b> dari rentang ${html(band[b.band])} USD`}. Opsi ini memimpin ${num(r.total)} kombinasi yang memenuhi syarat. ${num(b.n)} game pembanding memiliki median ${num(b.own)} pemilik dan rata-rata ulasan positif ${pct(b.approval)}.</p></div>`;
  const metrics=boxes([['Skor genre',num(r.genre.score,2),'Dari 100 · seluruh bulan'],['Kompetisi',r.level,'Dalam genre ini'],['Risiko',pct(b.risk),'Rentang pemilik terendah'],['Median omzet',money(b.rev,0),'Estimasi kotor per game']]);
  let text=`<p>Skor genre membandingkan genre di semua bulan. Untuk memilih bulan dan harga, indeks dihitung ulang per kombinasi dan dikalikan dengan (1 − risiko). Tingkat kompetisi mengikuti sepertiga peringkat jumlah pesaing di antara ${r.counts} kombinasi genre ini.</p>`;
  text+=safe.risk===b.risk?'<p>Opsi utama juga mencapai risiko terendah untuk genre ini.</p>':
    `<p>Risiko terendah untuk genre ini ada pada <b>${mo(safe.month)}</b> di kelas ${html(band[safe.band])} USD, sebesar ${pct(safe.risk)} dari ${num(safe.count)} game terukur.</p>`;
  if(b.band!==0)text+=`<p>Dengan batas bawah dan atas estimasi pemilik, median omzet berkisar antara ${money(r.low,0)} dan ${money(r.high,0)}. Biaya produksi tidak tercakup sehingga laba belum dapat ditentukan.</p>`;
  if(r.check)text+=`<p>Tanpa tahun ${r.oldest}, peringkat pertama menjadi <b>${html(r.check.label)} pada ${mo(r.check.month)}</b> dengan harga acuan ${money(r.check.price)}. Gunakan hasil ini untuk merancang uji minat.</p>`;
  const tag=r.tags[0],low=r.tags.slice().sort((a,b)=>a.risk-b.risk)[0];
  const desc=tag?`${html(tag.label)} unggul menurut ${b.band?'skor peluang':'median pemilik'}. Risiko terendah tercatat pada ${html(low.label)} (${pct(low.risk)}).`:'Tidak ada tag pembanding yang memenuhi syarat.';
  return first+metrics+box('Dasar keputusan','',text)+box('Tag dalam kelompok terpilih',desc,tag?table(r.tags,['label','score','n','own','risk','approval'],'Tag'):'')+
    box('Kombinasi teratas','Maksimal 20 pilihan. Nilai indeks hanya bisa dibandingkan pada filter yang sama.',
    table(r.alternatives,['label','month','band','n','price','rev','risk','index'],'Genre',true));
}
function evidence(rows){
  const tr=rows.map(g=>`<tr><td><a rel="noreferrer" target="_blank" href="https://store.steampowered.com/app/${Number(g.id)}/">${html(g.name)} ↗</a></td><td>${g.id}</td><td>${g.d} ${mo(g.m)} ${g.y}</td><td>${money(g.p)}</td><td>${g.hi===null?'—':num(g.lo)+' – '+num(g.hi)}</td><td>${pct(g.ratio)}</td></tr>`).join('');
  return `<details><summary>Telusuri game pembanding</summary><small>Maksimal 30 judul pertama menurut AppID. Harga di toko saat ini bisa berbeda.</small><div class="scroll"><table><thead><tr><th>Nama game</th><th>AppID</th><th>Rilis</th><th>Harga</th><th>Rentang pemilik</th><th>Positif</th></tr></thead><tbody>${tr}</tbody></table></div></details>`;
}
function render(){
  clear();charts=[];tables=[];tableId=0;csv=[];
  let content=empty();
  if(result.summary.n){
    content=({overview,trend,market,price:breakdown,season:breakdown,choice})[view](result);
    if(!result.decision?.empty)content+=evidence(result.evidence);
  }
  $('report').innerHTML=content;
  let step=0;
  for(const el of $('report').querySelectorAll('.stat,.box,.result')){
    el.style.setProperty('--enter-delay',`${Math.min(step,7)*40}ms`);
    step++;
  }
  icons();charts.forEach(draw=>draw());
  $('download').disabled=!csv.length;
}
$('report').onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return;
  if(btn.dataset.edit){
    const item=dataItems.find(r=>String(rowId(r))===btn.dataset.edit);
    if(!item)return;
    fillDataForm(item);
    setDataFormMode(rowId(item));
    syncDataFormAccess();
    $('data-error').textContent='';
    dataForm.scrollIntoView({behavior:'smooth',block:'nearest'});
    return;
  }
  const {action,val,sort}=btn.dataset;
  if(sort!==undefined){
    const el=btn.closest('table'),s=tables[+el.id.slice(1)],idx=+sort;
    s.asc=s.sort===idx?!s.asc:idx===0;s.sort=idx;
    s.data.sort((a,b)=>{
      const x=a[s.cols[idx]],y=b[s.cols[idx]];
      if(x==null||y==null)return (x==null)-(y==null);
      return (s.asc?1:-1)*(typeof x==='number'?x-y:String(x).localeCompare(String(y),'id',{numeric:true}));
    });
    el.innerHTML=content(s);return;
  }
  if(action==='by'){by=val;load();return}
  if(action==='axis')axis=val;
  if(action==='interval')interval=val;
  if(action)render();
};
$('download').setAttribute('aria-label','Unduh tabel CSV');
$('download').onclick=()=>{
  // Cegah teks label dikenali sebagai rumus oleh aplikasi lembar kerja.
  const quote=x=>'"'+String(x??'').replace(/^(\s*[=+\-@])/,"'$1").replaceAll('"','""')+'"';
  const body=csv.map(r=>r.map(quote).join(',')).join('\r\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(['\ufeff',body],{type:'text/csv;charset=utf-8'}));
  link.download='rilis-indie-'+view+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
$('theme').onclick=()=>{
  const dark=!root.classList.contains('dark');localStorage.setItem('theme',dark?'dark':'light');theme(dark);
};
$('method').onclick=$('openInfo').onclick=()=>{drawer(false);$('info').showModal()};
$('menu').onclick=()=>drawer(true);
$('nav').onclick=$('shade').onclick=()=>drawer(false);
window.addEventListener('keydown',e=>{if(e.key==='Escape')drawer(false)});
$('filters').onclick=()=>filtersOpen(panel.hidden);
$('period').onchange=e=>{
  const p=e.target.value;
  if(p==='custom'){filtersOpen(true);panel.elements.from.focus();return}
  apply({...filters,from:p==='all'?'1997':p,to:p==='all'?'2026':'2025'});
};
$('reset').onclick=()=>{
  selection='';budget='20';$('choice').value='';apply(initial);
};
panel.onsubmit=e=>{
  e.preventDefault();
  const values=Object.fromEntries(new FormData(panel));values.indie=values.indie?'1':'0';
  if(+values.from>+values.to||+values.min>+values.max){
    $('error').textContent='Batas awal harus lebih kecil atau sama dengan batas akhir.';return;
  }
  apply(values);
};
$('brief').onsubmit=e=>{
  e.preventDefault();selection=$('choice').value;budget=$('budget').value;load();
};
dataForm.onsubmit=async e=>{
  e.preventDefault();
  if(!dataLocal||dataBusy)return;
  const f=dataForm.elements;
  const body={
    name:String(f.name.value??'').trim(),
    year:f.year.value===''?'':Number(f.year.value),
    month:f.month.value===''?'':Number(f.month.value),
    price_usd:Number(f.price_usd.value),
    genres:splitCsv(f.genres.value),
    tags:splitCsv(f.tags.value),
    note:String(f.note.value??'').trim()
  };
  if(!validDataBody(body)){$('data-error').textContent='Periksa nama, tahun, dan harga.';return}
  $('data-error').textContent='';
  const wasEdit=!!dataEdit;
  dataBusy=true;
  syncDataFormAccess();
  try{
    await saveData(body);
    await loadData();
    $('notice').textContent=wasEdit?'Game diperbarui.':'Game tersimpan.';
  }catch(err){
    $('data-error').textContent=err.message;
    dataBusy=false;
    syncDataFormAccess();
  }
};
$('data-delete').onclick=async ()=>{
  if(!dataEdit||!dataLocal||dataBusy)return;
  if(!confirm('Hapus game ini dari data kelompok?'))return;
  dataBusy=true;
  syncDataFormAccess();
  try{
    await removeData();
    await loadData();
    $('notice').textContent='Game dihapus.';
  }catch(err){
    $('data-error').textContent=err.message;
    dataBusy=false;
    syncDataFormAccess();
  }
};
$('data-cancel').onclick=()=>{clearDataForm();$('notice').textContent='';syncDataFormAccess()};
function route(){
  const key=location.hash.slice(1);
  view=Object.hasOwn(views,key)?key:'overview';
  filtersOpen(false);drawer(false);window.scrollTo(0,0);load();
}
window.onhashchange=route;
theme(localStorage.getItem('theme')==='dark');
route();
