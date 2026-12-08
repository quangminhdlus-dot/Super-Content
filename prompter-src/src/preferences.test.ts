import {expect,it} from 'vitest';
import {migratePreferences,PREFERENCES_VERSION} from './preferences';
const defaults={speechEngine:'smart',aiEnabled:true,font:52,mirror:false,mic:'',keys:{toggle:'Space'}};
it.each(['whisper-base','whisper','browser','browser-device','sherpa-web','local','auto','deepgram'])('migrates legacy %s without touching unrelated settings',speechEngine=>{
  const next=migratePreferences(defaults,{speechEngine,aiEnabled:false,font:70,mirror:true,mic:'external',keys:{toggle:'Enter'}});
  expect(next).toEqual({...defaults,preferencesVersion:PREFERENCES_VERSION,speechEngine:'smart',aiEnabled:true,font:70,mirror:true,mic:'external',keys:{toggle:'Enter'}});
});
it('keeps an explicit current AI opt-out but never persists a technical engine',()=>{expect(migratePreferences(defaults,{preferencesVersion:2,aiEnabled:false,speechEngine:'whisper-base'})).toMatchObject({speechEngine:'smart',aiEnabled:false});});
