import {test,after} from 'node:test';
import {strict as assert} from 'node:assert';
import {catalog,close} from '../server/catalog.js';
import {analyze,InputError} from '../server/stats.js';

const db=await catalog();
const run=params=>analyze(db,new URLSearchParams(params));
after(close);

test('Katalog dan ringkasan sesuai audit Python',()=>{
  assert.equal(db.games.length,144946);
  const r=run({});
  assert.equal(r.summary.n,58490);
  assert.equal(r.years.at(-1).n,15265);
  assert.equal(r.summary.rev,1617.3);
  assert.equal(r.summary.count,38107);
  assert.equal(r.summary.reviews,38176);
});
test('Rekomendasi sama dengan hasil DuckDB',()=>{
  const {decision:d}=run({view:'choice'});
  assert.equal(d.total,243);
  assert.equal(d.best.label,'Simulation');
  assert.equal(d.best.n,126);
  assert.equal(d.best.risk,.4375);
  assert.equal(d.best.price,13.99);
  assert.equal(d.best.month,4);
  assert.equal(d.best.rev,472150);
  assert.equal(d.tags[0].label,'Exploration');
  assert.equal(d.check.label,'Simulation');
  assert.equal(d.check.month,4);
});
test('Genre manual dan batas harga',()=>{
  const {decision:d}=run({view:'choice',choice:'Strategy',budget:20});
  assert.equal(d.best.month,8);
  assert.equal(d.best.price,14.99);
  assert.equal(d.best.n,127);
  assert.equal(d.safe.month,8);
});
test('Seluruh kelompok harga dan periode konsisten',()=>{
  for(const [view,key] of [['trend','monthly'],['price','bands'],['season','seasons']]){
    const r=run({view});assert.equal(r[key].reduce((n,v)=>n+v.n,0),r.summary.n);
  }
  assert.equal(run({view:'price'}).bands.length,6);
  assert.equal(run({view:'season'}).seasons.length,12);
});
test('Filter gabungan, rentang kosong dan input salah',()=>{
  const r=run({genre:'Simulation',min:10,max:19.99,tag:'Exploration',mode:'paid'});
  assert.ok(r.summary.n>0);
  assert.ok(r.evidence.every(g=>g.p>=10&&g.p<20));
  assert.equal(run({mode:'free',min:5}).summary.n,0);
  assert.throws(()=>run({from:2025,to:2020}),InputError);
  assert.throws(()=>run({budget:-1,view:'choice'}),InputError);
  assert.throws(()=>run({genre:'Tidak dikenal'}),InputError);
});
test('Skor tag dalam batas dan game gratis dinilai terpisah',()=>{
  const r=run({view:'market',by:'tag'});
  assert.ok(r.market.every(g=>g.eligible?(g.score>=0&&g.score<=100.000001):g.score===null));
  // Seperti DuckDB, tidak ada sel gratis yang lolos ambang pada periode awal.
  assert.equal(run({view:'choice',budget:0,mode:'free'}).decision.empty,true);
  const free=run({view:'choice',budget:0,mode:'free',from:2015,to:2021});
  assert.equal(free.decision.best.label,'RPG');
  assert.equal(free.decision.best.month,2);
  assert.equal(free.decision.best.band,0);
  assert.equal(free.decision.best.rev,0);
});
