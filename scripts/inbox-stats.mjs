// Lấy số liệu YouTube cho video trong Kho ý tưởng (chỉ đọc, dùng một lần cho phân tích thủ công).
// Đầu vào: biến IDS (mã video, cách nhau dấu phẩy), YOUTUBE_API_KEY. Đầu ra: inbox-stats.json.
import { writeFileSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const KEY = process.env.YOUTUBE_API_KEY;
const ids = (process.env.IDS || '').split(',').map(s => s.trim()).filter(Boolean);
if (!KEY || !ids.length) { console.error('Thiếu YOUTUBE_API_KEY hoặc IDS'); process.exit(1); }
let units = 0;
async function yt(path, params) {
  const u = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries({ ...params, key: KEY })) u.searchParams.set(k, v);
  units += 1;
  const r = await fetch(u);
  if (!r.ok) { const t = await r.text(); console.log(`Lỗi ${path} ${r.status}: ${t.slice(0, 200)}`); return { items: [] }; }
  return r.json();
}
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const secs = d => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || '') || []; return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0); };
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
async function videos(list) {
  const out = [];
  for (const c of chunk(list, 50)) {
    const j = await yt('videos', { part: 'snippet,contentDetails,statistics', id: c.join(','), maxResults: 50 });
    for (const v of j.items || []) out.push({
      id: v.id, title: v.snippet.title, channelId: v.snippet.channelId, channel: v.snippet.channelTitle,
      published: v.snippet.publishedAt, lang: v.snippet.defaultAudioLanguage || v.snippet.defaultLanguage || null,
      seconds: secs(v.contentDetails.duration), views: +(v.statistics.viewCount || 0),
      likes: +(v.statistics.likeCount || 0), comments: +(v.statistics.commentCount || 0),
    });
  }
  return out;
}
const vids = await videos(ids);
const chIds = [...new Set(vids.map(v => v.channelId))];
const chans = {};
for (const c of chunk(chIds, 50)) {
  const j = await yt('channels', { part: 'statistics,contentDetails', id: c.join(','), maxResults: 50 });
  for (const ch of j.items || []) chans[ch.id] = { subs: +(ch.statistics.subscriberCount || 0), hidden: ch.statistics.hiddenSubscriberCount, uploads: ch.contentDetails.relatedPlaylists.uploads };
}
// Mức thường: trung vị lượt xem 50 video gần nhất cùng loại (dài / Shorts ≤180 giây), bỏ chính video đang xét.
for (const id of chIds) {
  const ch = chans[id]; if (!ch?.uploads) continue;
  const pl = await yt('playlistItems', { part: 'contentDetails', playlistId: ch.uploads, maxResults: 50 });
  const recent = await videos((pl.items || []).map(i => i.contentDetails.videoId));
  ch.recent = recent.map(r => ({ id: r.id, s: r.seconds, v: r.views, p: r.published }));
}
for (const v of vids) {
  const ch = chans[v.channelId] || {};
  v.short = v.seconds <= 180;
  const same = (ch.recent || []).filter(r => r.id !== v.id && (r.s <= 180) === v.short && Date.parse(r.p) < Date.now() - 3 * 864e5);
  v.channel_median = median(same.map(r => r.v)); v.median_n = same.length;
  v.subs = ch.subs ?? null;
  v.ratio_median = v.channel_median ? +(v.views / v.channel_median).toFixed(2) : null;
  v.ratio_subs = v.subs ? +(v.views / v.subs).toFixed(2) : null;
  v.age_days = +((Date.now() - Date.parse(v.published)) / 864e5).toFixed(1);
}
// Bình luận nổi bật cho video vượt trội (tối đa 80 video, 20 bình luận mỗi video).
const hot = vids.filter(v => (v.ratio_median ?? 0) >= 2 || ((v.ratio_median == null) && (v.ratio_subs ?? 0) >= 3))
  .sort((a, b) => (b.ratio_median ?? b.ratio_subs) - (a.ratio_median ?? a.ratio_subs)).slice(0, 80);
for (const v of hot) {
  const j = await yt('commentThreads', { part: 'snippet', videoId: v.id, order: 'relevance', maxResults: 20, textFormat: 'plainText' });
  v.top_comments = (j.items || []).map(t => ({ t: t.snippet.topLevelComment.snippet.textDisplay.slice(0, 300), l: t.snippet.topLevelComment.snippet.likeCount, r: t.snippet.totalReplyCount }));
}
writeFileSync('inbox-stats.json', JSON.stringify({ at: new Date().toISOString(), units, asked: ids.length, found: vids.length, videos: vids }, null, 1));
console.log("DATA_B64_START");for (const p of (require_gz()).match(/.{1,8000}/g)) console.log("D:" + p);console.log("DATA_B64_END");
console.log(`Xong: ${vids.length}/${ids.length} video, ${chIds.length} kênh, ${hot.length} video lấy bình luận, ${units} đơn vị.`);
function require_gz() { return gzipSync(readFileSync('inbox-stats.json')).toString('base64'); }
