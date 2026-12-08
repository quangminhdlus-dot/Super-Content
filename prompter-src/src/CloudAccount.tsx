import {useState, type FormEvent} from 'react';
import {cloud} from './cloud';
import type {User} from '@supabase/supabase-js';

export function CloudAccount({user, status, refresh}: {user: User | null; status: string; refresh: () => void}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  if (!cloud) return <p>Thư viện tài khoản chưa được cấu hình trên phiên bản này.</p>;
  const auth = cloud.auth;
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const data = new FormData(event.currentTarget);
    try {
      const {error} = await auth.signInWithPassword({email: String(data.get('email')).trim(), password: String(data.get('password'))});
      if (error) setMessage('Đăng nhập thất bại. Kiểm tra thông tin tài khoản Super Content và kết nối.');
    } catch {
      setMessage('Chưa kết nối được dịch vụ đăng nhập.');
    } finally {
      setBusy(false);
    }
  }
  return user ? <div className="cloud-actions">
    <span>{user.email}</span>
    <button className="secondary" onClick={refresh}>Đồng bộ lại</button>
    <button className="secondary" onClick={async () => {
      const {error} = await auth.signOut({scope: 'local'});
      setMessage(error ? 'Chưa đăng xuất được. Vui lòng thử lại.' : '');
    }}>Đăng xuất</button>
    <p role="status">{message || status}</p>
  </div> : <form className="cloud-account" onSubmit={login}>
    <p>Dùng tài khoản Super Content để mở thư viện đồng bộ.</p>
    <label>Email <input name="email" type="email" autoComplete="username" required /></label>
    <label>Mật khẩu <input name="password" type="password" autoComplete="current-password" required /></label>
    <button className="primary" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
    <p role="status">{message}</p>
  </form>;
}
