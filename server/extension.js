// Tiện ích Chrome "Super Content – Thu video YouTube" gửi về đây những video anh nhìn thấy
// khi tự lướt YouTube. Tiện ích không gọi YouTube; máy chủ chỉ cất mã video để lượt tuần
// lấy số liệu bằng API chính thức và chấm như mọi nguồn khác.
import { createHmac, timingSafeEqual } from "node:crypto";
import { ResearchError } from "./validation.js";

const SURFACES = new Set(["home", "next", "shorts", "search", "subs", "star"]);
const ID = /^[A-Za-z0-9_-]{11}$/;
export const MAX_VIDEOS = 500;
export const MAX_SUBSCRIPTIONS = 2000;

// The connection code is derived from a server secret, so nothing new is stored: changing
// EXTENSION_SECRET on Render invalidates every code at once.
const sign = (secret, userId) =>
  createHmac("sha256", secret)
    .update(`super-content-extension:v1:${userId}`)
    .digest("base64url");

export function extensionToken(secret, userId) {
  if (!secret) throw new ResearchError("EXTENSION_CONFIG", "Máy chủ chưa có khóa cho tiện ích.", 503);
  return `${Buffer.from(userId).toString("base64url")}.${sign(secret, userId)}`;
}

export function verifyExtensionToken(secret, header) {
  const token = String(header || "").match(/^Extension ([A-Za-z0-9_-]{8,80})\.([A-Za-z0-9_-]{43})$/);
  if (!secret || !token) return null;
  const userId = Buffer.from(token[1], "base64url").toString("utf8");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const expected = Buffer.from(sign(secret, userId)),
    given = Buffer.from(token[2]);
  return expected.length === given.length && timingSafeEqual(expected, given) ? userId : null;
}

const clean = (value, max) =>
  String(value ?? "")
    .replace(/[\u0000-\u001f\u007f\ud800-\udfff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function parseVideos(input) {
  const list = input?.videos;
  if (!Array.isArray(list) || list.length > MAX_VIDEOS)
    throw new ResearchError("EXTENSION_INPUT", `Gửi tối đa ${MAX_VIDEOS} video mỗi lần.`);
  // One extension per Chrome profile: anh names each profile ("Tài khoản nghiên cứu").
  const account = clean(input.account, 40),
    out = [];
  for (const v of list) {
    if (!v || typeof v !== "object" || !ID.test(v.id || "")) continue;
    out.push({
      id: v.id,
      title: clean(v.title, 300),
      channel: clean(v.channel, 200),
      surface: SURFACES.has(v.surface) ? v.surface : "",
      account,
      starred: v.starred === true,
    });
  }
  return out;
}

export function parseSubscriptions(input) {
  const list = input?.channels;
  if (!Array.isArray(list) || list.length > MAX_SUBSCRIPTIONS)
    throw new ResearchError("EXTENSION_INPUT", `Gửi tối đa ${MAX_SUBSCRIPTIONS} kênh mỗi lần.`);
  const seen = new Set(),
    out = [];
  for (const c of list) {
    let url;
    try {
      const u = new URL(String(c?.url || ""), "https://www.youtube.com");
      if (u.hostname !== "www.youtube.com") continue;
      const path = u.pathname.match(/^\/(@[^/]{1,100}|channel\/UC[A-Za-z0-9_-]{22}|c\/[^/]{1,100}|user\/[^/]{1,100})/);
      if (!path) continue;
      url = `https://www.youtube.com/${path[1]}`;
    } catch {
      continue;
    }
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, title: clean(c.title, 200) });
  }
  return out;
}

export function homeStore(admin, userId) {
  const failed = (code) => new ResearchError(code, "Chưa lưu được dữ liệu tiện ích. Kiểm tra tệp SQL 008.", 503);
  return {
    async recordVideos(videos) {
      const { data, error } = await admin.rpc("record_home_videos", { p_user_id: userId, p_items: videos });
      if (error) throw failed("EXTENSION_SAVE");
      return data;
    },
    async recordSubscriptions(channels) {
      const { data, error } = await admin.rpc("record_home_subscriptions", { p_user_id: userId, p_items: channels });
      if (error) throw failed("EXTENSION_SAVE");
      return data;
    },
    async status() {
      const { data, error } = await admin
        .from("content_home_inbox")
        .select("last_seen")
        .eq("user_id", userId)
        .order("last_seen", { ascending: false })
        .limit(1);
      if (error) throw failed("EXTENSION_STATUS");
      return { last_seen: data?.[0]?.last_seen || null };
    },
  };
}
