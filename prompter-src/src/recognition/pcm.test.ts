import {describe,it,expect} from 'vitest';
import {PCM16Resampler} from '../../public/pcm-capture.js';
describe('PCM từ micro thật về 16 kHz',()=>{
 it.each([16000,44100,48000,96000])('giữ thời lượng và mức DC ở %i Hz',rate=>{const converter=new PCM16Resampler(rate);const result:number[]=[];for(let off=0;off<rate;off+=128)result.push(...converter.push(new Float32Array(Math.min(128,rate-off)).fill(.125)));expect(result).toHaveLength(16000);expect(result.every(x=>Math.abs(x-.125)<1e-6)).toBe(true)});
 it('chia khối không thay kết quả, không trôi tần số',()=>{const input=Float32Array.from({length:44100},(_,i)=>Math.sin(i/44100*2*Math.PI*1000)*.1);const a=new PCM16Resampler(44100).push(input),b:number[]=[];const converter=new PCM16Resampler(44100);for(let i=0;i<input.length;i+=127)b.push(...converter.push(input.slice(i,i+127)));expect(b).toEqual(a);expect(Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length)).toBeGreaterThan(.06)});
});
