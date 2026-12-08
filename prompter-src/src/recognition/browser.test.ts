import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest';
import {BrowserSpeech,type SpeechCallbacks} from './browser';
let instances:any[],cb:SpeechCallbacks,track:any,media:any;
beforeEach(()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-24T00:00:00Z'));instances=[];
  track={label:'Micro kiểm thử',onended:null,stop:vi.fn()};media={getTracks:()=>[track],getAudioTracks:()=>[track]};
  class Mock {start=vi.fn();abort=vi.fn();constructor(){instances.push(this)}}
  vi.stubGlobal('window',{SpeechRecognition:Mock});
  vi.stubGlobal('navigator',{userAgent:'Mozilla/5.0 Chrome/140.0.0.0',mediaDevices:{getUserMedia:vi.fn().mockResolvedValue(media)}});
  cb={result:vi.fn(),status:vi.fn(),fatal:vi.fn(),phase:vi.fn(),diagnostic:vi.fn()};
});
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals()});
describe('Vòng đời Chrome SpeechRecognition',()=>{
  it('preflight micro, vi-VN và không tạo hai phiên khi gọi start hai lần',async()=>{const e=new BrowserSpeech(cb);await Promise.all([e.start(),e.start()]);expect(instances).toHaveLength(1);expect(instances[0]).toMatchObject({lang:'vi-VN',continuous:true,interimResults:true});expect(track.stop).toHaveBeenCalledOnce();expect(instances[0].start).toHaveBeenCalledWith();e.stop()});
  it('lỗi network thử lại tăng dần đúng 4 lần rồi dừng, có mã lỗi',async()=>{
    const e=new BrowserSpeech(cb);await e.start();for(const delay of [800,1600,3200,6400]){const r=instances.at(-1);r.onstart();r.onerror({error:'network'});r.onend();expect(cb.fatal).not.toHaveBeenCalled();vi.advanceTimersByTime(delay-1);expect(instances.at(-1)).toBe(r);vi.advanceTimersByTime(1)}
    const r=instances.at(-1);r.onerror({error:'network'});r.onend();expect(instances).toHaveLength(5);expect(cb.fatal).toHaveBeenCalledWith('network');expect(cb.status).toHaveBeenLastCalledWith(expect.stringContaining('[network]'));vi.advanceTimersByTime(60000);expect(instances).toHaveLength(5);
  });
  it('người dùng dừng trong lúc chờ thử lại không tự khởi động',async()=>{const e=new BrowserSpeech(cb);await e.start();const r=instances[0];r.onerror({error:'network'});const end=r.onend;r.onend();e.stop();end();vi.advanceTimersByTime(60000);expect(instances).toHaveLength(1);expect(cb.phase).toHaveBeenLastCalledWith('paused')});
  it.each(['not-allowed','audio-capture','service-not-allowed','language-not-supported'])('lỗi không phục hồi %s không lặp',async code=>{const e=new BrowserSpeech(cb);await e.start();instances[0].onerror({error:code});vi.advanceTimersByTime(60000);expect(instances).toHaveLength(1);expect(cb.fatal).toHaveBeenCalledWith(code)});
  it('watchdog xử lý network không có onend, không khởi động phiên thứ hai ngay',async()=>{const e=new BrowserSpeech(cb);await e.start();instances[0].onerror({error:'network'});vi.advanceTimersByTime(1499);expect(instances).toHaveLength(1);vi.advanceTimersByTime(1);expect(instances[0].abort).toHaveBeenCalledOnce();vi.advanceTimersByTime(800);expect(instances).toHaveLength(2);e.stop()});
  it('im lặng dài có thể tiếp tục nhiều lượt mà không hết ngân sách lỗi',async()=>{const e=new BrowserSpeech(cb);await e.start();for(let i=0;i<8;i++){const r=instances.at(-1);r.onstart();vi.advanceTimersByTime(10000);r.onerror({error:'no-speech'});r.onend();vi.advanceTimersByTime(600)}expect(cb.fatal).not.toHaveBeenCalled();expect(instances).toHaveLength(9);e.stop()});
  it('từ chối quyền getUserMedia không bị gán nhầm thành network',async()=>{vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(Object.assign(new Error('denied'),{name:'NotAllowedError'}));const e=new BrowserSpeech(cb);await e.start();expect(instances).toHaveLength(0);expect(cb.fatal).toHaveBeenCalledWith('NotAllowedError');expect(cb.status).toHaveBeenLastCalledWith(expect.stringContaining('[NotAllowedError]'))});
  it('dừng khi hộp quyền đang chờ: luồng đến muộn được đóng và không bắt đầu ASR',async()=>{let resolve!:(value:MediaStream)=>void;vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(()=>new Promise(r=>resolve=r));const e=new BrowserSpeech(cb);const start=e.start();e.stop();resolve(media);await start;expect(track.stop).toHaveBeenCalledOnce();expect(instances).toHaveLength(0)});
  it('micro riêng truyền audioTrack và giải phóng đúng khi dừng',async()=>{const e=new BrowserSpeech(cb,'external');await e.start();expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({audio:{deviceId:{exact:'external'}}});expect(instances[0].start).toHaveBeenCalledWith(track);expect(track.stop).not.toHaveBeenCalled();e.stop();expect(track.stop).toHaveBeenCalledOnce()});
  it('ghi đủ sự kiện chẩn đoán và chuyển kết quả tạm thời / cuối',async()=>{const e=new BrowserSpeech(cb);await e.start();const r=instances[0];r.onstart();r.onaudiostart();r.onspeechstart();r.onresult({resultIndex:0,results:[{isFinal:false,0:{transcript:'câu kiểm thử'}}]});r.onspeechend();r.onaudioend();r.onend();expect(cb.result).toHaveBeenCalledWith('câu kiểm thử',false,{speechAt:expect.any(Number)});const events=vi.mocked(cb.diagnostic!).mock.calls.map(([d])=>d.event);for(const name of ['onstart','onaudiostart','onspeechstart','onresult','onspeechend','onaudioend','onend'])expect(events).toContain(name);e.stop()});
});
