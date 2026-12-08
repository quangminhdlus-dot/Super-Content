import {openDB} from 'idb';
export type Script={id:string;title:string;content:string;updated:number};
const db=openDB('super-prompter',1,{upgrade(db){db.createObjectStore('scripts',{keyPath:'id'});db.createObjectStore('settings')}});
export const storage={
  list:async()=> (await (await db).getAll('scripts') as Script[]).sort((a,b)=>b.updated-a.updated),
  save:async(s:Script)=>{await (await db).put('scripts',s)},
  remove:async(id:string)=>{await (await db).delete('scripts',id)},
  settings:async()=> (await db).get('settings','preferences'),
  saveSettings:async(s:unknown)=>{await (await db).put('settings',s,'preferences')},
  deviceValue:async<T>(key:string)=> (await (await db).get('settings',key)) as T|undefined,
  setDeviceValue:async(key:string,value:unknown)=>{await (await db).put('settings',value,key)},
};
