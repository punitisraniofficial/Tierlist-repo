import { readFile, writeFile, mkdir } from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const files={'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8','intro.js':'text/javascript; charset=utf-8','intro.css':'text/css; charset=utf-8','style.css':'text/css; charset=utf-8','favicon.svg':'image/svg+xml','nanase-ruvvi-logo.jpg':'image/jpeg','ruvvi-stream-credits-16x9.png':'image/png','ruvvi.webp':'image/webp','jost.ttf':'font/ttf','jost-bold.ttf':'font/ttf','playfair.ttf':'font/ttf'};
const data={};
for(const [f,m] of Object.entries(files))data['/'+f]=[m,(await readFile(new URL('src/'+f,root))).toString('base64')];
await mkdir(new URL('worker/',root),{recursive:true});
const logic=await readFile(new URL('src/worker.mjs',root),'utf8');
await writeFile(new URL('worker/index.js',root),'const ASSETS = '+JSON.stringify(data)+';\n'+logic);
