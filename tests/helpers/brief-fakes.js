// Make-believe YouTube and AI for "Phân tích video này" (unit test and Chromium test).
export const VIDEO = "zam4dY_GK30";
export const fakeYouTube = ({ comments = true } = {}) => {
  const calls = [];
  return {
    calls,
    async details(ids) {
      calls.push("videos");
      return ids.map((id) => ({
        youtube_id: id,
        title: "Failure vs Quitting",
        description: "A talk about failure.",
        channel_id: "UCxxxxxxxxxxxxxxxxxxxxxx",
        channel: "Dry Creek Wrangler School",
        published_at: "2026-11-10T00:00:00Z",
        duration_seconds: 1535,
        views: 304000,
        likes: 21000,
        comments: 1240,
      }));
    },
    async channelsInfo() {
      calls.push("channels");
      return [{ id: "UCxxxxxxxxxxxxxxxxxxxxxx", subscribers: 49000 }];
    },
    async get(resource, params) {
      calls.push(`${resource}:${params.pageToken || 1}`);
      if (!comments)
        throw Object.assign(new Error("off"), { code: "YOUTUBE_API" });
      return {
        items: [
          {
            snippet: {
              totalReplyCount: 12,
              topLevelComment: {
                snippet: {
                  textDisplay: "I quit law at 34. Best decision.",
                  likeCount: 900,
                },
              },
            },
            replies: { comments: [{ snippet: { textDisplay: "Same here" } }] },
          },
        ],
        nextPageToken: params.pageToken ? undefined : "p2",
      };
    },
  };
};
export const answer = {
  summary: [
    { t: 42, point: "Thất bại là sự kiện, bỏ cuộc là quyết định." },
    { t: 99999, point: "Lời kết." },
  ],
  debates: [
    {
      topic: "Bỏ cuộc có bao giờ là đúng không?",
      side_a: "Có lúc nên bỏ",
      view_a: "Bỏ con đường sai là can đảm.",
      side_b: "Không bao giờ bỏ",
      view_b: "Đó là cái cớ.",
      share_a: 164,
      quote: "Tôi bỏ ngành luật năm 34 tuổi.",
    },
  ],
  champion: {
    fit: "core",
    pillar: "Vượt qua",
    angle: "Phân biệt thất bại và bỏ cuộc.",
    titles: ["Thất bại không giết bạn", "Khi nào nên bỏ cuộc"],
  },
};
export const fakeAI = (seen = []) => ({
  provider: "openai",
  openaiKey: "khoa-gia",
  openaiModel: "gpt-4.1-mini",
  usage: [],
  fetcher: async (url, init) => {
    seen.push(JSON.parse(init.body));
    return new Response(
      JSON.stringify({
        output: [
          { content: [{ type: "output_text", text: JSON.stringify(answer) }] },
        ],
        usage: { input_tokens: 15000, output_tokens: 1500 },
      }),
    );
  },
});
