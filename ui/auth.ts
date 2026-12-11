import {useEffect, useState} from "react";
import type {User} from "@supabase/supabase-js";
import {cloud} from "../src/cloud.js";

export type AuthState =
  | {status: "dang-tai"}
  | {status: "chua-cau-hinh"}
  | {status: "chua-dang-nhap"}
  | {status: "da-dang-nhap"; user: User};

/** Theo dõi phiên đăng nhập Supabase. Không còn chế độ trải nghiệm không đăng nhập. */
export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(
    cloud ? {status: "dang-tai"} : {status: "chua-cau-hinh"},
  );
  useEffect(() => {
    if (!cloud) return;
    let alive = true;
    const apply = (user: User | null | undefined) => {
      if (alive) setState(user ? {status: "da-dang-nhap", user} : {status: "chua-dang-nhap"});
    };
    const {data} = cloud.auth.onAuthStateChange((_event, session) => apply(session?.user));
    cloud.auth
      .getSession()
      .then(({data: current}) => apply(current.session?.user))
      .catch(() => apply(null));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}

export function loginErrorMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return "Email hoặc mật khẩu chưa đúng.";
  if (/email not confirmed/i.test(message)) return "Email này chưa được xác nhận.";
  if (/fetch|network|timeout|abort/i.test(message))
    return "Không kết nối được máy chủ. Anh kiểm tra mạng rồi thử lại.";
  return "Đăng nhập chưa thành công. Anh thử lại sau ít phút.";
}

export async function signIn(email: string, password: string): Promise<string | null> {
  if (!cloud) return "Ứng dụng chưa được cấu hình kết nối Supabase.";
  try {
    const {error} = await cloud.auth.signInWithPassword({email, password});
    return error ? loginErrorMessage(error.message) : null;
  } catch (error) {
    return loginErrorMessage(error instanceof Error ? error.message : String(error));
  }
}

export async function signOut() {
  await cloud?.auth.signOut({scope: "local"});
}
