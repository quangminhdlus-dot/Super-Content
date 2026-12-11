import {useAuth} from "./auth";
import {useTheme} from "./theme";
import {Login} from "./Login";
import {Shell} from "./Shell";

export function App() {
  const auth = useAuth();
  const theme = useTheme();
  if (auth.status === "dang-tai")
    return (
      <div className="center-page" role="status">
        Đang mở Super Content…
      </div>
    );
  if (auth.status === "chua-cau-hinh")
    return (
      <div className="center-page">
        <div className="login-card">
          <h1 className="login-title">Super Content</h1>
          <p className="muted">
            Bản dựng này chưa có địa chỉ Supabase nên chưa đăng nhập được. Người dựng cần đặt biến
            VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.
          </p>
        </div>
      </div>
    );
  if (auth.status === "chua-dang-nhap") return <Login {...theme} />;
  return <Shell user={auth.user} {...theme} />;
}
