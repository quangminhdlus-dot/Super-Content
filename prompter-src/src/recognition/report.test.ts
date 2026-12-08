import {it,expect} from 'vitest';
import {sanitizeEvents} from './report';
it('báo cáo không lấy raw detail, kịch bản, bản nhận diện hoặc deviceId',()=>{
 const result=JSON.stringify(sanitizeEvents([{time:'2026-11-24',event:'transcribe-response',detail:'PRIVATE_SCRIPT PRIVATE_AUDIO_TRANSCRIPT',metrics:{processing_ms:200,result_chars:22,deviceId:'PRIVATE_DEVICE',transcript:'PRIVATE_TEXT',script:'PRIVATE_CONTENT'}}]));
 expect(result).toContain('processing_ms');expect(result).not.toContain('PRIVATE_');
});
