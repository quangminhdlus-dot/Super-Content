import {createClient} from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

function publicKey(value: string) {
  if (value.startsWith('sb_publishable_')) return true;
  try {
    return JSON.parse(atob(value.split('.')[1].replaceAll('-', '+').replaceAll('_', '/'))).role === 'anon';
  } catch {
    return false;
  }
}

export const cloud = url && key && publicKey(key) ? createClient(url, key, {
  auth: {detectSessionInUrl: false, storageKey: 'super-prompter-auth'},
  global: {fetch: (input, init) => fetch(input, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
  })},
}) : null;

export type CloudScript = {
  id: string;
  title: string;
  script: string;
  revision: number;
  source_content_id: string | null;
  source_revision: number | null;
  pending_title: string | null;
  pending_script: string | null;
  updated_at: string;
};

export const scriptFields = 'id,title,script,revision,source_content_id,source_revision,pending_title,pending_script,updated_at';
