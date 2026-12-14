// Rumus sama dengan analyze.py. Tidak ada evaluasi kode atau kueri dari input pengguna.
export const bands=['Gratis','<5','5–<10','10–<20','20–30','>30'];
const skip=new Set(['Early Access','Free To Play']);
export class InputError extends Error {}
function input(ok){if(!ok) throw new InputError('Filter tidak valid')}
function median(a){
  if(!a.length)return null;
  a.sort((x,y)=>x-y);
  const i=a.length>>1;
  return a.length%2?a[i]:(a[i]+a[i-1])/2;
}

function stats(rows){
  let sum=0,reviews=0,low=0,free=0;
  const revenue=[],owners=[],prices=[];
  for(const r of rows){
    if(r.ratio!==null){sum+=r.ratio;reviews++}
    if(r.rev!==null)revenue.push(r.rev);
    if(r.p!==null)prices.push(r.p);
    if(r.owners!==null){owners.push(r.owners);if(r.lo<20000)low++}
    if(r.p===0)free++;
  }
  const n=rows.length, approval=reviews?sum/reviews:null, count=owners.length;
  const rev=median(revenue),own=median(owners);
  const eligible=reviews>=30 && revenue.length>=30 && Math.min(reviews,revenue.length)*2>=n;
  return {n,own,rev,price:median(prices),approval,reviews,count,free,eligible,
    risk:count?low/count:null,raw:eligible?rev*approval/n:null,season:eligible?own/n:null};
}

function groups(rows,keys){
  const map=new Map();
  for(const r of rows)for(const label of keys(r)){
    if(!map.has(label))map.set(label,[]);
    map.get(label).push(r);
  }
  return map;
}
function scores(rows,keys){
  const result=Array.from(groups(rows,keys),([label,list])=>({label,...stats(list)}));
  const peak=result.reduce((s,r)=>Math.max(s,r.raw??0),0);
  for(const r of result) r.score=!r.eligible?null:peak?100*r.raw/peak:0;
  return result.sort((a,b)=>b.n-a.n||String(a.label).localeCompare(String(b.label)));
}
function frequency(rows,key){
  const out=new Map();
  for(const row of rows){const k=key(row);out.set(k,1+(out.get(k)||0))}
  return Array.from(out,([label,n])=>({label,n})).sort((a,b)=>a.label-b.label);
}
const rank=(a,b)=> b.index-a.index||a.risk-b.risk||b.n-a.n||a.month-b.month||a.band-b.band||a.label.localeCompare(b.label);
const riskRank=(a,b)=>a.risk-b.risk||rank(a,b);

function options(rows,db,choice,free){
  // Kunci berisi genre, kelas harga dan bulan. Indie adalah filter, bukan genre pesaing otomatis.
  const cells=groups(rows,r=>r.g.filter(id=>choice?db.genres[id]===choice:
      !skip.has(db.genres[id])&&db.genres[id]!=='Indie').map(id=>id*1000+r.band*100+r.m));
  const result=[];
  for(const [key,list] of cells){
    if(list.length<30)continue;
    const s=stats(list);
    if(!s.eligible)continue;
    const label=db.genres[Math.floor(key/1000)],band=Math.floor(key%1000/100),month=key%100;
    const index=(free?s.season*s.approval:s.raw)*(1-s.risk);
    result.push({label,month,band,index,...s});
  }
  return result.sort(rank);
}
function genreKey(db){return r=>r.g.map(i=>db.genres[i]).filter(n=>!skip.has(n))}
function tagKey(db){return r=>r.t.map(i=>db.tags[i])}
function sample(rows){
  return rows.slice(0,30).map(({id,name,y,m,d,p,lo,hi,ratio})=>({id,name,y,m,d,p,lo,hi,ratio}));
}
function recommendation(rows,db,choice,budget){
  const free=budget===0;
  const paid=rows.filter(r=>r.p!==null&&(free?r.p===0:r.p>0&&r.p<=budget));
  const list=options(paid,db,choice,free);
  if(!list.length||list[0].index<=0)return {empty:true};
  const best=list[0], same=list.filter(r=>r.label===best.label);
  const place=(same.filter(r=>r.n<best.n).length+(same.filter(r=>r.n===best.n).length+1)/2)/same.length;
  const level=same.every(r=>r.n===best.n)?'Setara':place<=1/3?'Rendah':place<=2/3?'Sedang':'Tinggi';
  const matching=paid.filter(r=>r.g.includes(db.genres.indexOf(best.label))&&r.m===best.month&&r.band===best.band);
  const valid=matching.filter(r=>r.rev!==null);
  const tags=scores(matching,tagKey(db)).filter(r=>r.eligible&&![best.label,'Indie','Early Access','Free to Play'].includes(r.label))
    .sort((a,b)=>free?b.own-a.own:b.score-a.score||a.risk-b.risk);
  const genre=scores(paid,genreKey(db)).find(g=>g.label===best.label);
  const oldest=rows.reduce((a,r)=>Math.min(a,r.y),3000),latest=rows.reduce((a,r)=>Math.max(a,r.y),0);
  const check=oldest<latest?options(paid.filter(r=>r.y>oldest),db,choice,free)[0]:null;
  return {best,level,genre,safe:same.slice().sort(riskRank)[0],alternatives:list.slice(0,20),
    total:list.length,counts:same.length,tags,low:median(valid.map(r=>r.lo*r.p)),
    high:median(valid.map(r=>r.hi*r.p)),check,oldest,latest,evidence:sample(matching)};
}

