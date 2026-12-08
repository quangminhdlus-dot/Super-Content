export type AudioProfile='speech'|'raw';
export function microphoneConstraints(deviceId:string,profile:AudioProfile='speech'):MediaTrackConstraints {
  const supported=navigator.mediaDevices.getSupportedConstraints?.()||{};
  return {channelCount:1,...(deviceId?{deviceId:{exact:deviceId}}:{}),
    ...(supported.autoGainControl?{autoGainControl:profile==='speech'}:{}),
    ...(supported.noiseSuppression?{noiseSuppression:profile==='speech'}:{}),
    // Recording mode has no loudspeaker playback to cancel. This avoids aggressive echo gating.
    ...(supported.echoCancellation?{echoCancellation:false}:{}),
  };
}
export function signalLevel(samples:Float32Array){
  let power=0,peak=0,clipped=0;
  for(const value of samples){power+=value*value;peak=Math.max(peak,Math.abs(value));if(Math.abs(value)>=.98)clipped++;}
  return {rms:Math.sqrt(power/Math.max(1,samples.length)),peak,clipped:clipped/Math.max(1,samples.length)};
}
const quantile=(rows:number[],percent:number)=>[...rows].sort((a,b)=>a-b)[Math.min(rows.length-1,Math.floor(rows.length*percent))]||0;
export class MicrophoneCheck {
  private quiet:number[]=[];private voice:number[]=[];private peaks:number[]=[];private clips:number[]=[];
  add(samples:Float32Array,elapsed:number){
    const level=signalLevel(samples);(elapsed<2000?this.quiet:this.voice).push(level.rms);
    this.peaks.push(level.peak);this.clips.push(level.clipped);return level;
  }
  result(){
    const noise=quantile(this.quiet,.5),speech=quantile(this.voice,.75),peak=quantile(this.peaks,.99),clipped=quantile(this.clips,.95);
    const snrDb=10*Math.log10(Math.max(1e-10,speech*speech-noise*noise)/Math.max(1e-10,noise*noise));
    const state=this.quiet.length<10||this.voice.length<20?'incomplete':clipped>.005?'clipping':speech<.003?'weak':snrDb<10?'noisy':'good';
    const messages={incomplete:'Chưa đủ mẫu. Thử lại kiểm tra 6 giây.',clipping:'Tín hiệu bị vỡ. Giảm gain hoặc đặt micro xa hơn.',weak:'Giọng quá nhỏ. Đưa micro gần hơn hoặc dùng DJI Mic / micro ngoài.',noisy:'Giọng chưa rõ hơn nền nhiễu. Giảm tiếng phòng hoặc dùng micro gần người nói.',good:'Mức tín hiệu phù hợp cho lượt thử. Cần đọc thử để kiểm tra độ chính xác.'};
    return {state,message:messages[state],noiseRms:noise,speechRms:speech,peak,clipped,snrDb:Math.round(snrDb*10)/10};
  }
}
