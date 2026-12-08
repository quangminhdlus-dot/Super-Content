import 'fake-indexeddb/auto';
import {it,expect} from 'vitest';
import {storage,type Script} from './storage';
it('lưu, đọc lại, đổi tên và xóa kịch bản; lưu cấu hình',async()=>{
  const s:Script={id:'test',title:'Bản thử',content:'Nội dung tiếng Việt có dấu.',updated:1};
  await storage.save(s);expect(await storage.list()).toContainEqual(s);
  await storage.save({...s,title:'Đã đổi tên'});expect((await storage.list())[0].title).toBe('Đã đổi tên');
  await storage.saveSettings({mirror:true});expect(await storage.settings()).toEqual({mirror:true});
  await storage.remove(s.id);expect(await storage.list()).toHaveLength(0);
});
