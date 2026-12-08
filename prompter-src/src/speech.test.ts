import {it,expect} from 'vitest';
import {microphoneError} from './speech';
it('thông báo thiết bị và quyền có mã lỗi kỹ thuật riêng',()=>{
  expect(microphoneError(Object.assign(new Error(),{name:'NotFoundError'}))).toContain('Không tìm thấy micro');
  expect(microphoneError(Object.assign(new Error(),{name:'NotAllowedError'}))).toContain('[NotAllowedError]');
});
