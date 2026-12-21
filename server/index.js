import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { repository } from "./repository.js";
import { personalRepository } from "./personal-repository.js";
import { startResearchJob, stepResearchJob } from "./jobs.js";
import { ResearchError } from "./validation.js";
import { createVoiceService, createVoiceLimiter } from "./voice.js";
import { MAX_AUDIO_BYTES } from "../shared/voice.js";
import { secretMatches, weeklyTick } from "./weekly.js";
import { compareAI } from "./ai-compare.js";
import {
  extensionToken,
  verifyExtensionToken,
  parseVideos,
  parseSubscriptions,
  homeStore,
} from "./extension.js";
import { analyzeVideo, briefStore, decideVideo } from "./video-brief.js";
import { YouTube } from "./youtube.js";
import { aiFrom } from "./llm.js";
import { createImageReader, MAX_IMAGE_BYTES } from "./image-text.js";
export function createResearchServer({
  authenticate,
  scan,
  jobs,
  voice,
  imageText = null,
  weekly = null,
  ai = null,
  extension = null,
  allowedOrigins = [],
  version = process.env.RENDER_GIT_COMMIT || null,
}) {
  const attempts = new Map();
  const reserveVoice = createVoiceLimiter();
  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const reply = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    // The Chrome extension calls only its own /api/extension/ routes, with its own code.
    const fromExtension =
      /^chrome-extension:\/\/[a-p]{32}$/.test(origin || "") &&
      /^\/api\/extension\/(videos|subscriptions|status|analyze|decide)$/.test(req.url || "");
    if (origin && !fromExtension && !allowedOrigins.includes(origin))
      return reply(403, {
        code: "ORIGIN",
        error: "Nguồn truy cập không được phép.",
      });
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.setHeader(
        "Access-Control-Allow-Headers",
        "authorization, content-type",
      );
      res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.url === "/health" && req.method === "GET")
      return reply(200, {
        service: "Super Content Research",
        status: "ok",
        version,
        voice: { configured: voice?.configured === true },
        ai: ai || { provider: null, claude: false },
      });
    if (req.url === "/api/research/weekly" && req.method === "POST") {
      // Called by the Sunday scheduler, never by the browser: a server-side secret, no user token.
      if (!weekly?.secret)
        return reply(503, {
          code: "WEEKLY_CONFIG",
          error: "Chưa đặt CRON_SECRET trên máy chủ.",
        });
      if (!secretMatches(req.headers["x-cron-secret"], weekly.secret))
        return reply(401, {
          code: "WEEKLY_AUTH",
          error: "Sai khóa lịch chạy.",
        });
      try {
        let bytes = 0;
        const chunks = [];
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          bytes += chunk.length;
          if (bytes > 1024) {
            req.resume();
            throw new ResearchError("BODY_LIMIT", "Yêu cầu quá lớn.", 413);
          }
          chunks.push(chunk);
        }
        let input = {};
        try {
          input = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        } catch {
          throw new ResearchError("BODY_JSON", "Dữ liệu yêu cầu không hợp lệ.");
        }
        return reply(200, await weekly.run({ force: input?.force === true }));
      } catch (error) {
        const safe =
          error instanceof ResearchError
            ? error
            : new ResearchError(
                "WEEKLY_FAILED",
                "Lượt tuần chưa hoàn tất.",
                503,
              );
        console.warn(
          JSON.stringify({ event: "weekly_failed", code: safe.code }),
        );
        return reply(safe.status, { code: safe.code, error: safe.message });
      }
    }
    if (fromExtension || (!origin && /^\/api\/extension\/(videos|subscriptions|status|analyze|decide)$/.test(req.url || ""))) {
      if (req.method !== "POST") return reply(404, { error: "Không tìm thấy API." });
      const userId = verifyExtensionToken(extension?.secret, req.headers.authorization);
      if (!userId || !extension?.store)
        return reply(401, {
          code: "EXTENSION_AUTH",
          error: "Mã kết nối tiện ích không đúng. Tạo mã mới trong Cài đặt của Super Content.",
        });
      try {
        let bytes = 0;
        const chunks = [];
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          bytes += chunk.length;
          // A long talk's transcript can pass 256 KB; other calls stay small.
          if (bytes > (req.url === "/api/extension/analyze" ? 1048576 : 262144)) {
            req.resume();
            throw new ResearchError("BODY_LIMIT", "Yêu cầu quá lớn.", 413);
          }
          chunks.push(chunk);
        }
        let input = {};
        try {
          input = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        } catch {
          throw new ResearchError("BODY_JSON", "Dữ liệu yêu cầu không hợp lệ.");
        }
        const store = extension.store(userId);
        if (req.url === "/api/extension/videos") {
          const videos = parseVideos(input);
          return reply(200, videos.length ? await store.recordVideos(videos) : { received: 0 });
        }
        if (req.url === "/api/extension/subscriptions")
          return reply(200, { saved: await store.recordSubscriptions(parseSubscriptions(input)) });
        if (req.url === "/api/extension/analyze") {
          if (!extension.analyze) throw new ResearchError("BRIEF_CONFIG", "Máy chủ chưa bật phân tích video.", 503);
          return reply(200, await extension.analyze(userId, input));
        }
        if (req.url === "/api/extension/decide") {
          if (!extension.decide) throw new ResearchError("BRIEF_CONFIG", "Máy chủ chưa bật phân tích video.", 503);
          return reply(200, await extension.decide(userId, input));
        }
        return reply(200, { ok: true, ...(await store.status()) });
      } catch (error) {
        const safe =
          error instanceof ResearchError
            ? error
            : new ResearchError("EXTENSION_FAILED", "Máy chủ chưa nhận được dữ liệu tiện ích.", 503);
        console.warn(JSON.stringify({ event: "extension_failed", code: safe.code }));
        return reply(safe.status, { code: safe.code, error: safe.message });
      }
    }
    const voiceOperation =
      req.url === "/api/voice/transcribe"
        ? "transcribe"
        : req.url === "/api/voice/polish"
          ? "polish"
          : req.url === "/api/voice/title"
            ? "title"
            : null;
    const step = req.url?.match(
      /^\/api\/research\/jobs\/([0-9a-f-]{36})\/step$/,
    );
    if (
      (![
        "/api/research/scan",
        "/api/research/jobs",
        "/api/research/ai-compare",
        "/api/extension/token",
        "/api/image/text",
      ].includes(req.url) &&
        !step &&
        !voiceOperation) ||
      req.method !== "POST"
    )
      return reply(404, { error: "Không tìm thấy API." });
    const ip = req.socket.remoteAddress,
      now = Date.now();
    let limit = attempts.get(ip);
    if (!limit || now - limit.start >= 60000) limit = { start: now, count: 0 };
    limit.count++;
    attempts.set(ip, limit);
    if (attempts.size > 10000) attempts.delete(attempts.keys().next().value);
    if (limit.count > 300)
      return reply(429, {
        code: "REQUEST_LIMIT",
        error: "Quá nhiều yêu cầu. Thử lại sau một phút.",
      });
    // No user-supplied query or arbitrary fetch URL. Settings come from the authenticated account.

    const token = req.headers.authorization?.match(
      /^Bearer (\S{1,8192})$/,
    )?.[1];
    if (!token) return reply(401, { error: "Vui lòng đăng nhập." });
    try {
      const user = await authenticate(token);
      if (!user?.id)
        throw new ResearchError("AUTH", "Phiên đăng nhập không hợp lệ.", 401);
      if (voiceOperation) {
        if (!voice)
          throw new ResearchError(
            "VOICE_CONFIG",
            "Ghi âm AI chưa được bật trên máy chủ.",
            503,
          );
        const release = reserveVoice(user.id, voiceOperation);
        const started = performance.now();
        let providerStarted,
          outcome = "DISCONNECTED",
          purpose = voiceOperation;
        const controller = new AbortController();
        const disconnect = () => {
          if (!res.writableEnded) controller.abort();
        };
        res.on("close", disconnect);
        try {
          const maximum =
            voiceOperation === "transcribe" ? MAX_AUDIO_BYTES : 131072;
          if (Number(req.headers["content-length"]) > maximum) {
            req.resume();
            throw new ResearchError(
              "BODY_LIMIT",
              "Đoạn ghi quá lớn. Ghi từng đoạn tối đa 2 phút / 8 MB.",
              413,
            );
          }
          let bytes = 0;
          const chunks = [];
          for await (const chunk of req.iterator({ destroyOnReturn: false })) {
            bytes += chunk.length;
            if (bytes > maximum) {
              req.resume();
              throw new ResearchError(
                "BODY_LIMIT",
                "Đoạn ghi vượt quá giới hạn tải lên.",
                413,
              );
            }
            chunks.push(chunk);
          }
          const body = Buffer.concat(chunks);
          let result;
          if (voiceOperation === "transcribe") {
            providerStarted = performance.now();
            result = await voice.transcribe(
              body,
              req.headers["content-type"],
              controller.signal,
            );
          } else {
            if (
              req.headers["content-type"]?.split(";")[0] !== "application/json"
            )
              throw new ResearchError("BODY_JSON", "Cần dữ liệu JSON.", 415);
            let input;
            try {
              input = JSON.parse(body.toString("utf8"));
            } catch {
              throw new ResearchError(
                "BODY_JSON",
                "Dữ liệu biên tập không hợp lệ.",
              );
            }
            providerStarted = performance.now();
            if (voiceOperation === "title") {
              if (input?.purpose === "idea") purpose = "idea";
              result =
                input?.purpose === "idea"
                  ? await voice.suggestIdeaTitle(
                      input.original,
                      controller.signal,
                    )
                  : await voice.suggestTitle(
                      input?.original,
                      controller.signal,
                    );
            } else
              result = await voice.polish(input?.original, controller.signal);
          }
          if (!controller.signal.aborted) {
            outcome = "OK";
            reply(200, result);
          }
        } catch (error) {
          outcome = error instanceof ResearchError ? error.code : "ERROR";
          throw error;
        } finally {
          const end = performance.now();
          console.info(
            JSON.stringify({
              event: "voice_timing",
              purpose,
              outcome,
              body_ms: Math.round((providerStarted ?? end) - started),
              provider_ms:
                providerStarted == null
                  ? null
                  : Math.round(end - providerStarted),
            }),
          );
          res.off("close", disconnect);
          release();
        }
        return;
      }
      if (req.url === "/api/image/text") {
        if (!imageText?.configured)
          throw new ResearchError("IMAGE_AI_CONFIG", "Máy chủ chưa bật AI đọc ảnh.", 503);
        if (Number(req.headers["content-length"]) > MAX_IMAGE_BYTES) {
          req.resume();
          throw new ResearchError("BODY_LIMIT", "Ảnh lớn hơn 6 MB.", 413);
        }
        const controller = new AbortController();
        const disconnect = () => {
          if (!res.writableEnded) controller.abort();
        };
        res.on("close", disconnect);
        try {
          let bytes = 0;
          const chunks = [];
          for await (const chunk of req.iterator({ destroyOnReturn: false })) {
            bytes += chunk.length;
            if (bytes > MAX_IMAGE_BYTES) {
              req.resume();
              throw new ResearchError("BODY_LIMIT", "Ảnh lớn hơn 6 MB.", 413);
            }
            chunks.push(chunk);
          }
          const result = await imageText.read(
            Buffer.concat(chunks),
            req.headers["content-type"],
            controller.signal,
          );
          if (!controller.signal.aborted) reply(200, result);
        } finally {
          res.off("close", disconnect);
        }
        return;
      }
      if (req.url === "/api/extension/token") {
        req.resume();
        return reply(200, { token: extensionToken(extension?.secret, user.id) });
      }
      if (jobs) {
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          bytes += chunk.length;
          if (bytes > 131072) {
            req.resume();
            throw new ResearchError("BODY_LIMIT", "Yêu cầu quá lớn.", 413);
          }
          chunks.push(chunk);
        }
        const body = Buffer.concat(chunks).toString("utf8");
        let input;
        try {
          input = body ? JSON.parse(body) : {};
        } catch {
          throw new ResearchError("BODY_JSON", "Dữ liệu yêu cầu không hợp lệ.");
        }
        if (!input || typeof input !== "object" || Array.isArray(input))
          throw new ResearchError(
            "JOB_INPUT",
            "Dữ liệu job phải là một đối tượng JSON.",
          );
        if (req.url === "/api/research/ai-compare") {
          if (!jobs.compare)
            throw new ResearchError("AI_COMPARE", "Chưa bật so thử AI.", 503);
          return reply(200, await jobs.compare(user));
        }
        reply(
          200,
          step ? await jobs.step(user, step[1]) : await jobs.start(user, input),
        );
      } else reply(200, await scan(user));
    } catch (error) {
      const safe =
        error instanceof ResearchError
          ? error
          : new ResearchError(
              "SERVER_ERROR",
              "Máy chủ chưa hoàn tất yêu cầu.",
              503,
            );
      console.warn(
        JSON.stringify({
          event: "research_request_failed",
          code: safe.code,
          status: safe.status,
        }),
      );
      reply(safe.status, { code: safe.code, error: safe.message });
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const {
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    YOUTUBE_API_KEY,
    OPENAI_API_KEY,
    OPENAI_MODEL,
    ANTHROPIC_API_KEY,
    AI_PROVIDER,
    RESEARCH_ALLOWED_ORIGINS,
    CRON_SECRET,
    EXTENSION_SECRET,
    PORT,
  } = process.env;
  if (
    !SUPABASE_URL ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    !RESEARCH_ALLOWED_ORIGINS
  ) {
    console.error(
      "Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEARCH_ALLOWED_ORIGINS on the server.",
    );
    process.exitCode = 1;
  } else {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      // Super Content là một ngăn riêng trong dự án Doanh nghiệp (supabase/005).
      db: { schema: "super_content" },
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init = {}) =>
          fetch(input, { ...init, signal: AbortSignal.timeout(15000) }),
      },
    });
    const voice = createVoiceService({
      key: OPENAI_API_KEY,
      transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL,
      editModel: process.env.OPENAI_VOICE_EDIT_MODEL,
      youtubeKey: YOUTUBE_API_KEY,
    });
    // AI_PROVIDER=claude switches the weekly AI to Claude once anh has compared both.
    const config = {
      youtubeKey: YOUTUBE_API_KEY,
      openaiKey: OPENAI_API_KEY,
      openaiModel: OPENAI_MODEL,
      anthropicKey: ANTHROPIC_API_KEY,
      aiProvider: AI_PROVIDER === "claude" ? "claude" : "openai",
    };
    const weekly = {
      secret: CRON_SECRET,
      run: async ({ force }) => {
        const owners = await admin
          .from("content_research_channels")
          .select("user_id")
          .eq("enabled", true)
          .limit(5000);
        if (owners.error)
          throw new ResearchError(
            "WEEKLY_USERS",
            "Chưa đọc được danh sách kênh.",
            503,
          );
        return weeklyTick({
          users: [...new Set(owners.data.map((r) => r.user_id))],
          force,
          deadline: Date.now() + 60000,
          jobsOf: async (userId) => {
            const { data, error } = await admin
              .from("content_research_jobs")
              .select(
                "id,run_id,status,settings,cursor,tasks,api_units,created_at,updated_at",
              )
              .eq("user_id", userId)
              .order("created_at", { ascending: false })
              .limit(20);
            if (error)
              throw new ResearchError(
                "WEEKLY_JOBS",
                "Chưa đọc được tiến trình.",
                503,
              );
            return data;
          },
          cancelJob: async (userId, id, runId) => {
            const at = new Date().toISOString();
            if (runId)
              await admin
                .from("content_research_runs")
                .update({
                  status: "failed",
                  completed_at: at,
                  error_code: "WEEKLY_REPLACED",
                  error_message: "Lượt cũ bỏ dở; lượt tuần đã thay.",
                })
                .eq("id", runId)
                .eq("user_id", userId);
            await admin
              .from("content_research_jobs")
              .update({
                status: "cancelled",
                lease_token: null,
                leased_until: null,
                updated_at: at,
              })
              .eq("id", id)
              .eq("user_id", userId);
          },
          start: (userId) =>
            startResearchJob(
              repository(admin, userId),
              personalRepository(admin, userId),
              { kind: "weekly" },
            ),
          step: (userId, id) =>
            stepResearchJob(
              repository(admin, userId),
              personalRepository(admin, userId),
              id,
              config,
            ),
        });
      },
    };
    const server = createResearchServer({
      voice,
      imageText: createImageReader({
        provider: config.aiProvider === "claude" && ANTHROPIC_API_KEY ? "claude" : "openai",
        openaiKey: OPENAI_API_KEY,
        openaiModel: process.env.OPENAI_VISION_MODEL || "gpt-4.1-mini",
        anthropicKey: ANTHROPIC_API_KEY,
      }),
      ai: {
        provider:
          config.aiProvider === "claude" && ANTHROPIC_API_KEY
            ? "claude"
            : OPENAI_API_KEY
              ? "openai"
              : null,
        claude: Boolean(ANTHROPIC_API_KEY),
      },
      weekly,
      // Without its own secret the extension code is derived from the service key, which
      // never leaves the server; EXTENSION_SECRET lets anh revoke codes without touching it.
      extension: {
        secret: EXTENSION_SECRET || SUPABASE_SERVICE_ROLE_KEY,
        store: (userId) => homeStore(admin, userId),
        analyze: async (userId, input) =>
          analyzeVideo(
            {
              youtube: new YouTube(YOUTUBE_API_KEY, { budget: 10, searchBudget: 0 }),
              ai: aiFrom(config),
              store: briefStore(admin, userId),
              profile: await personalRepository(admin, userId).profile().catch(() => null),
            },
            input,
          ),
        decide: (userId, input) => decideVideo(briefStore(admin, userId), input),
      },
      allowedOrigins: RESEARCH_ALLOWED_ORIGINS.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      authenticate: async (token) => {
        const { data, error } = await admin.auth.getUser(token);
        if (error)
          throw new ResearchError("AUTH", "Phiên hết hạn. Đăng nhập lại.", 401);
        return data.user;
      },
      jobs: {
        start: (user, input) =>
          startResearchJob(
            repository(admin, user.id),
            personalRepository(admin, user.id),
            input,
          ),
        step: (user, id) =>
          stepResearchJob(
            repository(admin, user.id),
            personalRepository(admin, user.id),
            id,
            config,
          ),
        compare: (user) =>
          compareAI(personalRepository(admin, user.id), config),
      },
    });
    server.requestTimeout = 100000;
    server.headersTimeout = 10000;
    server.listen(Number(PORT) || 8787, "0.0.0.0", () => {
      console.log("Super Content Research API started.");
      // Metadata reads cost no inference tokens; log only boolean readiness, never secrets.
      voice
        .verifyModels()
        .then((ready) =>
          console.log(JSON.stringify({ event: "voice_readiness", ...ready })),
        );
    });
  }
}