export function analyze(db,q){
  const {info,genres,tags,games}=db;
  const get=(k,d='')=>q.get(k)??d;
  function numeric(k,d,lo,hi){
    const raw=String(get(k,d));input(/^\d{1,4}(\.\d{1,2})?$/.test(raw));
    const n=Number(raw);input(n>=lo&&n<=hi);return n;
  }
  const view=get('view','overview');
  const visible=genres.filter(g=>!skip.has(g));
  const from=numeric('from',2020,info.first,info.last),to=numeric('to',2025,info.first,info.last);
  const min=numeric('min',0,0,info.max),max=numeric('max',info.max,0,info.max);
  const mode=get('mode','all'),indie=get('indie','1'),genre=get('genre'),tag=get('tag');
  input(['overview','trend','market','price','season','choice'].includes(view));
  input(Number.isInteger(from)&&Number.isInteger(to)&&from<=to&&min<=max);
  input(['1','0'].includes(indie)&&['all','paid','free'].includes(mode));
  input((!genre||visible.includes(genre))&&(!tag||tags.includes(tag)));
  const gi=genres.indexOf(genre),ti=tags.indexOf(tag),ii=genres.indexOf('Indie');
  const rows=games.filter(r=>r.y>=from&&r.y<=to&&r.p!==null&&r.p>=min&&r.p<=max
    &&(indie==='0'||r.g.includes(ii))&&(gi===-1||r.g.includes(gi))&&(ti===-1||r.t.includes(ti))
    &&(mode==='all'||(mode==='paid'?r.p>0:r.p===0)));
  const out={info,genres:visible,tags,summary:stats(rows)};
  if(!rows.length)return out;
  if(view==='overview'||view==='trend')out.years=frequency(rows,r=>r.y);
  if(view==='overview'||view==='market')out.market=scores(rows,genreKey(db));
  if(view==='market'&&get('by')==='tag')out.market=scores(rows,tagKey(db));
  if(view==='trend'){
    out.monthly=frequency(rows,r=>r.y*100+r.m);
    out.series=Array.from(groups(rows,genreKey(db)),([label,list])=>({label,series:frequency(list,r=>r.y),n:list.length}))
       .sort((a,b)=>b.n-a.n);
  }
  if(view==='price')out.bands=scores(rows,r=>[r.band]).sort((a,b)=>a.label-b.label).map(r=>({...r,label:bands[r.label]}));
  if(view==='season')out.seasons=scores(rows,r=>[r.m]).sort((a,b)=>a.label-b.label);
  if(view==='choice'){
    const choice=get('choice');input(!choice||visible.includes(choice));
    const budget=numeric('budget',20,0,info.max);
    out.decision=recommendation(rows,db,choice,budget);
  }
  out.evidence=out.decision?.evidence??sample(rows);
  return out;
}
