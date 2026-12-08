import {expect,test} from 'vitest';
import {prepareScript,ScriptGuide} from './guide';
import {segmentScript,Tracker} from './matcher';
import {indexWords,partialProgress} from './progress';

const variants='AI đang viết nội dung.\nAI đang thiết kế.\nAI đang lập trình.';
const ideas='Bạn là những gì bạn ăn.\nMỗi ngày, hãy dành thời gian vận động để có một cơ thể khỏe mạnh.\nTôi không biết ngày mai như thế nào nhưng tôi sẽ nỗ lực hết mình.\nCảm ơn bạn đã lắng nghe.';
const cases:{name:string;script:string;start:number;heard:string;scores?:Record<number,number>;expected:number;accepted:boolean}[]=[
  {name:'gần giống: viết',script:variants,start:0,heard:'AI đang hỗ trợ chúng ta viết nội dung.',expected:0,accepted:true},
  {name:'gần giống: thiết kế',script:variants,start:0,heard:'AI đang hỗ trợ chúng ta thiết kế.',expected:1,accepted:true},
  {name:'gần giống: lập trình',script:variants,start:1,heard:'AI đang hỗ trợ chúng ta lập trình.',expected:2,accepted:true},
  {name:'phần mở đầu dùng chung',script:variants,start:1,heard:'AI đang hỗ trợ chúng ta rất nhiều.',expected:1,accepted:false},
  {name:'đọc đúng',script:ideas,start:0,heard:'Bạn là những gì bạn ăn.',expected:0,accepted:true},
  {name:'đổi đại từ và thêm từ',script:ideas,start:0,heard:'Chúng ta là những gì chúng ta ăn vào.',scores:{0:.776,1:.250},expected:0,accepted:true},
  {name:'đổi cách diễn đạt',script:ideas,start:1,heard:'Tôi mặc kệ ngày mai như thế nào, việc của tôi là nỗ lực hết mình.',scores:{1:.379,2:.712,3:.194},expected:2,accepted:true},
  {name:'đảo cụm từ',script:variants,start:0,heard:'Viết nội dung là việc AI đang làm.',expected:0,accepted:true},
  {name:'rút gọn',script:variants,start:1,heard:'lập trình',expected:2,accepted:true},
  {name:'bỏ qua một câu',script:ideas,start:0,heard:'Tôi không biết ngày mai như thế nào nhưng tôi sẽ nỗ lực hết mình.',expected:2,accepted:true},
  {name:'ngoài kịch bản',script:ideas,start:1,heard:'Tôi cần sửa chiếc xe trước cửa nhà vào chiều thứ bảy.',expected:1,accepted:false},
  {name:'ý lặp lại ở xa',script:variants+'\nMời bạn nghe tiếp.\nAI đang thiết kế.',start:0,heard:'Hôm nay AI đang thiết kế.',expected:1,accepted:true},
];

test('Vietnamese benchmark, old and new tracker on the same cases',()=>{
  const outcome=cases.map(item=>{
    const segments=segmentScript(item.script);
    const old=new Tracker(),guide=new ScriptGuide();
    old.reset(item.start);guide.reset(item.start);
    const baseline=partialProgress(item.heard,indexWords(segments),item.start)
      ?? old.evaluate(item.heard,true,segments,item.scores);
    const next=guide.evaluate(item.heard,true,prepareScript(segments),{now:2000,semantic:item.scores});
    return {name:item.name,correct:next.index===item.expected&&next.accepted===item.accepted,baselineCorrect:baseline.index===item.expected
      && (('accepted' in baseline?baseline.accepted:true)===item.accepted),index:next.index,confidence:next.confidence};
  });
  console.log(JSON.stringify(outcome));
  expect(outcome.filter(row=>!row.correct).map(row=>row.name)).toEqual([]);
});

test('interim results wait for a cue and never use shared stems to jump',()=>{
  const guide=new ScriptGuide(),script=prepareScript(segmentScript(variants));
  expect(guide.evaluate('AI đang hỗ trợ chúng ta',false,script,{now:0,utterance:0}).accepted).toBe(false);
  const result=guide.evaluate('AI đang hỗ trợ thiết kế',false,script,{now:400,utterance:0});
  expect(result).toMatchObject({index:1,accepted:true});
});

test('local ordering, deliberate rereading and return from off-script words',()=>{
  const script=prepareScript(segmentScript(ideas));
  const guide=new ScriptGuide();
  guide.reset(2);
  const outside=guide.evaluate(cases[10].heard,true,script,{now:1000});
  expect(outside.accepted).toBe(false);
  const before=guide.evaluate('Mỗi ngày hãy dành thời gian vận động',false,script,{now:1700});
  expect(before.index).toBe(2);
  const reread=guide.evaluate('Mỗi ngày hãy dành thời gian vận động để có một cơ thể khỏe mạnh',true,script,{now:2100});
  expect(reread).toMatchObject({index:1,accepted:true});
});

test('a unique next-line opening needs no second delayed ASR hypothesis',()=>{
  const script=prepareScript(segmentScript('Đây là phần giới thiệu.\nBác sĩ nói về sức khỏe hôm nay.\nCảm ơn và hẹn gặp lại.'));
  expect(new ScriptGuide().evaluate('bác sĩ',false,script,{now:1000})).toMatchObject({accepted:true,index:1});
});
test('shared openings and skips cannot use the early one-line transition',()=>{
  const script=prepareScript(segmentScript('Bác sĩ nói về thuốc.\nBác sĩ nói về dinh dưỡng.\nThiết kế mang đến điều mới.'));
  const guide=new ScriptGuide();expect(guide.evaluate('bác sĩ',false,script,{now:0}).accepted).toBe(false);
  expect(guide.evaluate('thiết kế',false,script,{now:500}).accepted).toBe(false);
});

test('repeated phrases use the spoken context, not the furthest occurrence',()=>{
  const line='Bác sĩ nghĩ rằng một số bệnh nhân bị lây rệp ở bệnh viện và ít nhất hai người là nhân viên y tế trong bệnh viện.';
  const guide=new ScriptGuide(),script=prepareScript(segmentScript(line));
  const first=guide.evaluate('bị lây rệp ở bệnh viện',false,script,{now:1000,utterance:0});
  expect(first.accepted).toBe(true);expect(first.progress).toBeLessThan(.7);
  const last=guide.evaluate('nhân viên y tế trong bệnh viện',false,script,{now:2000,utterance:0});
  expect(last.accepted).toBe(true);expect(last.progress).toBeGreaterThan(.95);
});

test('shared-prefix progress stays within the current line without confirming its identity',()=>{
  const shared='AI đang giúp chúng ta viết nội dung.\nAI đang giúp chúng ta thiết kế.\nAI đang giúp chúng ta lập trình.';
  const guide=new ScriptGuide(),script=prepareScript(segmentScript(shared));
  const result=guide.evaluate('AI đang giúp chúng ta',false,script,{now:1000});
  expect(result).toMatchObject({index:0,accepted:false,prefixHint:true});expect(result.progress).toBeLessThanOrEqual(.35);
  expect(guide.position).toBe(0);
  expect(guide.evaluate('Cần sửa chiếc xe ngoài cửa',false,script,{now:1500}).prefixHint).toBeUndefined();
});
