import { Sort } from "../models/Sort.js";

const GENERAL_SUBSORT_NAME = "🌳 General";

/**
 * GET tree: main sorts (parentId null) each with subsorts array. Only 2 levels.
 */
export async function getTree(req, res) {
  try {
    const all = await Sort.find().lean().sort({ order: 1, name: 1 });

    const roots = all.filter((s) => !s.parentId);
    const children = all.filter((s) => s.parentId);

    const tree = roots.map((r) => ({
      ...r,
      subsorts: children
        .filter((c) => c.parentId && c.parentId.toString() === r._id.toString())
        .sort((a, b) => a.order - b.order || (a.name || "").localeCompare(b.name || "")),
    }));

    res.json(tree);
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to fetch sort tree" });
  }
}

/**
 * POST create sort. If parentId is null, auto-create "🌳 General" subsort.
 */
export async function create(req, res) {
  try {
    const { name, parentId, order } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ message: "Name is required" });
    }

    const isMain = parentId == null || parentId === "";
    const parent = isMain ? null : parentId;

    if (!isMain && parent) {
      const parentSort = await Sort.findById(parent);
      if (!parentSort) return res.status(400).json({ message: "Parent sort not found" });
      if (parentSort.parentId) return res.status(400).json({ message: "Only 2 levels allowed" });
    }

    const sort = await Sort.create({
      name: name.trim(),
      parentId: parent || undefined,
      order: typeof order === "number" ? order : 0,
    });

    if (isMain) {
      await Sort.create({
        name: GENERAL_SUBSORT_NAME,
        parentId: sort._id,
        order: 0,
      });
    }

    const tree = await buildTreeForOne(sort);
    res.status(201).json(tree);
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to create sort" });
  }
}

/**
 * PATCH update sort name/order.
 */
export async function update(req, res) {
  try {
    const { id } = req.params;
    const { name, order } = req.body;

    const sort = await Sort.findById(id);
    if (!sort) return res.status(404).json({ message: "Sort not found" });

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ message: "Name must be a non-empty string" });
      }
      sort.name = name.trim();
    }
    if (typeof order === "number") sort.order = order;

    await sort.save();
    const tree = await buildTreeForOne(sort);
    res.json(tree);
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to update sort" });
  }
}

/**
 * DELETE sort. If main sort, delete all its subsorts first.
 */
export async function remove(req, res) {
  try {
    const { id } = req.params;
    const sort = await Sort.findById(id);
    if (!sort) return res.status(404).json({ message: "Sort not found" });

    if (!sort.parentId) {
      await Sort.deleteMany({ parentId: sort._id });
    }
    await Sort.findByIdAndDelete(id);
    res.json({ message: "Sort deleted", id: sort._id });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to delete sort" });
  }
}

async function buildTreeForOne(sort) {
  const doc = sort.toObject ? sort.toObject() : sort;
  if (doc.parentId) {
    return doc;
  }
  const subsorts = await Sort.find({ parentId: doc._id }).lean().sort({ order: 1, name: 1 });
  return { ...doc, subsorts };
}
