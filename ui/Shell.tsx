import {useEffect, useState} from "react";
import type {User} from "@supabase/supabase-js";
import {signOut} from "./auth";
import {SCREENS, screenFromHash, type Screen, type ScreenId} from "./screens";
import {ThemeToggle} from "./ThemeToggle";
import type {Theme} from "./theme";

const GROUPS = ["Mỗi tuần", "Sản xuất", "Thiết lập"] as const;

function useScreen(): [ScreenId, (id: ScreenId) => void] {
  const [screen, setScreen] = useState<ScreenId>(() => screenFromHash(location.hash));
  useEffect(() => {
    const onHash = () => setScreen(screenFromHash(location.hash));
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return [screen, (id) => (location.hash = `/${id}`)];
}

export function Shell({user, theme, toggle}: {user: User; theme: Theme; toggle: () => void}) {
  const [current, go] = useScreen();
  const [menuOpen, setMenuOpen] = useState(false);
  const screen = SCREENS.find((s) => s.id === current)!;
  useEffect(() => {
    document.title = `${screen.title} · Super Content`;
  }, [screen]);
  return (
    <div className="app">
      <aside className={menuOpen ? "open" : ""}>
        <div className="side-head">
          <div className="brand">
            Super Content
            <small>Xưởng nội dung Champion</small>
          </div>
          <button
            type="button"
            className="menu-button"
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "Đóng" : "Mục lục"}
          </button>
        </div>
        <nav id="main-nav" aria-label="Các màn hình">
          {GROUPS.map((group) => (
            <div key={group} className="nav-group">
              <div className="navsec">{group}</div>
              {SCREENS.filter((s) => s.group === group).map((s) => (
                <a
                  key={s.id}
                  href={`#/${s.id}`}
                  className={`nav ${s.id === current ? "on" : ""}`}
                  aria-current={s.id === current ? "page" : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    go(s.id);
                    setMenuOpen(false);
                  }}
                >
                  {s.label}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <ThemeToggle theme={theme} toggle={toggle} className="on-dark" />
          <div className="account">
            <b>Đã đăng nhập</b>
            <span className="email">{user.email}</span>
            <button type="button" className="link-button" onClick={() => void signOut()}>
              Đăng xuất
            </button>
          </div>
        </div>
      </aside>
      <main>
        <div className="preview-note" role="note">
          Đây là bản đang dựng của giao diện mới. Giao diện cũ vẫn chạy đầy đủ tại <a href="../">trang chính</a>.
        </div>
        <ScreenView screen={screen} />
      </main>
    </div>
  );
}

function ScreenView({screen}: {screen: Screen}) {
  return (
    <>
      <header className="top">
        <div>
          <div className="eyebrow">{screen.eyebrow}</div>
          <h1>{screen.title}</h1>
          <p className="sub">{screen.intro}</p>
        </div>
      </header>
      <section className="body">
        <div className="card placeholder">
          <h4>Đang xây</h4>
          <p>{screen.plan}</p>
          {screen.legacy && (
            <a className="btn" href={screen.legacy.href}>
              {screen.legacy.label}
            </a>
          )}
        </div>
      </section>
    </>
  );
}
