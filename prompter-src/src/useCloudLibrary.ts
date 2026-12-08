import {useCallback, useEffect, useRef, useState} from 'react';
import type {User} from '@supabase/supabase-js';
import {cloud, scriptFields, type CloudScript} from './cloud';
import {storage} from './storage';

type Draft = {title: string; script: string; revision: number};
type Shelf = {rows: CloudScript[]; drafts: Record<string, Draft>};
const empty: Shelf = {rows: [], drafts: {}};
const cacheKey = (id: string) => 'cloud-library:' + id;

export function useCloudLibrary() {
  const [user, setUser] = useState<User | null>(null);
  const [shelf, setShelf] = useState<Shelf>(empty);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const scope = useRef<string | null>(null);
  const current = useRef(empty);
  const generation = useRef(0);
  const writing = useRef(false);

  const store = useCallback((id: string, next: Shelf) => {
    if (scope.current !== id) return;
    current.current = next;
    setShelf(next);
    void storage.setDeviceValue(cacheKey(id), next).catch(() => setStatus('Không lưu được bản ngoại tuyến trên thiết bị.'));
  }, []);

  const refresh = useCallback(async (id: string) => {
    if (!cloud || scope.current !== id || writing.current) return;
    const request = ++generation.current;
    try {
      const rows: CloudScript[] = [];
      for (let offset = 0; ; offset += 100) {
        const {data, error} = await cloud.from('prompter_scripts').select(scriptFields)
          .eq('user_id', id).order('id').range(offset, offset + 99);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 100) break;
      }
      if (generation.current !== request || scope.current !== id) return;
      // Keep a locally edited copy visible if a second device removed the server row.
      const ids = new Set(rows.map(row => row.id));
      rows.push(...current.current.rows.filter(row => !ids.has(row.id) && current.current.drafts[row.id]));
      store(id, {rows, drafts: current.current.drafts});
      setStatus('Thư viện đã đồng bộ.');
    } catch {
      if (generation.current === request && scope.current === id) {
        setStatus('Chưa đồng bộ được thư viện. Bản trên thiết bị vẫn dùng được.');
      }
    }
  }, [store]);

  useEffect(() => {
    if (!cloud) return;
    const {data: {subscription}} = cloud.auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id ?? null;
      if (scope.current === id) return;
      scope.current = id;
      generation.current++;
      current.current = empty;
      setShelf(empty);
      setUser(session?.user ?? null);
      setStatus(id ? 'Đang tải thư viện…' : '');
      if (!id) return;
      void storage.deviceValue<Shelf>(cacheKey(id)).then(cached => {
        if (cached && scope.current === id && current.current === empty) {
          current.current = cached;
          setShelf(cached);
        }
      }).catch(() => {}).finally(() => void refresh(id));
    });
    const reload = () => { if (scope.current) void refresh(scope.current); };
    window.addEventListener('online', reload);
    window.addEventListener('focus', reload);
    return () => {
      subscription.unsubscribe();
      window.removeEventListener('online', reload);
      window.removeEventListener('focus', reload);
    };
  }, [refresh]);

  function edit(row: CloudScript, patch: Partial<Pick<Draft, 'title' | 'script'>>) {
    const id = scope.current;
    if (!id || writing.current) return;
    const existing = current.current.drafts[row.id] || {title: row.title, script: row.script, revision: row.revision};
    store(id, {...current.current, drafts: {...current.current.drafts, [row.id]: {...existing, ...patch}}});
  }

  function discard(row: CloudScript) {
    const id = scope.current;
    if (!id || writing.current) return;
    const drafts = {...current.current.drafts};
    delete drafts[row.id];
    store(id, {...current.current, drafts});
    void refresh(id);
  }

  async function write(action: 'create' | 'save' | 'apply' | 'keep' | 'delete', row?: CloudScript, draft?: Pick<Draft, 'title' | 'script'>) {
    const id = scope.current;
    if (!id || !cloud || writing.current) return;
    writing.current = true;
    generation.current++;
    setBusy(true);
    try {
      const editing = row && current.current.drafts[row.id];
      const result = action === 'create'
        ? await cloud.from('prompter_scripts').insert({user_id: id, ...draft}).select(scriptFields).single()
        : await writeExisting(cloud, action, id, row!, editing);
      if (scope.current !== id) return;
      if (result.error) throw result.error;
      if (!result.data) {
        setStatus('Bản trên máy chủ đã đổi hoặc đã bị xóa. Bản sửa của bạn vẫn còn trên thiết bị.');
        return;
      }
      const updated = result.data as CloudScript;
      const rows = current.current.rows.filter(item => item.id !== updated.id);
      if (action !== 'delete') rows.push(updated);
      const drafts = {...current.current.drafts};
      delete drafts[updated.id];
      store(id, {rows, drafts});
      setStatus(action === 'delete' ? 'Đã xóa khỏi thư viện nhắc chữ.' : 'Đã lưu vào thư viện tài khoản.');
      return updated.id;
    } catch {
      if (scope.current === id) setStatus('Chưa lưu được lên máy chủ. Kiểm tra mạng rồi thử lại.');
    } finally {
      writing.current = false;
      setBusy(false);
      if (scope.current && scope.current !== id) void refresh(scope.current);
    }
  }

  return {user, ...shelf, status, busy, edit, discard, write, refresh};
}

async function writeExisting(client: NonNullable<typeof cloud>, action: string, owner: string, row: CloudScript, draft?: Draft) {
  const table = client.from('prompter_scripts');
  if (action === 'delete') {
    const result = await table.delete().eq('id', row.id).eq('user_id', owner).eq('revision', row.revision).select('id');
    return {data:result.data?.[0],error:result.error};
  }
  const values = action === 'save' && draft ? {title: draft.title, script: draft.script} :
    action === 'apply' ? {title: row.pending_title, script: row.pending_script, pending_title: null, pending_script: null} :
    {pending_title: null, pending_script: null};
  const result = await table.update(values).eq('id', row.id).eq('user_id', owner)
    .eq('revision', action === 'save' && draft ? draft.revision : row.revision).select(scriptFields);
  return {data:result.data?.[0],error:result.error};
}
