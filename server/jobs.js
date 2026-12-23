import { startMissionJob, planStep } from "./search-jobs.js";
import { evaluateSearch, shortlist } from "./search-ai.js";
import { ResearchError, validateSettings, parseChannel } from "./validation.js";
import { YouTube } from "./youtube.js";
import { scoreVideo, scoringContext, marketScore } from "./scoring.js";
import {
  defaultCriteria,
  normalizeCriteria,
  personalScore,
  pickWeekly,
  normalizeText,
  ADJACENT_MIN_RATIO,
} from "../shared/personalization.js";
import { evaluatePersonalAI, triageCircles } from "./personal-ai.js";
import { aiFrom, usageCost } from "./llm.js";
import {
  discoveryQueries,
  weekNumber,
  looksEnglish,
} from "../shared/personalization.js";
import { videoFormat } from "./scoring.js";
import { groupTopics } from "./weekly-topics.js";
import { exclusionTerms, excludedBy } from "../shared/personalization.js";
const WEEKLY_DAYS = 30,
  WEEKLY_PICKS = 12,
  // Shorts are ranked on their own so they never crowd out long videos.
  SHORTS_PICKS = 3,
  // Discovery looks at the last two weeks, most viewed first, long videos only.
  DISCOVERY_DAYS = 14,
  // Unknown channels found by discovery get their recent uploads read for a fair baseline.
  BASELINE_CHANNELS = 30,
  // Statistics older than this are not used for scoring (peers must be fresh too).
  FRESH_MS = 26 * 3600000,
  BASELINE_PER_STEP = 15,
  // The fast AI sorts the titles that can reach the page (best rule score first), not the
  // whole pool: a real week has about 1,800 candidates and only 15 are shown.
  TRIAGE_MAX = 600,
  // One database call accepts at most 2,000 rows (supabase/002, 003). The evaluation keeps
  // the rows that matter (picks, suggested channels, best scores) well under that.
  EVALUATE_COMMIT_MAX = 1500,
  // AI time of the AI step, counted from the moment the AI work starts (the step itself
  // may take 85 seconds). Real run 13/12/2026: counted from the start of a step that first
  // read 18,168 rows, it was used up before the first call and no AI ran at all.
  AI_STEP_MS = 60000,
  // Extra rounds of detailed AI reading when the first 15 do not fill the week.
  AI_EXTRA_ROUNDS = 4,
  // Analysis fields written by the AI step; cleared before the AI step writes them again.
  AI_FIELDS = [
    "evaluation_warnings",
    "suggest_channel",
    "topic",
    "weekly_run",
    "weekly_at",
    "weekly_report",
  ],
  // Videos anh saw on YouTube (Chrome extension, supabase/008): the last week of sightings,
  // read in steps of 300 (6 YouTube units each), at most 1,000 per run.
  HOME_DAYS = 7,
  HOME_MAX = 1000,
  HOME_PER_STEP = 300,
  // Recommendations are often a few months old; the rule is "the last 12 months".
  HOME_MAX_AGE_DAYS = 365,
  // Unknown channels from anh's own pages get their own baseline room, apart from search.
  HOME_BASELINE_CHANNELS = 30,
  // Starred videos are always read by the AI and shown, up to this many a run.
  STARRED_MAX = 5;
export const HOME_SOURCE = "Trang chủ YouTube",
  STARRED_SOURCE = "Anh chọn";
