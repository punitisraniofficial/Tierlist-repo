import { copyFile, mkdir, rm } from 'node:fs/promises';
import { files } from './assets.mjs';

const output=new URL('../public-build/',import.meta.url);
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
await Promise.all(Object.keys(files).map(name=>copyFile(new URL('../src/'+name,import.meta.url),new URL(name,output))));
console.log('Built Vercel static assets in public-build');
