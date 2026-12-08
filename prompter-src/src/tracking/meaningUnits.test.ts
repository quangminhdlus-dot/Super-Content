import {expect,it} from 'vitest';
import {meaningUnits} from './meaningUnits';
it('preserves short semantic examples without changing their embedding input',()=>{const text='Chúng ta là những gì chúng ta ăn vào.';expect(meaningUnits(text)).toEqual([text]);});
it('indexes long clauses before recording with a fixed memory budget',()=>{const text=Array.from({length:600},(_,i)=>'từ'+i).join(' ');const units=meaningUnits(text);expect(units[0]).toBe(text);expect(units.length).toBeLessThanOrEqual(7);expect(units.at(-1)).toContain('từ599');});