export async function startResearchJob(repo, personal, input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ResearchError("JOB_INPUT", "Dữ liệu job không hợp lệ.");
  if (input.mission) return startMissionJob(repo, personal, input);
  const { kind = "research", query = "" } = input,
    only =
      Array.isArray(input.channel_ids) && input.channel_ids.length
        ? new Set(input.channel_ids.slice(0, 500).map(String))
        : null;
  if (
    !["research", "refresh", "weekly"].includes(kind) ||
    typeof query !== "string" ||
    query.length > 200
  )
    throw new ResearchError(
      "JOB_INPUT",
      "Loại nghiên cứu hoặc từ tìm kiếm không hợp lệ.",
    );
  const raw = (await repo.settings()) || {
      channels: [],
      keywords: [],
      mode: "channels",
      published_after: new Date(Date.now() - 30 * 86400000)
        .toISOString()
        .slice(0, 10),
      published_before: new Date().toISOString().slice(0, 10),
      result_limit: 10,
    },
    channels = await personal.channels(),
    active = channels.filter(
      (c) => c.enabled && !c.duplicate_of && (!only || only.has(String(c.id))),
    );
  const weekly = kind === "weekly",
    today = new Date();
  const settings = validateSettings(
    {
      ...raw,
      channels: active.map((c) => ({ url: c.url })),
      mode: kind === "refresh" ? "channels" : weekly ? "channels" : raw?.mode,
      ...(weekly
        ? {
            published_after: new Date(today - WEEKLY_DAYS * 86400000)
              .toISOString()
              .slice(0, 10),
            published_before: today.toISOString().slice(0, 10),
            result_limit: WEEKLY_PICKS,
          }
        : {}),
    },
    today,
  );
  // validateSettings receives a Date below; JSON query cannot select another account or destination.
  if (weekly) {
    let content = {};
    try {
      content = (await personal.profile?.())?.content || {};
    } catch {
      content = {};
    }
    settings.discovery = discoveryQueries(
      content,
      raw?.keywords || [],
      weekNumber(today),
    );
    settings.discovery_after = new Date(today - DISCOVERY_DAYS * 86400000)
      .toISOString()
      .slice(0, 10);
    settings.home_after = new Date(today - HOME_DAYS * 86400000).toISOString();
  }
  const tasks = [];
  if (kind === "refresh" || weekly)
    for (const c of active)
      tasks.push({
        type: "channel",
        row_id: c.id,
        pages: 0,
        page_token: null,
        watermark: c.last_video_at,
      });
  if (weekly) tasks.push({ type: "home", offset: 0 });
  if (kind === "research" && settings.mode !== "channels")
    for (const keyword of settings.keywords)
      tasks.push({ type: "keyword", keyword });
  // Unknown channels are judged by views against their subscribers (read with the search,
  // 1 unit per 50 channels). Reading 30 recent uploads of each unknown channel ("baselines")
  // was dropped on 13/12/2026: it caused most of the weekly failures and most of the rows.
  if (weekly && settings.discovery?.length)
    for (const query of settings.discovery)
      tasks.push({ type: "discover", query });
  tasks.push({ type: "evaluate" });
  return personal.start({ ...settings, kind, query }, tasks);
}
export async function stepResearchJob(
  repo,
  personal,
  id,
  config,
  {
    fetcher = fetch,
    // Render answers a request within about 100 seconds; GitHub Actions passes more.
    stepMs = 85000,
    signal = AbortSignal.timeout(stepMs),
    now = Date.now(),
    aiBudgetMs = AI_STEP_MS,
  } = {},
) {
  const job = await personal.claim(id);
  if (["completed", "cancelled"].includes(job.status)) return job;
  const task = job.tasks[job.cursor],
    youtube = new YouTube(config.youtubeKey, {
      fetcher,
      signal,
      budget: 2500 - job.api_units,
    });
  try {
    if (task.type === "plan")
      return await planStep(job, personal, youtube, {
        key: config.openaiKey,
        model: config.openaiModel,
        fetcher,
        signal,
      });
    if (task.type !== "evaluate" && job.api_units >= 2500)
      throw new ResearchError(
        "JOB_QUOTA",
        "Tiến trình đã đạt 2.500 đơn vị API. Hủy và giảm số nguồn trước khi tạo lượt mới.",
        429,
      );
    if (task.type === "channel") {
      if (!config.youtubeKey)
        throw new ResearchError(
          "YOUTUBE_NOT_CONFIGURED",
          "Chưa cấu hình khóa YouTube phía máy chủ.",
          503,
        );
      const row = await personal.channel(task.row_id);
      if (!row || !row.enabled || row.duplicate_of)
        return await personal.commit(job, {});
      let resolved;
      try {
        resolved =
          row.youtube_channel_id && row.uploads
            ? {
                id: row.youtube_channel_id,
                title: row.title,
                uploads: row.uploads,
              }
            : await youtube.resolve(parseChannel(row.url));
      } catch (error) {
        // A wrong handle must not stall the whole batch: record the check and move on.
        if (error?.code !== "CHANNEL_NOT_FOUND") throw error;
        return await personal.commit(job, {
          units: youtube.units,
          channel: { row_id: row.id, id: null, title: "", uploads: null },
        });
      }
      const channels = await personal.channels();
      if (
        channels.some(
          (c) =>
            c.id !== row.id &&
            !c.duplicate_of &&
            c.youtube_channel_id === resolved.id,
        )
      )
        return await personal.commit(job, {
          channel: { ...resolved, row_id: row.id },
          units: youtube.units,
        });
      const page = await youtube.get("playlistItems", {
        part: "contentDetails",
        playlistId: resolved.uploads,
        maxResults: 50,
        ...(task.page_token ? { pageToken: task.page_token } : {}),
      });
      const pageIds = (page.items || [])
        .map((i) => i.contentDetails?.videoId)
        .filter(Boolean);
      // Watermarks bound discovery, but must not freeze statistics of older
      // uploads. Refresh the retained sample on the first page of each run.
      const cachedIds =
        task.pages === 0
          ? (await personal.channelVideoIds?.(resolved.id)) || []
          : [];
      const ids = [...new Set([...pageIds, ...cachedIds])].slice(0, 150);
      const items = await youtube.details(ids);
      const latest =
        [task.latest, row.last_video_at, ...items.map((v) => v.published_at)]
          .filter(Boolean)
          .sort((a, b) => Date.parse(a) - Date.parse(b))
          .at(-1) || null;
      const reached =
        !!task.watermark &&
        items
          .filter((v) => pageIds.includes(v.youtube_id))
          .some(
            (v) => Date.parse(v.published_at) <= Date.parse(task.watermark),
          );
      const next = {
        ...task,
        pages: task.pages + 1,
        page_token: page.nextPageToken || null,
        latest,
      };
      const done = !page.nextPageToken || reached || next.pages >= 3;
      return await personal.commit(job, {
        items: items.map((v) => ({
          ...v,
          sources: [`Kênh: ${resolved.title}`],
          analysis: {},
          proposed: false,
        })),
        task: next,
        done,
        units: youtube.units,
        channel: {
          ...resolved,
          row_id: row.id,
          latest: done ? latest : row.last_video_at,
        },
      });
    }
    if (task.type === "discover") {
      // Most viewed in the last two weeks, 4-20 minutes and over 20 minutes, English bias.
      const window = {
          published_after: job.settings.discovery_after,
          published_before: job.settings.published_before,
        },
        ids = [];
      try {
        for (const duration of ["medium", "long"])
          ids.push(
            ...(await youtube.search(task.query, window, {
              order: "viewCount",
              duration,
              language: "en",
              max: 25,
            })),
          );
      } catch (error) {
        // YouTube allows about 100 searches a day. When they run out (or YouTube refuses),
        // the week continues with what was found: followed channels and earlier searches.
        if (
          !(error instanceof ResearchError) ||
          (!String(error.code).startsWith("YOUTUBE") &&
            error.code !== "SEARCH_BUDGET")
        )
          throw error;
        console.warn(
          JSON.stringify({ event: "discover_skipped", code: error.code }),
        );
        if (!ids.length)
          return await personal.commit(job, { units: youtube.units });
      }
      const videos = await youtube.details([...new Set(ids)]),
        subscribers = new Map();
      try {
        for (const c of await youtube.channelsInfo([
          ...new Set(videos.map((v) => v.channel_id)),
        ]))
          subscribers.set(c.id, c.subscribers);
      } catch (error) {
        if (!(error instanceof ResearchError)) throw error;
      }
      return await personal.commit(job, {
        items: videos.map((v) => ({
          ...v,
          channel_subscribers: subscribers.get(v.channel_id) ?? null,
          sources: [`Khám phá: ${task.query}`],
          analysis: {},
          proposed: false,
        })),
        units: youtube.units,
      });
    }
    if (task.type === "home") {
      // Ids come from anh's own YouTube pages; numbers come from the official API only.
      const rows = await personal.homeInbox(
          job.settings.home_after || now - HOME_DAYS * 86400000,
          HOME_MAX,
        ),
        part = rows.slice(task.offset, task.offset + HOME_PER_STEP);
      if (!part.length)
        return await personal.commit(job, { units: youtube.units });
      const meta = new Map(part.map((r) => [r.youtube_id, r])),
        videos = await youtube.details(part.map((r) => r.youtube_id)),
        next = task.offset + HOME_PER_STEP,
        // Unknown channels from anh's pages are judged like search channels: views against
        // subscribers (1 unit per 50 channels), no reading of their uploads.
        subscribers = new Map();
      try {
        for (const c of await youtube.channelsInfo([
          ...new Set(videos.map((v) => v.channel_id)),
        ]))
          subscribers.set(c.id, c.subscribers);
      } catch (error) {
        if (!(error instanceof ResearchError)) throw error;
      }
      return await personal.commit(job, {
        items: videos.map((v) => {
          const r = meta.get(v.youtube_id);
          return {
            ...v,
            channel_subscribers: subscribers.get(v.channel_id) ?? null,
            home: {
              seen_count: r.seen_count,
              seen_days: r.seen_days,
              starred: r.starred,
              surfaces: r.surfaces,
              accounts: r.accounts || [],
            },
            sources: r.starred ? [HOME_SOURCE, STARRED_SOURCE] : [HOME_SOURCE],
            analysis: {},
            proposed: false,
          };
        }),
        task: { ...task, offset: next },
        done: next >= rows.length,
        units: youtube.units,
      });
    }
    if (task.type === "baselines") {
      const [cache, channels] = await Promise.all([
          personal.cache(now - FRESH_MS, job.run_id),
          personal.channels(),
        ]),
        followed = new Set(
          channels
            .filter((c) => !c.duplicate_of)
            .map((c) => c.youtube_channel_id),
        ),
        queries = new Set(
          (job.settings.discovery || []).map((q) => `Khám phá: ${q}`),
        ),
        fresh = new Map(),
        found = new Map(),
        homeFound = new Map();
      for (const r of cache) {
        const v = r.data;
        if (now - Date.parse(r.collected_at) <= 86400000)
          fresh.set(v.channel_id, (fresh.get(v.channel_id) || 0) + 1);
        // Channels anh met on his own pages: starred first, then the most re-recommended.
        if (
          !followed.has(v.channel_id) &&
          (r.sources || []).includes(HOME_SOURCE) &&
          looksEnglish(v)
        )
          homeFound.set(
            v.channel_id,
            Math.max(
              homeFound.get(v.channel_id) || 0,
              (v.home?.starred ? 1e13 : 0) +
                (v.home?.seen_days || 0) * 1e10 +
                (v.views || 0),
            ),
          );
        if (
          !followed.has(v.channel_id) &&
          (r.sources || []).some((s) => queries.has(s)) &&
          videoFormat(v.duration_seconds) === "long" &&
          looksEnglish(v)
        )
          found.set(
            v.channel_id,
            Math.max(found.get(v.channel_id) || 0, v.views),
          );
      }
      // The cap counts channels already read in this run, so a channel that becomes
      // "measured" after its uploads arrive never lets a new one take its place.
      const done = new Set(task.done || []),
        doneHome = new Set(task.done_home || []),
        pending = (map, skip = new Set()) =>
          [...map.entries()]
            .filter(
              ([id]) =>
                !done.has(id) &&
                !doneHome.has(id) &&
                !skip.has(id) &&
                (fresh.get(id) || 0) < 10,
            )
            .sort((a, b) => b[1] - a[1])
            .map(([id]) => id),
        homeOrder = pending(homeFound).slice(
          0,
          Math.max(0, HOME_BASELINE_CHANNELS - doneHome.size),
        ),
        // A channel found both ways is read once; beyond the home room it can still be
        // measured as a search channel.
        searchOrder = pending(found, new Set(homeOrder)).slice(
          0,
          Math.max(0, BASELINE_CHANNELS - done.size),
        ),
        order = [...homeOrder, ...searchOrder],
        batch = order.slice(0, BASELINE_PER_STEP),
        homeBatch = new Set(homeOrder);
      if (!batch.length)
        return await personal.commit(job, { units: youtube.units });
      const info = await youtube.channelsInfo(batch),
        items = [];
      for (const c of info) {
        const ids = await youtube.uploads(c, 1, 30);
        for (const v of await youtube.details(ids))
          items.push({
            ...v,
            channel_subscribers: c.subscribers,
            sources: [`Đối chiếu: ${c.title}`],
            analysis: {},
            proposed: false,
          });
      }
      for (const id of batch) (homeBatch.has(id) ? doneHome : done).add(id);
      const remaining = order.length > batch.length;
      return await personal.commit(job, {
        items,
        task: { ...task, done: [...done], done_home: [...doneHome] },
        done: !remaining,
        units: youtube.units,
      });
    }
    if (task.type === "keyword") {
      if (!config.youtubeKey)
        throw new ResearchError(
          "YOUTUBE_NOT_CONFIGURED",
          "Chưa cấu hình khóa YouTube phía máy chủ.",
          503,
        );
      const ids = await youtube.search(task.keyword, job.settings),
        videos = await youtube.details(ids);
      return await personal.commit(job, {
        items: videos.map((v) => ({
          ...v,
          sources: [`Từ khóa: ${task.keyword}`],
          analysis: {},
          proposed: false,
        })),
        units: youtube.units,
      });
    }
    if (task.type !== "evaluate")
      throw new ResearchError("JOB_TASK", "Loại lô không hợp lệ.");
    // The evaluation runs in two steps: (1) read and score the whole pool by rules,
    // (2) the AI step, which reads only the shortlist and has its own time.
    if (task.phase === "ai")
      return await aiStep(job, task, personal, youtube, config, {
        fetcher,
        signal,
        aiBudgetMs,
      });
    const [cache, history, memories, profile, channels, skippedIds] =
      await Promise.all([
        personal.cache(
          job.settings.kind === "weekly" ? now - FRESH_MS : null,
          job.run_id,
        ),
        repo.history(),
        personal.memories(),
        personal.profile(job.criteria_version),
        personal.channels(),
        personal.skippedVideos ? personal.skippedVideos() : [],
      ]);
    const skipped = new Set(skippedIds);
    const criteria = profile
        ? { ...profile, content: normalizeCriteria(profile.content) }
        : { id: null, content: defaultCriteria() },
      pool = cache.map((r) => ({
        ...r.data,
        sources: r.sources,
        collected_at: r.collected_at,
      })),
      context = scoringContext(pool, history, now),
      // Peers are always videos of the same channel: group once instead of scanning
      // the whole pool for every candidate.
      byChannel = new Map(),
      followed = new Set(
        channels
          .filter((c) => c.enabled && !c.duplicate_of)
          .map((c) => c.youtube_channel_id),
      );
    for (const v of pool) {
      const list = byChannel.get(v.channel_id);
      if (list) list.push(v);
      else byChannel.set(v.channel_id, [v]);
    }
    const queryTokens =
        normalizeText(job.settings.query).match(/[\p{L}\p{N}]+/gu) || [],
      keywordSources = new Set(
        job.settings.keywords.map((k) => `Từ khóa: ${k}`),
      ),
      discoverySources = new Set(
        (job.settings.discovery || []).map((q) => `Khám phá: ${q}`),
      ),
      discovered = (v) =>
        !followed.has(v.channel_id) &&
        v.sources.some((s) => discoverySources.has(s)) &&
        looksEnglish(v),
      // From anh's own YouTube pages: English (Vietnamese and other languages are left out),
      // no music, up to 12 months old. Starred videos pass whatever their language.
      fromHome = (v) =>
        v.sources.includes(HOME_SOURCE) &&
        (v.home?.starred ||
          (looksEnglish(v) &&
            v.category_id !== "10" &&
            now - Date.parse(v.published_at) <= HOME_MAX_AGE_DAYS * 86400000)),
      subscribers = new Map(
        pool
          .filter((v) => v.channel_subscribers != null)
          .map((v) => [v.channel_id, v.channel_subscribers]),
      ),
      after = job.settings.published_after + "T00:00:00Z",
      before = job.settings.published_before + "T23:59:59.999Z";
    const candidates = pool.filter(
      (v) =>
        !skipped.has(v.youtube_id) &&
        ((Date.parse(v.published_at) >= Date.parse(after) &&
          Date.parse(v.published_at) <= Date.parse(before) &&
          ((job.settings.mode !== "keywords" && followed.has(v.channel_id)) ||
            (job.settings.mode !== "channels" &&
              v.sources.some((s) => keywordSources.has(s))) ||
            discovered(v))) ||
          fromHome(v)) &&
        queryTokens.every((t) =>
          normalizeText(`${v.title} ${v.description}`).includes(t),
        ),
    );
    for (const v of candidates) {
      let base = scoreVideo(
        v,
        byChannel.get(v.channel_id) || [],
        history,
        job.settings.keywords,
        now,
        context,
      );
      if (now - Date.parse(v.collected_at) > 86400000)
        base = {
          ...base,
          eligible: false,
          view_ratio: null,
          growth_ratio: null,
          confidence: "low",
          reasons: [
            ...base.reasons,
            "Số liệu đã cũ hơn 24 giờ; cập nhật kênh trước khi kết luận cơ hội tăng trưởng hiện tại.",
          ],
        };
      // A channel found by search, without its own history here: views against its
      // subscribers (the approved "kiểu B" test: at least 3 times the subscribers).
      const subs = subscribers.get(v.channel_id);
      if (
        base.view_ratio == null &&
        !followed.has(v.channel_id) &&
        subs > 0 &&
        now - Date.parse(v.collected_at) <= 86400000
      ) {
        const ratio = v.views / subs;
        base = {
          ...base,
          view_ratio: ratio,
          eligible: base.eligible || ratio >= 2,
          peer_method: "subscribers",
          confidence: base.confidence === "low" ? "limited" : base.confidence,
          reasons: [
            `Lượt xem bằng ${ratio.toFixed(2)}× số người đăng ký của kênh (${subs.toLocaleString("vi-VN")} người).`,
            ...base.reasons.slice(1),
          ],
        };
      }
      const fit = personalScore(v, base, criteria.content, memories),
        // YouTube recommending the same video on several days, or to several of anh's
        // accounts, is a signal of its own.
        homeBonus = v.home
          ? Math.min(10, Math.max(0, (v.home.seen_days || 1) - 1) * 3) +
            ((v.home.accounts || []).length >= 2 ? 5 : 0)
          : 0;
      v.analysis = {
        ...fit,
        components: { ...fit.components, bonus: homeBonus },
        score: fit.score + homeBonus,
        ...(v.home
          ? {
              home: v.home,
              home_bonus: homeBonus,
              starred: v.home.starred === true,
            }
          : {}),
        source_kind: followed.has(v.channel_id)
          ? "followed"
          : v.sources.includes(HOME_SOURCE)
            ? "home"
            : "discovery",
        channel_subscribers: subscribers.get(v.channel_id) ?? null,
        market_score: marketScore(base, v),
        criteria_version: criteria.id,
        statistics_as_of: v.collected_at,
      };
    }
    // Cheapest filter first: drop known noise by code before any AI call.
    const terms = exclusionTerms(criteria.content.exclude),
      excluded = [];
    for (let i = candidates.length - 1; i >= 0; i--) {
      const term = excludedBy(candidates[i], terms);
      if (!term) continue;
      const [v] = candidates.splice(i, 1);
      v.analysis = { ...v.analysis, excluded: term, score: 0 };
      excluded.push(v);
    }
    const excludedItems = excluded.map((v) => ({
      ...v,
      proposed: false,
      cache_evaluation: true,
    }));
    if (job.settings.mission) {
      const mission = job.settings.mission,
        plan = job.settings.search_plan;
      let evaluated;
      if (config.openaiKey) {
        if (candidates.length) await personal.reserveAI(job.id, "evaluate");
        evaluated = await evaluateSearch(
          shortlist(candidates, mission, plan),
          mission,
          plan,
          criteria,
          memories,
          { key: config.openaiKey, model: config.openaiModel, fetcher, signal },
        );
      } else if (mission.method !== "keywords") {
        throw new ResearchError(
          "AI_NOT_CONFIGURED",
          "Tìm kiếm thông minh đang tạm thời không hoạt động: AI chưa cấu hình.",
          503,
        );
      } else
        evaluated = candidates
          .slice()
          .sort((a, b) => b.analysis.score - a.analysis.score)
          .slice(0, 20)
          .map((v) => ({
            ...v,
            analysis: {
              ...v.analysis,
              personal_fit: v.analysis.score,
              search_context: { mission, plan, criteria_version: criteria.id },
              evaluation_warnings: [
                "Tìm từ khóa và xếp hạng theo quy tắc; AI chưa cấu hình.",
              ],
            },
          }));
      evaluated.sort((a, b) => b.analysis.score - a.analysis.score);
      return await personal.commit(job, {
        items: [
          ...excludedItems.slice(0, EVALUATE_COMMIT_MAX),
          ...evaluated.map((v, i) => ({
            ...v,
            analysis: {
              ...v.analysis,
              selected_for_mission: i < job.settings.result_limit,
              evaluation_warnings: [
                ...(v.analysis.evaluation_warnings || []),
                "Sàng lọc tối đa 2.000 hồ sơ gần nhất; AI đánh giá tối đa 20 video/lượt.",
              ],
            },
            proposed: i < job.settings.result_limit,
            cache_evaluation: true,
          })),
        ],
      });
    }
    const weekly = job.settings.kind === "weekly",
      warnings = [];
    if (cache.truncated)
      warnings.push(
        "Kho tạm có nhiều video mới hơn mức một lượt đọc được; lượt này ưu tiên video vừa đọc, một phần video của lượt khác trong ngày không được dùng để so sánh.",
      );
    candidates.sort((a, b) => b.analysis.score - a.analysis.score);
    // What this run saw, in numbers. The AI step adds its part, then the report is
    // logged on the server and kept on the picks, so a thin result can be explained.
    let report = null;
    if (weekly) {
      const searched = new Set(
          pool.flatMap((v) => v.sources.filter((s) => discoverySources.has(s))),
        ).size,
        planned = discoverySources.size;
      if (searched < planned)
        warnings.push(
          `Tìm kiếm YouTube chỉ có kết quả cho ${searched}/${planned} cụm từ của tuần (thường do hết lượt tìm kiếm trong ngày); phần khám phá kênh mới tuần này mỏng hơn bình thường.`,
        );
      report = {
        pool: pool.length,
        pool_truncated: Boolean(cache.truncated),
        candidates: candidates.length + excluded.length,
        excluded: excluded.length,
        followed_candidates: candidates.filter(
          (v) => v.analysis.source_kind === "followed",
        ).length,
        discovery_candidates: candidates.filter(
          (v) => v.analysis.source_kind === "discovery",
        ).length,
        home_seen: pool.filter((v) => v.sources.includes(HOME_SOURCE)).length,
        home_candidates: candidates.filter(
          (v) => v.analysis.source_kind === "home",
        ).length,
        starred: candidates.filter((v) => v.analysis.starred).length,
        measured: candidates.filter((v) => v.analysis.view_ratio != null)
          .length,
        searches_with_results: searched,
        searches_planned: planned,
      };
    }
    // Rule scores for every candidate (best first, under the database limit); the AI step
    // then reads only the shortlist: the titles that can reach the page.
    return await personal.commit(job, {
      items: [
        // Starred videos first, so the database limit never cuts them off.
        ...[
          ...candidates.filter((v) => v.analysis.starred),
          ...candidates.filter((v) => !v.analysis.starred),
        ].map((v) => ({
          ...v,
          analysis: { ...v.analysis, evaluation_warnings: warnings },
          proposed: false,
          cache_evaluation: true,
        })),
        ...excludedItems,
      ].slice(0, EVALUATE_COMMIT_MAX),
      task: {
        ...task,
        phase: "ai",
        // Starred videos are always read, even when their rule score is low.
        ids: [
          ...new Set([
            ...candidates
              .filter((v) => v.analysis.starred)
              .slice(0, STARRED_MAX)
              .map((v) => v.youtube_id),
            ...candidates.slice(0, TRIAGE_MAX).map((v) => v.youtube_id),
          ]),
        ],
        warnings,
        report,
      },
      done: false,
      units: youtube.units,
    });
  } catch (error) {
    const safe =
      error instanceof ResearchError
        ? error
        : new ResearchError(
            "JOB_FAILED",
            "Lô xử lý chưa hoàn tất. Tiến độ trước đó vẫn được giữ.",
            502,
          );
    await personal
      .commit(job, {
        error: `${safe.code}: ${safe.message}`,
        units: youtube.units,
      })
      .catch(() => {});
    console.warn(
      JSON.stringify({
        event: "personal_step_failed",
        job_id: id,
        code: safe.code,
      }),
    );
    throw safe;
  }
}

