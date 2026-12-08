import {APP_VERSION,API_VERSION,API_ORIGIN} from './api';
import type {SpeechDiagnostic,SpeechPhase} from './browser';
import {WEB_BUILD} from '../web';
const metricKeys=new Set(['api_origin','api_version','app_version','backend_status','backend_version','channels','context_state','final','frames','http_status','input_rate','output_rate','pcm_bytes','phase','processing_ms','request_id','requests','result_chars','results','retry','rms','round_trip_ms','samples','seconds','stage','threshold','track_enabled','track_muted','track_rate','track_state','index','confidence','accepted','scroll_top','auto_gain_control','noise_suppression','echo_cancellation','capture_ms','buffer_ms','first_buffer_ms','silence_ms','queue_ms','pending_requests']);
export function sanitizeEvents(events:SpeechDiagnostic[]){return events.map(e=>({time:e.time,event:e.event.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64),...(e.code?{code:e.code.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64)}:{}),...(e.metrics?{metrics:Object.fromEntries(Object.entries(e.metrics).filter(([key,value])=>metricKeys.has(key)&&(value===null||typeof value==='boolean'||typeof value==='number'||typeof value==='string'&&value.length<=200)))}:{})}))}
export async function collectDiagnosticReport(input:{events:SpeechDiagnostic[];phase:SpeechPhase;engine:string;explicitMicrophone:boolean;microphoneTestActive:boolean}){
 const checks:Record<string,unknown>={};
 for(const path of WEB_BUILD?[]:['/health','/diagnostics']){
  try{const r=await fetch(API_ORIGIN+path,{cache:'no-store',signal:AbortSignal.timeout(5000)});let data:unknown=null;if(r.ok){const body=await r.json();data=path==='/health'?{backend_version:body.backend_version||'legacy',api_version:body.api_version||1,status:body.status,error_code:body.error_code,model:body.model,listen_port:body.listen_port,model_files:body.model_files}:body}checks[path]={connected:true,http_status:r.status,data}}
  catch(e){checks[path]={connected:false,error_code:e instanceof Error?e.name:'unknown'}}
 }
 let permission='unknown';try{permission=(await navigator.permissions.query({name:'microphone' as PermissionName})).state}catch{}
 return {schema_version:1,created_at:new Date().toISOString(),frontend:{app_version:APP_VERSION,expected_api_version:API_VERSION,page_origin:window.location.origin,api_origin:API_ORIGIN,secure_context:window.isSecureContext,browser:navigator.userAgent},microphone:{permission,selection:input.explicitMicrophone?'explicit':'default',test_active:input.microphoneTestActive},session:{phase:input.phase,engine:input.engine},backend_checks:checks,events:sanitizeEvents(input.events),privacy:{audio_included:false,script_included:false,recognized_text_included:false,microphone_device_id_included:false,microphone_name_included:false}};
}
