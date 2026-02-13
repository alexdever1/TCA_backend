import cron from "node-cron";
import Parser from "rss-parser";
import { News } from "../models/News.js";

const parser = new Parser({
  timeout: 10000,
  headers: {
    "User-Agent": "TCA-NewsBot/1.0 (RSS reader; +https://github.com)",
  },
});

const RSS_FEEDS = [
  { url: "https://hnrss.org/frontpage", source: "Hacker News" },
  { url: "https://dev.to/feed", source: "Dev.to" },
  { url: "https://feeds.arstechnica.com/arstechnica/index", source: "Ars Technica" },
  { url: "https://github.blog/feed/", source: "GitHub Blog" },
  { url: "https://css-tricks.com/feed/", source: "CSS-Tricks" },
  { url: "https://hacks.mozilla.org/feed/", source: "Mozilla Hacks" },
];

async function fetchAndSaveNews() {
  const results = { added: 0, skipped: 0, errors: 0 };

  for (const feed of RSS_FEEDS) {
    try {
      const parsed = await parser.parseURL(feed.url);

      for (const item of parsed.items || []) {
        const link = item.link?.trim();
        if (!link || !item.title) continue;

        const publishedAt = item.pubDate ? new Date(item.pubDate) : null;

        try {
          const res = await News.updateOne(
            { link },
            {
              $setOnInsert: {
                title: item.title.trim(),
                link,
                source: feed.source,
                description: item.contentSnippet?.trim().slice(0, 500) || item.content?.slice(0, 500) || "",
                publishedAt,
              },
            },
            { upsert: true }
          );
          if (res.upsertedCount) results.added += 1;
          else results.skipped += 1;
        } catch (err) {
          if (err.code === 11000) results.skipped += 1;
          else results.errors += 1;
        }
      }
    } catch (err) {
      console.error(`[newsCron] Feed ${feed.source}:`, err.message);
      results.errors += 1;
    }
  }

  console.log("[newsCron] Run complete:", results);
  return results;
}

export function startNewsCron() {
  cron.schedule("0 * * * *", async () => {
    await fetchAndSaveNews();
  });
  console.log("[newsCron] Scheduled every hour (at minute 0)");
}

export { fetchAndSaveNews };