// Step 2 of the evaluation: AI sorts the shortlist into circles, reads the videos that
// would be shown, picks the week and groups topics. It reads only the shortlist (at most
// TRIAGE_MAX rows), and its AI time starts here, not at the start of the scoring step.
async function aiStep(
  job,
  task,
  personal,
  youtube,
  config,
  { fetcher, signal, aiBudgetMs },
) {
  const [rows, memories, profile] = await Promise.all([
    personal.videosByIds(task.ids || []),
    personal.memories(),
    personal.profile(job.criteria_version),
  ]);
  const criteria = profile
      ? { ...profile, content: normalizeCriteria(profile.content) }
      : { id: null, content: defaultCriteria() },
    candidates = rows
      .map((r) => {
        const analysis = { ...(r.analysis || {}) };
        for (const key of AI_FIELDS) delete analysis[key];
        return {
          ...r.data,
          sources: r.sources,
          collected_at: r.collected_at,
          analysis,
        };
      })
      .filter((v) => typeof v.analysis.score === "number")
      .sort((a, b) => b.analysis.score - a.analysis.score),
    ai = aiFrom(config, {
      fetcher,
      signal,
      deadline: Date.now() + aiBudgetMs,
    }),
    comments = (id) => youtube.topComments(id),
    warnings = [...(task.warnings || [])];
  // The fast model sorts titles into circles first, so search noise never reaches the page.
  warnings.push(...(await triageCircles(candidates, criteria, ai)));
  candidates.sort((a, b) => b.analysis.score - a.analysis.score);
  const share = criteria.content.core_share,
    isShort = (v) => videoFormat(v.duration_seconds) === "short",
    long = candidates.filter((v) => !isShort(v)),
    shorts = candidates.filter(isShort),
    weekly = job.settings.kind === "weekly",
    shortLimit = weekly ? SHORTS_PICKS : 0,
    // AI reads the videos that would be shown (rule picks first), so every pick gets title ideas.
    aiMax = weekly ? 15 : 12,
    // Followed channels stay the core of the week: at least half of the long picks when
    // they have enough. Unknown channels are judged by views against subscribers, which
    // runs far higher than a channel's own median (real run 14/12/2026: 10 of 12 picks from
    // search, none from followed channels).
    followedMin = Math.ceil(job.settings.result_limit / 2),
    isFollowed = (v) => v.analysis.source_kind === "followed",
    pickLong = (list, limit) => {
      const own = pickWeekly(
          list.filter(isFollowed),
          Math.min(limit, followedMin),
          share,
        ),
        rest = pickWeekly(
          list.filter((v) => !own.includes(v)),
          limit - own.length,
          share,
        );
      return [...own, ...rest].sort(
        (a, b) => b.analysis.score - a.analysis.score,
      );
    },
    longFirst = pickLong(
      long,
      Math.min(job.settings.result_limit, aiMax - shortLimit),
    ),
    shortFirst = pickWeekly(shorts, shortLimit, share),
    // Videos anh starred on YouTube are always read by the AI and shown (at most 5).
    starred = weekly
      ? candidates.filter((v) => v.analysis.starred).slice(0, STARRED_MAX)
      : [],
    aiPool = [
      ...longFirst,
      ...shortFirst,
      ...long.filter((v) => !longFirst.includes(v)),
    ]
      .filter((v) => !starred.includes(v))
      .slice(0, aiMax);
  // Starred videos get their own small AI round first, so the week keeps its 15.
  if (starred.length)
    warnings.push(
      ...(await evaluatePersonalAI(starred, criteria, memories, {
        ...ai,
        comments,
      })),
    );
  warnings.push(
    ...(await evaluatePersonalAI(aiPool, criteria, memories, {
      ...ai,
      comments,
    })),
  );
  // The detailed reading is stricter than the quick sort: when it puts videos outside, read
  // the next ones until the week is full (real run 13/12/2026: 8 of 15 out, 5 long picks).
  const read = new Set([...aiPool, ...starred]),
    fill = () => [
      pickLong(
        [...read].filter((v) => !isShort(v) && !starred.includes(v)),
        job.settings.result_limit,
      ),
      pickWeekly(
        [...read].filter((v) => isShort(v) && !starred.includes(v)),
        shortLimit,
        share,
      ),
    ];
  let [longPicks, shortPicks] = fill();
  for (
    let round = 0;
    round < AI_EXTRA_ROUNDS &&
    (longPicks.length < job.settings.result_limit ||
      longPicks.filter(isFollowed).length < followedMin ||
      shortPicks.length < shortLimit);
    round++
  ) {
    candidates.sort((a, b) => b.analysis.score - a.analysis.score);
    const wantShort = shortPicks.length < shortLimit,
      longGap = job.settings.result_limit - longPicks.length,
      followedGap = followedMin - longPicks.filter(isFollowed).length,
      unreadLong = candidates.filter((v) => !read.has(v) && !isShort(v)),
      // Read twice the gap: about half of the next titles fail the detailed reading too.
      ownNext = pickWeekly(
        unreadLong.filter(isFollowed),
        2 * Math.max(0, followedGap),
        share,
      ),
      next = [
        ...ownNext,
        ...pickWeekly(
          unreadLong.filter((v) => !ownNext.includes(v)),
          2 * Math.max(0, longGap - Math.max(0, followedGap)),
          share,
        ),
        ...pickWeekly(
          candidates.filter((v) => !read.has(v) && isShort(v)),
          wantShort ? 2 * (shortLimit - shortPicks.length) : 0,
          share,
        ),
      ];
    // One round never asks more than the first reading did at a time.
    next.splice(aiMax);
    if (!next.length) break;
    for (const v of next) read.add(v);
    warnings.push(
      ...(await evaluatePersonalAI(next, criteria, memories, {
        ...ai,
        comments,
      })),
    );
    [longPicks, shortPicks] = fill();
  }
  candidates.sort((a, b) => b.analysis.score - a.analysis.score);
  for (const v of starred)
    if (v.analysis.circle !== "outside")
      (isShort(v) ? shortPicks : longPicks).push(v);
  const picks = [...longPicks, ...shortPicks],
    chosen = new Set(picks.map((v) => v.youtube_id));
  // Unknown channels with a clear outlier in the audience's circle become "Kênh gợi ý theo dõi".
  for (const v of candidates)
    if (
      ["discovery", "home"].includes(v.analysis.source_kind) &&
      (v.analysis.view_ratio || 0) >= ADJACENT_MIN_RATIO &&
      ["core", "adjacent"].includes(v.analysis.circle)
    )
      v.analysis = { ...v.analysis, suggest_channel: true };
  if (weekly) {
    // One AI call groups the week's long picks into topics; each Short stays its own card.
    const { topics, warning } = await groupTopics(
      longPicks,
      criteria.content,
      ai,
    );
    if (warning) warnings.push(warning);
    for (const v of shortPicks)
      topics.set(v.youtube_id, {
        id: v.youtube_id,
        title: v.title,
        why: "",
        pillar: null,
        format: "short",
      });
    for (const v of picks)
      v.analysis = {
        ...v.analysis,
        topic: topics.get(v.youtube_id),
        weekly_run: job.run_id,
        weekly_at: job.created_at,
      };
  }
  if (ai.usage.length)
    console.info(
      JSON.stringify({
        event: "ai_usage",
        provider: ai.provider,
        calls: ai.usage.length,
        input_tokens: ai.usage.reduce((n, u) => n + u.input, 0),
        output_tokens: ai.usage.reduce((n, u) => n + u.output, 0),
        usd: usageCost(ai.usage),
      }),
    );
  if (weekly && task.report) {
    const report = {
      ...task.report,
      shortlist: candidates.length,
      ai_read: read.size,
      triaged: candidates.filter(
        (v) => v.analysis.circle_source === "ai-triage",
      ).length,
      ai_provider: ai.provider,
      ai_calls: ai.usage.length,
      picks_long: longPicks.length,
      picks_short: shortPicks.length,
      api_units: job.api_units + youtube.units,
      warnings: warnings.length,
    };
    console.info(JSON.stringify({ event: "weekly_report", ...report }));
    for (const v of picks)
      v.analysis = { ...v.analysis, weekly_report: report };
  }
  // Preserve original collection time and avoid creating a fabricated fresh statistics snapshot.
  return await personal.commit(job, {
    items: candidates.map((v) => ({
      ...v,
      analysis: { ...v.analysis, evaluation_warnings: warnings },
      proposed: chosen.has(v.youtube_id),
      cache_evaluation: true,
    })),
    units: youtube.units,
  });
}
