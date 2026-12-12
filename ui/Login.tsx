import {useState, type FormEvent} from "react";
import {signIn} from "./auth";
import {ThemeToggle} from "./ThemeToggle";
import type {Theme} from "./theme";

export function Login({theme, toggle}: {theme: Theme; toggle: () => void}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    const message = await signIn(String(form.get("email") || "").trim(), String(form.get("password") || ""));
    setBusy(false);
    if (message) setError(message);
  }
  return (
    <div className="center-page">
      <ThemeToggle theme={theme} toggle={toggle} className="corner" />
      <form className="login-card" onSubmit={submit} aria-labelledby="login-title">
        <div className="eyebrow">Xưởng nội dung Champion</div>
        <h1 id="login-title" className="login-title">
          Super Content
        </h1>
        <p className="muted">Đăng nhập để thấy đúng ý tưởng và dữ liệu nghiên cứu trong tài khoản của anh.</p>
        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Mật khẩu</span>
          <input name="password" type="password" autoComplete="current-password" minLength={6} required />
        </label>
        <button className="btn pri wide" type="submit" disabled={busy}>
          {busy ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
        <p className="form-error" role="alert">
          {error}
        </p>
      </form>
    </div>
  );
}
