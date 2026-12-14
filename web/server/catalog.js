import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';

let cached, client, expires = 0;
async function load() {
  const uri = process.env.MONGODB_URI;
  let bytes, meta;
  if (uri) {
    // Ambil satu ekspor atomik yang dibuat dari koleksi game.
    const {MongoClient} = await import('mongodb');
    client ??= new MongoClient(uri, {serverSelectionTimeoutMS:5000,maxPoolSize:3});
    const doc = await client.db('steam_indie').collection('exports').findOne({_id:'steam-indie/v1'});
    if (!doc) throw new Error('Ekspor belum dibuat');
    bytes = Buffer.from(doc.gzip.value());
    meta = doc.meta;
  } else {
    const dir = join(process.cwd(),'server');
    bytes = await readFile(join(dir,'catalog.json.gz'));
    meta = JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'));
  }
  if(createHash('sha256').update(bytes).digest('hex') !== meta.sha256) throw new Error('Arsip berubah');
  const {genres,tags,rows}=JSON.parse(gunzipSync(bytes));
  if (rows.length!==meta.total) throw new Error('Katalog tidak lengkap');
  // Harga dipetakan sebelum agregasi. Nilai 0–0 pemilik sudah menjadi null di clean.py.
  const games=rows.map(([id,name,y,m,p,lo,hi,pos,neg,g,t,d])=>{
    const owners=hi===null?null:(hi+lo)/2;
    return {id,name,y,m,d,p,g,t,lo,hi,owners,
      band:p===0?0:p<5?1:p<10?2:p<20?3:p<=30?4:5,
      rev:owners===null||p===null?null:Math.round(owners*p*100)/100,
      ratio:pos!==null&&neg!==null&&pos+neg>0?pos/(pos+neg):null};
  });
  const info={total:meta.total,before:meta.before,cutoff:meta.cutoff,first:meta.first,last:meta.last,
    max:meta.maxPrice,spy:meta.spy,store:meta.store,source:uri?'MongoDB':'Snapshot MongoDB'};
  return {genres,tags,games,info};
}

export function catalog(){
  if(!cached || Date.now()>expires){
    expires=Date.now()+(process.env.MONGODB_URI?60000:86400000);
    cached=load().catch(e=>{cached=undefined;throw e});
  }
  return cached;
}
export async function close(){await client?.close();cached=client=undefined}
