import Chart from 'chart.js/auto';
import {num,pct,money} from './format.js';

const active=[];
export const clear=()=>active.splice(0).forEach(c=>c.destroy());
function color(name){return getComputedStyle(document.documentElement).getPropertyValue('--'+name).trim()}
function palette(){return [color('accent'),color('alt'),'#7587ca','#b5943b','#ae6ca2','#539db6']}
function motion(){return!window.matchMedia('(prefers-reduced-motion: reduce)').matches}
function base(labels){
  const animate=motion();
  return {data:{labels,datasets:[]},options:{animation:animate?{duration:700,easing:'easeOutQuart'}:false,responsive:true,maintainAspectRatio:false,
    interaction:{mode:'index',intersect:false},layout:{padding:{top:12,right:10}},
    plugins:{legend:{display:false},tooltip:{backgroundColor:'#142e2b',padding:11,displayColors:false}},
    scales:{x:{ticks:{color:color('dim'),maxRotation:0,autoSkipPadding:14},border:{display:false},grid:{display:false}},
      y:{beginAtZero:true,border:{display:false},grid:{color:color('rule')},
        ticks:{color:color('dim'),maxTicksLimit:6,callback:v=>num(v)}}}}};
}
function show(id,config){
  Chart.defaults.font.family='DM, sans-serif';
  const canvas=document.getElementById(id);
  if(canvas)active.push(new Chart(canvas,config));
}
export function plot(id,labels,sets,type='line',kind='count'){
  const c=base(labels);
  c.type=type;
  const many=sets.length>1;
  c.options.plugins.legend={display:many,position:'bottom',align:'start',labels:{usePointStyle:true,boxHeight:6,color:color('fg')}};
  const fmt=v=>kind==='pct'?pct(v):kind==='usd'?money(v,0):num(v,kind==='index'?2:0);
  c.options.plugins.tooltip.callbacks={label:ctx=>ctx.dataset.label+'   '+fmt(ctx.parsed.y)};
  c.options.scales.y.ticks.callback=v=>kind==='pct'?pct(v,0):kind==='index'?num(v,2):num(v);
  if(kind==='pct')c.options.scales.y.max=1;
  c.data.datasets=sets.map(([label,data],i)=>{
    const col=palette()[i%6];
    const fill=type==='line'&&!many;
    return {label,data,fill,tension:.18,pointRadius:labels.length<20?4:0,pointHoverRadius:6,
      pointBackgroundColor:color('panel'),pointBorderWidth:2.5,borderColor:col,
      borderWidth:type==='bar'?0:2.8,borderRadius:4,maxBarThickness:52,
      backgroundColor:fill?({chart})=>{
        const g=chart.ctx.createLinearGradient(0,0,0,chart.height);
        g.addColorStop(0,col+'45');g.addColorStop(1,col+'02');return g;
      }:kind==='pct'?color('alt'):col};
  });
  show(id,c);
}
export function scatter(list,key){
  const c=base([]);
  c.type='scatter';
  c.options.interaction={mode:'nearest',intersect:false};
  c.options.scales.x.type='logarithmic';
  c.options.scales.x.title={display:true,text:'Jumlah game (skala log)',color:color('dim')};
  c.options.scales.x.ticks.callback=v=>Number.isInteger(Math.log10(v))?num(v):'';
  c.options.scales.y.title={display:true,text:key==='own'?'Median pemilik':'Median omzet (USD)',color:color('dim')};
  const dataset=list.filter(r=>r.eligible).map(r=>({x:r.n,y:r[key],item:r}));
  c.data.datasets=[{data:dataset,pointRadius:dataset.length>30?5:8,pointHoverRadius:10,
    backgroundColor:dataset.map(p=>p.item.score>=50?color('alt'):color('accent')+'b0')}];
  c.options.plugins.tooltip.callbacks={title:items=>items[0]?.raw.item.label,
    label:({raw:r})=>[num(r.x)+' game',key==='own'?num(r.y)+' pemilik':money(r.y,0),'Skor '+num(r.item.score,2)]};
  show('map',c);
}
