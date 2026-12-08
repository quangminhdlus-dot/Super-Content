import {it,expect} from 'vitest';
import {resolveApiOrigin} from './api';
it('API dùng đúng origin ở mọi cổng, không rơi về cổng 8765',()=>{expect(resolveApiOrigin('http://127.0.0.1:4184')).toBe('http://127.0.0.1:4184');expect(resolveApiOrigin('http://localhost:4173')).toBe('http://localhost:4173');expect(()=>resolveApiOrigin('file:///C:/web/index.html')).toThrow()});
