import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import handler from './api/analisis.js';
import masukan from './api/masukan.js';

// Hanya file hasil build yang bisa diakses dari browser.
if(process.env.SNAPSHOT!=='1')process.env.MONGODB_URI??='mongodb://127.0.0.1:27017';
const port=Number(process.env.PORT||4173);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml','.txt':'text/plain'};
createServer(async (req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/analisis')return handler(req,res);
  if(url.pathname==='/api/masukan')return masukan(req,res);
  const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
  if(/^[\w.-]+$/.test(file)&&mime[extname(file)]){
    try{const body=await readFile('dist/'+file);res.setHeader('Content-Type',mime[extname(file)]);res.end(body);return}
    catch{}
  }
  res.statusCode=404;res.end('Tidak ditemukan');
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
