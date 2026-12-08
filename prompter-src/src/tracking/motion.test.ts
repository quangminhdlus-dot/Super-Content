import {expect,test} from 'vitest';
import {ScrollMotion} from './motion';

test('new speech goals preserve velocity continuity and settle without drifting',()=>{
  const motion=new ScrollMotion();
  let maxChange=0,prior=0;
  const frame=1000/60;
  for(let i=0;i<300;i++){
    const goal=i<18?175:i<41?360:440;
    const previous=motion.position;
    motion.advance(goal,frame,450,.85);
    expect(motion.position).toBeGreaterThanOrEqual(previous);
    expect(motion.position).toBeLessThanOrEqual(goal);
    maxChange=Math.max(maxChange,Math.abs(motion.velocity-prior));
    prior=motion.velocity;
  }
  expect(motion.position).toBeCloseTo(440,1);
  expect(motion.velocity).toBe(0);
  expect(maxChange).toBeLessThan(34);
});

test('a small backward correction decelerates the previous forward movement',()=>{
  const motion=new ScrollMotion();
  for(let n=0;n<18;n++)motion.advance(160,16.67,450,.8);
  const origin=motion.position, speed=motion.velocity;
  motion.advance(origin-28,16.67,450,.8);
  expect(Math.abs(motion.velocity-speed)).toBeLessThan(35);
  for(let n=0;n<120;n++)motion.advance(origin-28,16.67,450,.8);
  expect(motion.position).toBeCloseTo(origin-28,1);
  expect(motion.velocity).toBe(0);
});
