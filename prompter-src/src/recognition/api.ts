import {WEB_BUILD} from '../web';
export const APP_VERSION=WEB_BUILD?'1.4.1-web':'1.2.0';
export const API_VERSION=2;
/** Audio and API requests always go to the page origin, never to a fallback port. */
export function resolveApiOrigin(origin:string){const url=new URL(origin);if(!['http:','https:'].includes(url.protocol))throw Error('Mở ứng dụng qua lối tắt Windows [invalid-origin]');return url.origin}
export const API_ORIGIN=typeof window!=='undefined'&&window.location?.origin?resolveApiOrigin(window.location.origin):'http://127.0.0.1:4173';
export type BackendHealth={status:'ready'|'loading'|'missing'|'error';engine:string;backend_version:string;api_version:number;model:string;error:string;error_code?:string;semantic_ready:boolean;startup_stage?:string;download?:{status:string;progress:number;kind:string};model_files?:{complete:boolean;files:Array<{name:string;exists:boolean;bytes:number}>}};
export async function fetchHealth(signal?:AbortSignal):Promise<BackendHealth>{const response=await fetch(API_ORIGIN+'/health',{cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});if(!response.ok)throw Error(`Kết nối backend HTTP ${response.status} [health-http]`);return response.json()}
