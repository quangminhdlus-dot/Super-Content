import {assignTakes,forgetRecoveredTake} from './takes';
export type Draft={owner?:string;contentId?:string;title?:string;framing?:'portrait'|'landscape';take?:number;savedAt?:string;id:string;created:string;mime:string;chunks:number;bytes:number;seconds:number;complete:boolean;reason?:string;settings:MediaTrackSettings;audio:MediaTrackSettings;videoBitrate:number;audioBitrate:number};
const folder='super-prompter-recordings';
const lockName=(id:string)=>'super-content-video:'+id;
async function holdDraft(id:string):Promise<()=>void>{
 if(!navigator.locks)return ()=>{};
 return new Promise((ready,reject)=>{void navigator.locks.request(lockName(id),()=>new Promise<void>(release=>ready(release))).catch(reject);});
}
async function home(){if(!navigator.storage?.getDirectory)throw Error('Không có bộ lưu video cục bộ an toàn. Cần Safari mới có OPFS; không quay dài bằng RAM.');return(await navigator.storage.getDirectory()).getDirectoryHandle(folder,{create:true});}
async function write(dir:FileSystemDirectoryHandle,name:string,body:Blob|string){const file=await dir.getFileHandle(name,{create:true}),writer=await file.createWritable();try{await writer.write(body);await writer.close();}catch(e){await writer.abort().catch(()=>{});throw e;}}
export class DraftStore{
 constructor(readonly meta:Draft,private dir:FileSystemDirectoryHandle,private release:()=>void){}
 static async create(meta:Draft){const release=await holdDraft(meta.id);try{const dir=await(await home()).getDirectoryHandle(meta.id,{create:true});const store=new DraftStore(meta,dir,release);await store.save();return store;}catch(error){release();throw error;}}
 private save(){return write(this.dir,'manifest.json',JSON.stringify(this.meta));}
 async append(blob:Blob){const index=this.meta.chunks;await write(this.dir,index+'.chunk',blob);this.meta.chunks++;this.meta.bytes+=blob.size;await this.save();}
 async finish(seconds:number,reason?:string){this.meta.seconds=seconds;this.meta.complete=!reason;this.meta.reason=reason;try{await this.save();}finally{this.release();}}
 static async list(owner?:string,contentId?:string){const root=await home(),items:Draft[]=[];for await(const [name,handle] of (root as unknown as {entries():AsyncIterable<[string,FileSystemHandle]>}).entries()){if(handle.kind!=='directory')continue;try{const dir=await root.getDirectoryHandle(name);const meta:Draft=JSON.parse(await(await dir.getFileHandle('manifest.json')).getFile().then(file=>file.text()));
if(meta.id!==name||(owner!==undefined&&meta.owner!==owner&&!(owner==='demo'&&!meta.owner))||(contentId!==undefined&&meta.contentId!==contentId))continue;
try{meta.savedAt=await(await(await dir.getFileHandle('saved.txt')).getFile()).text();}catch{}
// A committed chunk can outlive a failed manifest update; recover every contiguous file.
let chunks=0,bytes=0;while(true){try{const file=await(await dir.getFileHandle(chunks+'.chunk')).getFile();bytes+=file.size;chunks++;}catch{break;}}
if(chunks!==meta.chunks||bytes!==meta.bytes){meta.complete=false;meta.reason='Đã phục hồi các phần video trên đĩa; kiểm tra tệp trước khi xóa.';}meta.chunks=chunks;meta.bytes=bytes;items.push(meta);}catch{/* Never remove an unrecognized draft automatically. */}}return items.sort((a,b)=>b.created.localeCompare(a.created));}
 static async catalog(owner:string,titles:Record<string,string>,contentId?:string){
 const held=new Set((await navigator.locks?.query().catch(()=>undefined))?.held?.map(lock=>lock.name));
 const clips=(await this.list(owner,contentId)).filter(item=>item.bytes>0&&!held.has(lockName(item.id)));
 try{await assignTakes(owner,clips,titles);}catch{/* Keep legacy recordings accessible if the local index is unavailable. */}
 return clips;}
 static async nextTake(owner:string,contentId:string,title:string){return assignTakes(owner,(await this.list(owner,contentId)).filter(item=>item.bytes>0),{[contentId]:title},contentId);}
 static async markSaved(id:string){const dir=await(await home()).getDirectoryHandle(id);const savedAt=new Date().toISOString();await write(dir,'saved.txt',savedAt);return savedAt;}
 static async file(meta:Draft,prefix='Super-Prompter',name?:string){const dir=await(await home()).getDirectoryHandle(meta.id),parts:File[]=[];for(let i=0;i<meta.chunks;i++)parts.push(await(await dir.getFileHandle(i+'.chunk')).getFile());return new File(parts,(name||prefix+'-'+meta.created.replace(/[:.]/g,'-'))+(meta.mime.includes('mp4')?'.mp4':'.webm'),{type:meta.mime.split(';')[0]});}
 static async remove(id:string,owner?:string,contentId?:string){
 const remove=async()=>{
  await(await home()).removeEntry(id,{recursive:true});
  if(owner&&contentId)await forgetRecoveredTake(owner,contentId,id).catch(()=>{});
 };
 if(!navigator.locks)return remove();
 await navigator.locks.request(lockName(id),{ifAvailable:true},async lock=>{if(!lock)throw Error('Video đang được ghi. Hãy dừng quay trước khi xóa.');await remove();});
 }
}
