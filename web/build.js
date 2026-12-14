import {build} from 'esbuild';
import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {catalog,close} from './server/catalog.js';

// Pastikan Vercel dapat membaca arsip sebelum menerbitkan antarmuka.
const db=await catalog();
console.log('Game terverifikasi:',db.games.length);
await close();
await mkdir('dist',{recursive:true});
for(const file of ['index.html','style.css','mark.svg'])await copyFile('public/'+file,'dist/'+file);
const font='node_modules/@fontsource-variable/dm-sans/';
await copyFile(font+'files/dm-sans-latin-wght-normal.woff2','dist/dmsans.woff2');
const notices=[];
for(const file of [font+'LICENSE','node_modules/lucide/LICENSE','node_modules/chart.js/LICENSE.md']){
  notices.push(await readFile(file,'utf8'));
}
await writeFile('dist/licenses.txt',notices.join('\n\n'));
await build({entryPoints:['public/app.js'],bundle:true,format:'esm',target:'es2022',outfile:'dist/app.js',minify:true});
