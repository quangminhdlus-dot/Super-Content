import { evaluatePersonalAI } from "./personal-ai.js";
import { aiFrom, usageCost } from "./llm.js";
import { YouTube } from "./youtube.js";
import { normalizeCriteria } from "../shared/personalization.js";
import { ResearchError } from "./validation.js";
// Side-by-side test asked by anh (13/12/2026): the same videos of the latest weekly run,
// read once by the current OpenAI model and once by Claude. Nothing is saved.
export async function compareAI(
  personal,
  config,
  { fetcher = fetch, signal = AbortSignal.timeout(90000), limit = 15 } = {},
) {
  if (!config.openaiKey || !config.anthropicKey)
    throw new ResearchError(
      "AI_COMPARE_KEYS",
      "Cần cả khóa OpenAI và khóa Claude trên máy chủ để so thử.",
      503,
    );
  const [cache, profile, memories] = await Promise.all([
    personal.cache(),
    personal.profile(),
    personal.memories(),
  ]);
  const latest = cache
    .map((r) => r.analysis?.weekly_at)
    .filter(Boolean)
    .sort()
    .at(-1);
  const picks = cache
    .filter((r) => r.analysis?.weekly_at === latest && r.proposed_at)
    .sort((a, b) => (b.analysis.score || 0) - (a.analysis.score || 0))
    .slice(0, limit);
  if (!picks.length)
    throw new ResearchError(
      "AI_COMPARE_EMPTY",
      "Chưa có lượt tuần nào để so thử.",
      404,
    );
  const criteria = {
      id: profile?.id || null,
      content: normalizeCriteria(profile?.content || {}),
    },
    youtube = new YouTube(config.youtubeKey, { fetcher, signal, budget: 50 }),
    comments = new Map();
  await Promise.all(
    picks.map(async (r) =>
      comments.set(r.youtube_id, await youtube.topComments(r.youtube_id)),
    ),
  );
  const copies = () =>
    picks.map((r) => ({
      ...r.data,
      analysis: {
        ...r.analysis,
        ranking_engine: "rules",
        champion_titles: [],
        title_frame: "",
        debate: "",
      },
    }));
  const run = async (provider) => {
    const ai = aiFrom({ ...config, aiProvider: provider }, { fetcher, signal }),
      videos = copies(),
      started = Date.now();
    const warnings = await evaluatePersonalAI(videos, criteria, memories, {
      ...ai,
      comments: async (id) => comments.get(id) || [],
    });
    return {
      provider,
      seconds: Math.round((Date.now() - started) / 1000),
      usd: usageCost(ai.usage),
      warnings,
      videos,
    };
  };
  const [openai, claude] = await Promise.all([run("openai"), run("claude")]);
  return {
    run_at: latest,
    videos: picks.map((r, i) => ({
      youtube_id: r.youtube_id,
      title: r.data.title,
      channel: r.data.channel,
      views: r.data.views,
      view_ratio: r.analysis?.view_ratio ?? null,
      openai: pick(openai.videos[i].analysis),
      claude: pick(claude.videos[i].analysis),
    })),
    totals: {
      openai: {
        seconds: openai.seconds,
        usd: openai.usd,
        warnings: openai.warnings,
      },
      claude: {
        seconds: claude.seconds,
        usd: claude.usd,
        warnings: claude.warnings,
      },
    },
  };
}
const pick = (a = {}) => ({
  circle: a.circle,
  debate: a.debate,
  title_frame: a.title_frame,
  champion_titles: a.champion_titles,
  answered: a.ranking_engine === "ai",
});
