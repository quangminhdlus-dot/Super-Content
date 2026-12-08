import {expect,it} from 'vitest';
import {MicrophoneCheck,signalLevel} from './audioQuality';
function check(noise:number,voice:number){const check=new MicrophoneCheck();for(let time=0;time<6000;time+=50)check.add(new Float32Array(160).fill(time<2000?noise:voice),time);return check.result();}
it('measures clipping and RMS rather than only a volume bar',()=>{expect(signalLevel(new Float32Array([1,-1,0,0]))).toMatchObject({peak:1,clipped:.5});expect(check(.001,1).state).toBe('clipping');});
it('distinguishes a weak voice, a noisy room and a clear test signal',()=>{expect(check(.0001,.001).state).toBe('weak');expect(check(.02,.03).state).toBe('noisy');expect(check(.001,.02).state).toBe('good');});
