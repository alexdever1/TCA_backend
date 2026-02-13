import { Word } from "../models/Word.js";
import { Sort } from "../models/Sort.js";
import { Sharing } from "../models/Sharing.js";

const GENERAL_SUBSORT_NAME = "🌳 General";

async function getGeneralSubsortId(sortId) {
  const general = await Sort.findOne({
    parentId: sortId,
    name: GENERAL_SUBSORT_NAME,
  }).lean();
  return general?._id || null;
}

function normalizeWord(str) {
  return (str || "").trim().toLowerCase();
}

/**
 * POST create word. User from auth. Subsort optional → auto "General".
 * Enforce: subsort belongs to sort; no duplicate word in the same sort (userId, sortId, word).
 * Same word is allowed in different sorts.
 */
export async function create(req, res) {
  try {
    const userId = req.user.id;
    const { sortId, subsortId: rawSubsortId, word: rawWord } = req.body;

    if (!sortId) return res.status(400).json({ message: "sortId is required" });
    const wordTrim = (rawWord ?? "").trim();
    if (!wordTrim) return res.status(400).json({ message: "word is required" });

    const sort = await Sort.findById(sortId).lean();
    if (!sort) return res.status(400).json({ message: "Sort not found" });
    if (sort.parentId) return res.status(400).json({ message: "sortId must be a main sort" });

    let subsortId = rawSubsortId || null;
    if (!subsortId) {
      subsortId = await getGeneralSubsortId(sortId);
      if (!subsortId) return res.status(400).json({ message: "General subsort not found for this sort" });
    }

    const sub = await Sort.findById(subsortId).lean();
    if (!sub) return res.status(400).json({ message: "Subsort not found" });
    if (!sub.parentId || sub.parentId.toString() !== sortId.toString()) {
      return res.status(400).json({ message: "Subsort must belong to the given sort" });
    }

    const wordLower = normalizeWord(rawWord);
    const existing = await Word.findOne({ userId, sortId, wordLower });
    if (existing) {
      return res.status(409).json({ message: "Word already exists in this sort" });
    }

    const doc = await Word.create({
      userId,
      sortId,
      subsortId,
      word: wordTrim,
      wordLower,
    });

    const populated = await Word.findById(doc._id).populate("sortId subsortId", "name").lean();
    res.status(201).json(populated);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "Word already exists in this sort" });
    }
    res.status(500).json({ message: err.message || "Failed to create word" });
  }
}

/**
 * GET list words. Auth user sees own words + read-only words from owners who approved sharing.
 * Query: search?, sortId?, subsortId?, dateFrom?, dateTo?, limit?, skip?, scope?
 * scope=mine: only current user's words. scope=shared: only words shared with current user.
 */
export async function list(req, res) {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.role === "admin";
    const explicitUserId = isAdmin && req.query.userId ? req.query.userId : null;
    const scope = req.query.scope === "shared" ? "shared" : req.query.scope === "mine" ? "mine" : null;

    let userIds;
    if (explicitUserId) {
      userIds = [explicitUserId];
    } else if (scope === "mine") {
      userIds = [userId];
    } else if (scope === "shared") {
      const approved = await Sharing.find({ requesterId: userId, status: "approved" }).select("ownerId").lean();
      userIds = approved.map((s) => s.ownerId);
    } else {
      const approved = await Sharing.find({ requesterId: userId, status: "approved" }).select("ownerId").lean();
      const ownerIds = approved.map((s) => s.ownerId);
      userIds = [userId, ...ownerIds];
    }

    const filter = { userId: { $in: userIds } };

    const search = (req.query.search ?? req.query.q ?? "").trim();
    if (search) {
      filter.wordLower = { $regex: escapeRegex(search.toLowerCase()) };
    }
    if (req.query.sortId) filter.sortId = req.query.sortId;
    if (req.query.subsortId) filter.subsortId = req.query.subsortId;

    const dateFrom = req.query.dateFrom ? new Date(req.query.dateFrom) : null;
    const dateTo = req.query.dateTo ? new Date(req.query.dateTo) : null;
    if (dateFrom && !isNaN(dateFrom.getTime())) filter.createdAt = filter.createdAt || {};
    if (dateFrom && !isNaN(dateFrom.getTime())) filter.createdAt.$gte = dateFrom;
    if (dateTo && !isNaN(dateTo.getTime())) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999);
      filter.createdAt = filter.createdAt || {};
      filter.createdAt.$lte = end;
    }

    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const skip = Math.max(0, parseInt(req.query.skip, 10) || 0);

    const [rawItems, total] = await Promise.all([
      Word.find(filter)
        .populate("sortId subsortId", "name")
        .populate("userId", "email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Word.countDocuments(filter),
    ]);

    const items = rawItems.map((w) => ({
      ...w,
      readOnly: w.userId && w.userId._id ? w.userId._id.toString() !== userId : w.userId?.toString() !== userId,
    }));

    res.json({ items, total, limit, skip });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to list words" });
  }
}

