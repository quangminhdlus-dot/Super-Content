// Ảnh đính kèm ý tưởng: dán (Ctrl+V), kéo thả hoặc chọn tệp.
// Đã đăng nhập: lưu ở Supabase Storage, bucket riêng `idea-images` (supabase/010),
// mỗi người một thư mục `<user_id>/<video_id>/`. Chưa đăng nhập: lưu IndexedDB trên máy.
// Bảng content_videos không đổi, nên đồng bộ ý tưởng không bị ảnh hưởng.
import { cloud } from "./cloud.js";

export const BUCKET = "idea-images";
const MAX_SIDE = 1920;
const MAX_INPUT = 25 * 1024 * 1024;

export const imageFiles = (list) =>
  [...(list || [])]
    .map((x) => (x instanceof File || x instanceof Blob ? x : x.kind === "file" ? x.getAsFile() : null))
    .filter((f) => f && /^image\//.test(f.type));

// Thu ảnh về cạnh dài tối đa 1920 px, WebP (JPEG nếu trình duyệt không hỗ trợ).
export async function compressImage(file) {
  if (file.size > MAX_INPUT) throw new Error("Ảnh lớn hơn 25 MB.");
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const encode = (type) => new Promise((r) => canvas.toBlob(r, type, 0.86));
  let blob = await encode("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg");
  return blob && blob.size < file.size ? blob : file;
}

const extension = (type) =>
  ({ "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/svg+xml": "svg" })[type] || "img";
const newName = (blob) => `${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}.${extension(blob.type)}`;

// ---------- Lưu trên máy (chưa đăng nhập) ----------
let localDb;
function opened() {
  localDb ||= new Promise((resolve, reject) => {
    const r = indexedDB.open("super-content-images", 1);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore("images", { keyPath: "key" });
      s.createIndex("owner", "owner");
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return localDb;
}
async function localRun(mode, fn) {
  const db = await opened();
  return new Promise((resolve, reject) => {
    const t = db.transaction("images", mode);
    const result = fn(t.objectStore("images"));
    t.oncomplete = () => resolve(result.result ?? result.value);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("Không lưu được ảnh"));
  });
}

// ---------- Giao diện chung ----------
// Mỗi ảnh: { name, url, blob? }. url dùng để hiện; gọi release() khi rời màn hình.
export function imageStore(scope, user) {
  const signedIn = Boolean(cloud && user);
  const folder = (videoId) => `${user?.id}/${videoId}`;
  const objectUrls = new Set();
  const toUrl = (blob) => {
    const url = URL.createObjectURL(blob);
    objectUrls.add(url);
    return url;
  };
  return {
    signedIn,
    async list(videoId) {
      if (signedIn) {
        const { data, error } = await cloud.storage
          .from(BUCKET)
          .list(folder(videoId), { limit: 100, sortBy: { column: "name", order: "asc" } });
        if (error) throw error;
        const names = (Array.isArray(data) ? data : []).filter((x) => x.id && !x.name.startsWith(".")).map((x) => x.name);
        if (!names.length) return [];
        const { data: signed, error: signError } = await cloud.storage
          .from(BUCKET)
          .createSignedUrls(names.map((n) => `${folder(videoId)}/${n}`), 60 * 60 * 6);
        if (signError) throw signError;
        return names.map((name, i) => ({ name, url: signed?.[i]?.signedUrl || "" }));
      }
      const owner = `${scope}:${videoId}`;
      const rows = await localRun("readonly", (s) => {
        const box = { value: [] };
        s.index("owner").getAll(owner).onsuccess = (ev) => (box.value = ev.target.result);
        return box;
      });
      return rows
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((r) => ({ name: r.name, url: toUrl(r.blob), blob: r.blob }));
    },
    async add(videoId, file) {
      const blob = await compressImage(file);
      const name = newName(blob);
      if (signedIn) {
        const { error } = await cloud.storage
          .from(BUCKET)
          .upload(`${folder(videoId)}/${name}`, blob, { contentType: blob.type, upsert: false });
        if (error) throw error;
        return name;
      }
      const owner = `${scope}:${videoId}`;
      await localRun("readwrite", (s) => s.put({ key: `${owner}:${name}`, owner, name, blob }));
      return name;
    },
    async remove(videoId, name) {
      if (signedIn) {
        const { error } = await cloud.storage.from(BUCKET).remove([`${folder(videoId)}/${name}`]);
        if (error) throw error;
        return;
      }
      await localRun("readwrite", (s) => s.delete(`${scope}:${videoId}:${name}`));
    },
    async blob(videoId, item) {
      if (item.blob) return item.blob;
      const { data, error } = await cloud.storage.from(BUCKET).download(`${folder(videoId)}/${item.name}`);
      if (error) throw error;
      return data;
    },
    release() {
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
      objectUrls.clear();
    },
  };
}

// Chuyển ảnh sang PNG để ghi vào bộ nhớ tạm: Chrome chỉ nhận image/png khi chép ảnh.
export async function toPng(blob) {
  if (blob.type === "image/png") return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d").drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return new Promise((r) => canvas.toBlob(r, "image/png"));
}
