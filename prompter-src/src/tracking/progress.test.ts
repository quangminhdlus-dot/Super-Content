import {expect,test} from 'vitest';
import {indexWords,partialProgress,predictedProgress} from './progress';
import {segmentScript} from './matcher';

const words=indexWords(segmentScript('Câu mở đầu về chú chim xanh.\nChúng ta sẽ bắt đầu bằng thói quen uống nước.\nChúng ta sẽ bắt đầu bằng thói quen đi bộ.\nCảm ơn các bạn đã dành thời gian.'));
test('returns word progress before the end of the current line',()=>{
  expect(partialProgress('câu mở đầu về',words,0)).toMatchObject({index:0,progress:4/7});
});
test('separates repeated openings, and never selects a line behind the reader',()=>{
  expect(partialProgress('chúng ta sẽ bắt đầu bằng thói quen',words,0)).toBeUndefined();
  expect(partialProgress('chúng ta sẽ bắt đầu bằng thói quen đi bộ',words,1)?.index).toBe(2);
  expect(partialProgress('câu mở đầu về chú chim xanh',words,1)).toBeUndefined();
});
test('caps short extrapolation within the current line',()=>{
  expect(predictedProgress(.5,.9,500,0)).toBeGreaterThan(.5);
  expect(predictedProgress(.5,.9,600,0)).toBeLessThanOrEqual(.6);
});
test('finds a distinctive skipped line and favors the newest phrase across a boundary',()=>{
  const lines=indexWords(segmentScript('Hôm nay chúng tôi đọc câu mở đầu.\nCâu giữa sẽ được bỏ qua.\nNiềm vui thay đổi cách ta nhìn cuộc sống.'));
  expect(partialProgress('niềm vui thay đổi cách ta',lines,0)?.index).toBe(2);
  expect(partialProgress('đọc câu mở đầu niềm vui thay đổi cách ta',lines,0)?.index).toBe(2);
});
