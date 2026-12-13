import {readFile,writeFile,rename,mkdir,unlink} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const root=fileURLToPath(new URL('../',import.meta.url));
const owners=new Set(['engine','vehicles','characters','gameplay','city','buildings','env','nature','materials','uiaudio']);
const ownerBoard=owner=>['audio','ui'].includes(owner)?'uiaudio':owners.has(owner)?owner:'engine';
const clean=value=>String(value??'unknown').replace(/[^a-zA-Z0-9 .+#_/()-]/g,' ').slice(0,126);
export async function appendEntry(owner,key,line,base=root){
  // The only cross-owner edit is the requested non-finite geometry alert.
  if(owner!=='engine'&&!key.startsWith('bounds-'))throw Error('Owner board restricted');
  const file=path.join(base,'docs/board',ownerBoard(owner)+'.md');
  const marker='<!-- '+key+' -->',temp=file+'.'+randomUUID()+'.tmp';
  for(let i=0;i<8;i++){
    const old=await readFile(file,'utf8');
    if(old.includes(marker))return false;
    try{
      await writeFile(temp,line+' '+marker+'\n\n'+old);
      if(await readFile(file,'utf8')===old){
        await rename(temp,file);return true
      }
    }finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e})}
    await delay(50)
  }
  throw Error('Concurrent edit to '+file)
}
export async function recordBounds(record,base=root){
  const item=record.firstNonFinite,owner=ownerBoard(record.owner);
  const key='bounds-'+createHash('sha256').update(JSON.stringify([owner,record.mesh,record.geometry,item])).digest('hex').slice(0,14);
  const dir=path.join(base,'out/engine/bounds');
  await mkdir(dir,{recursive:true});
  const file=path.join(dir,key+'.json');
  try{await writeFile(file,JSON.stringify(record,null,2),{flag:'wx'})}
  catch(e){if(e.code!=='EEXIST')throw e}
  const line='**QA P1 · '+owner+' · invalid bounds** '+clean(record.mesh)+' ('+clean(record.geometry)+') '+
    (item?'vertex '+clean(item.vertex)+' component '+clean(item.component)+' scalar '+clean(item.index)+' = '+clean(item.value):'non-finite sphere, inspect morph attributes')+
    '. [Trace and owner](../../out/engine/bounds/'+key+'.json).';
  return appendEntry(owner,key,line,base)
}
let queue=Promise.resolve();
const watched=new WeakSet();
export function watchBounds(page){
  const ctx=page.context(),prefix='[bounds] non-finite bounding sphere ';
  if(watched.has(ctx))return;
  watched.add(ctx);
  ctx.on('console',msg=>{
    if(msg.type()!=='error')return;
    const src=msg.text();
    if(!src.startsWith(prefix))return;
    queue=queue.then(()=>recordBounds(JSON.parse(src.slice(prefix.length)))).catch(e=>{console.error('Bounds filing failed',e);process.exitCode=1})
  })
}
export const flushBounds=()=>queue;
