import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import worker from '../worker/index.js';
const arg=process.argv.indexOf('--port');
const port=Number(arg>=0?process.argv[arg+1]:(process.env.PORT||8787));
createServer(async (req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost:'+port);
  const result=await worker.fetch(new Request(url,{method:req.method,headers:req.headers}));
  res.writeHead(result.status,Object.fromEntries(result.headers.entries()));
  if(req.method==='HEAD'||!result.body)return res.end();
  const body=Readable.fromWeb(result.body);res.on('close',()=>body.destroy());body.on('error',()=>res.destroy());body.pipe(res);
 }catch(e){res.writeHead(500);res.end('Server error: '+e.message)}
}).listen(port,'127.0.0.1',()=>console.log('Tierlist stream: http://localhost:'+port));
