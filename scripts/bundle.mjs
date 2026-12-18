import {files} from './assets.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const root=new URL('../',import.meta.url);

const data={};
for(const [f,m] of Object.entries(files))data['/'+f]=[m,(await readFile(new URL('src/'+f,root))).toString('base64')];
await mkdir(new URL('worker/',root),{recursive:true});
const logic=await readFile(new URL('src/worker.mjs',root),'utf8');
await writeFile(new URL('worker/index.js',root),'const ASSETS = '+JSON.stringify(data)+';\n'+logic);
