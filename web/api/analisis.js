import {catalog} from '../server/catalog.js';
import {analyze,InputError} from '../server/stats.js';

export default async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'){res.setHeader('Allow','GET');res.writeHead(405);return res.end('{}')}
  try{
    if(req.url.length>1600)throw new InputError();
    const params=new URL(req.url,'http://localhost').searchParams;
    const data=analyze(await catalog(),params);
    res.setHeader('Cache-Control','public, max-age=30, s-maxage=1800, stale-while-revalidate=600');
    res.end(JSON.stringify(data));
  }catch(e){
    // Pesan koneksi dan alamat basis data tidak boleh keluar bersama respons.
    res.setHeader('Cache-Control','no-store');
    res.statusCode=e instanceof InputError?400:503;
    res.end(JSON.stringify({error:res.statusCode===400?'Periksa kembali rentang dan pilihan filter.':'Katalog belum tersedia. Coba kembali sebentar lagi.'}));
  }
}
