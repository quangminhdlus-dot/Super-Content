import {openDB} from 'idb';

const keyPrefix='minilm-l12-q8-v1:';
const limit=2400;
let connection: ReturnType<typeof openDB> | undefined;
function database(){
  return connection??=openDB('super-prompter-semantic',1,{
    upgrade(db){
      const vectors=db.createObjectStore('vectors');
      vectors.createIndex('saved','saved');
    },
  });
}

export async function vectorKey(text:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return keyPrefix+Array.from(new Uint8Array(digest),number=>number.toString(16).padStart(2,'0')).join('');
}

export async function readVector(key:string):Promise<number[]|undefined>{
  const row=await (await database()).get('vectors',key);
  if(row?.vector instanceof Float32Array&&row.vector.length===384)return Array.from(row.vector);
}

export async function writeVector(key:string,vector:number[]){
  await (await database()).put('vectors',{vector:Float32Array.from(vector),saved:Date.now()},key);
}

export async function trimVectorCache() {
  const db=await database();
  const tx=db.transaction('vectors','readwrite');
  let excess=(await tx.store.count())-limit;
  if(excess>0){
    let row=await tx.store.index('saved').openCursor();
    while(row&&excess-->0){await row.delete();row=await row.continue();}
  }
  await tx.done;
}
