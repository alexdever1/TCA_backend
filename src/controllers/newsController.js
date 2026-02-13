import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import { News } from "../models/News.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const FULL_CONTENT_TIMEOUT_MS = 15000;
const USER_AGENT = "Mozilla/5.0 (compatible; TCA-NewsBot/1.0)";

export async function list(req, res) {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || DEFAULT_LIMIT, MAX_LIMIT);
    const skip = Math.max(0, parseInt(req.query.skip, 10) || 0);

    const [items, total] = await Promise.all([
      News.find()
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      News.countDocuments(),
    ]);

    res.json({
      items,
      total,
      limit,
      skip,
    });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to fetch news" });
  }
}

export async function remove(req, res) {
  try {
    const { id } = req.params;
    const doc = await News.findByIdAndDelete(id);
    if (!doc) {
      return res.status(404).json({ message: "News not found" });
    }
    res.json({ message: "News deleted", id: doc._id });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to delete news" });
  }
}

export async function getFullContent(req, res) {
  try {
    const { id } = req.params;
    const doc = await News.findById(id).lean();
    if (!doc || !doc.link) {
      return res.status(404).json({ message: "News not found" });
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FULL_CONTENT_TIMEOUT_MS);
    const response = await fetch(doc.link, {
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
    });
    clearTimeout(timeout);
    if (!response.ok) {
      return res.status(502).json({
        message: `Could not fetch article (${response.status})`,
      });
    }
    const html = await response.text();
    const dom = new JSDOM(html, { url: doc.link });
    const reader = new Readability(dom.window.document);
    const article = reader.parse();
    if (!article) {
      return res.json({
        content: doc.description || "Could not extract article content.",
        hasImages: false,
      });
    }
    const hasImages = /<img[\s\S]*?>/i.test(article.content || "");
    res.json({
      content: article.textContent?.trim() || doc.description || "No content extracted.",
      hasImages,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      return res.status(504).json({ message: "Article request timed out" });
    }
    res.status(502).json({
      message: err.message || "Could not fetch full content",
    });
  }
}