/**
 * GET /words/check-exists — check if the same word already exists in this sort (any subsort). Same logic as create.
 * Query: sortId (required), word (required). subsortId is ignored for existence (one word per sort).
 * Returns { exists: true | false }.
 */
export async function checkExists(req, res) {
  try {
    const userId = req.user.id;
    const { sortId, word: rawWord } = req.query;
    const wordTrim = (rawWord ?? "").trim().toLowerCase();
    if (!wordTrim) return res.json({ exists: false });
    if (!sortId) return res.json({ exists: false });

    const sort = await Sort.findById(sortId).lean();
    if (!sort || sort.parentId) return res.json({ exists: false });

    const existing = await Word.findOne({ userId, sortId, wordLower: wordTrim }).lean();
    res.json({ exists: !!existing });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to check" });
  }
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * GET one word by id. Owner, admin, or approved shared (read-only).
 */
export async function getOne(req, res) {
  try {
    const { id } = req.params;
    const doc = await Word.findById(id).populate("sortId subsortId", "name").lean();
    if (!doc) return res.status(404).json({ message: "Word not found" });

    const isOwner = doc.userId.toString() === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (isOwner || isAdmin) return res.json({ ...doc, readOnly: false });

    const sharing = await Sharing.findOne({
      ownerId: doc.userId,
      requesterId: req.user.id,
      status: "approved",
    }).lean();
    if (sharing) return res.json({ ...doc, readOnly: true });

    return res.status(403).json({ message: "Forbidden" });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to get word" });
  }
}

/**
 * PATCH update word. Owner or admin. Re-check duplicate by sort (one word per sort).
 */
export async function update(req, res) {
  try {
    const { id } = req.params;
    const { word: rawWord, sortId: newSortId, subsortId: newSubsortId } = req.body;

    const doc = await Word.findById(id);
    if (!doc) return res.status(404).json({ message: "Word not found" });

    const isOwner = doc.userId.toString() === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) return res.status(403).json({ message: "Forbidden" });

    if (rawWord !== undefined) {
      const wordTrim = (rawWord ?? "").trim();
      if (!wordTrim) return res.status(400).json({ message: "word cannot be empty" });
      doc.word = wordTrim;
      doc.wordLower = normalizeWord(rawWord);
    }

    let subsortId = doc.subsortId;
    let sortId = doc.sortId;

    if (newSubsortId !== undefined || newSortId !== undefined) {
      if (newSortId !== undefined) {
        const sort = await Sort.findById(newSortId).lean();
        if (!sort || sort.parentId) return res.status(400).json({ message: "Invalid sortId" });
        sortId = newSortId;
      }
      if (newSubsortId !== undefined) {
        const sub = await Sort.findById(newSubsortId).lean();
        if (!sub) return res.status(400).json({ message: "Subsort not found" });
        if (!sub.parentId || sub.parentId.toString() !== (sortId || doc.sortId).toString()) {
          return res.status(400).json({ message: "Subsort must belong to the chosen sort" });
        }
        subsortId = newSubsortId;
      } else if (newSortId !== undefined) {
        const generalId = await getGeneralSubsortId(sortId);
        if (!generalId) return res.status(400).json({ message: "General subsort not found for this sort" });
        subsortId = generalId;
      }
      doc.sortId = sortId;
      doc.subsortId = subsortId;
    }

    const duplicate = await Word.findOne({
      userId: doc.userId,
      sortId: doc.sortId,
      wordLower: doc.wordLower,
      _id: { $ne: doc._id },
    });
    if (duplicate) {
      return res.status(409).json({ message: "Word already exists in this sort" });
    }

    await doc.save();
    const populated = await Word.findById(doc._id).populate("sortId subsortId", "name").lean();
    res.json(populated);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "Word already exists in this sort" });
    }
    res.status(500).json({ message: err.message || "Failed to update word" });
  }
}

/**
 * DELETE word. Owner or admin.
 */
export async function remove(req, res) {
  try {
    const { id } = req.params;
    const doc = await Word.findById(id);
    if (!doc) return res.status(404).json({ message: "Word not found" });

    const isOwner = doc.userId.toString() === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) return res.status(403).json({ message: "Forbidden" });

    await Word.findByIdAndDelete(id);
    res.json({ message: "Word deleted", id: doc._id });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to delete word" });
  }
}
