import {useCallback, useEffect, useState} from "react";

export type Theme = "sang" | "toi";
export const THEME_KEY = "super-content:theme";

export const THEME_LABEL: Record<Theme, string> = {
  sang: "Phòng biên tập",
  toi: "Phòng điều khiển",
};

export function readTheme(): Theme {
  return document.documentElement.dataset.theme === "toi" ? "toi" : "sang";
}

/** Kiểu màu hiện tại và hàm chuyển; lựa chọn được nhớ trong trình duyệt. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === "sang" ? "toi" : "sang";
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Trình duyệt chặn lưu thì vẫn đổi màu cho phiên này.
      }
      return next;
    });
  }, []);
  return {theme, toggle};
}
