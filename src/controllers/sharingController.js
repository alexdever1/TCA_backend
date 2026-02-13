import { Sharing } from "../models/Sharing.js";
import { User } from "../models/User.js";

/**
 * POST /sharing/request — requester asks for access to owner's words.
 * Body: { ownerId } or { email } (owner's email).
 */
export async function requestAccess(req, res) {
  try {
    const requesterId = req.user.id;
    let { ownerId, email } = req.body;

    if (!ownerId && email) {
      const owner = await User.findOne({ email: (email || "").toLowerCase().trim() }).select("_id").lean();
      if (!owner) return res.status(400).json({ message: "User not found" });
      ownerId = owner._id.toString();
    }
    if (!ownerId) return res.status(400).json({ message: "ownerId or email is required" });
    if (ownerId === requesterId) return res.status(400).json({ message: "Cannot request access to your own words" });

    const owner = await User.findById(ownerId).select("_id").lean();
    if (!owner) return res.status(400).json({ message: "User not found" });

    let sharing = await Sharing.findOne({ ownerId, requesterId }).lean();
    if (sharing) {
      if (sharing.status === "pending") return res.status(409).json({ message: "Request already pending" });
      if (sharing.status === "approved") return res.status(409).json({ message: "Already has access" });
      await Sharing.findOneAndUpdate({ ownerId, requesterId }, { status: "pending" });
      sharing = await Sharing.findOne({ ownerId, requesterId }).populate("ownerId requesterId", "email").lean();
      return res.json(sharing);
    }

    const doc = await Sharing.create({ ownerId, requesterId, status: "pending" });
    const populated = await Sharing.findById(doc._id).populate("ownerId requesterId", "email").lean();
    res.status(201).json(populated);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "Request already exists" });
    res.status(500).json({ message: err.message || "Failed to request access" });
  }
}

/**
 * GET /sharing/users — list signed-up users that the current user can request (for sharing).
 * Excludes self and blocked users.
 */
export async function listUsers(req, res) {
  try {
    const currentId = req.user.id;
    const users = await User.find({
      _id: { $ne: currentId },
      status: { $ne: "blocked" },
    })
      .select("_id email")
      .sort({ email: 1 })
      .lean();
    res.json({ users });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to list users" });
  }
}

/**
 * GET /sharing?scope=owner|requester — list sharing records.
 * owner: where I am owner (incoming requests + approved). requester: where I am requester.
 */
export async function list(req, res) {
  try {
    const userId = req.user.id;
    const scope = req.query.scope === "requester" ? "requester" : "owner";

    const filter = scope === "owner" ? { ownerId: userId } : { requesterId: userId };

    const items = await Sharing.find(filter)
      .populate("ownerId requesterId", "email")
      .sort({ updatedAt: -1 })
      .lean();

    res.json({ items });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to list sharing" });
  }
}

/**
 * PATCH /sharing/:id/approve — owner approves. Owner only.
 */
export async function approve(req, res) {
  try {
    const { id } = req.params;
    const sharing = await Sharing.findById(id);
    if (!sharing) return res.status(404).json({ message: "Sharing not found" });
    if (sharing.ownerId.toString() !== req.user.id) return res.status(403).json({ message: "Only the owner can approve" });

    sharing.status = "approved";
    await sharing.save();
    const populated = await Sharing.findById(id).populate("ownerId requesterId", "email").lean();
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to approve" });
  }
}

/**
 * PATCH /sharing/:id/reject — owner rejects. Owner only.
 */
export async function reject(req, res) {
  try {
    const { id } = req.params;
    const sharing = await Sharing.findById(id);
    if (!sharing) return res.status(404).json({ message: "Sharing not found" });
    if (sharing.ownerId.toString() !== req.user.id) return res.status(403).json({ message: "Only the owner can reject" });

    sharing.status = "rejected";
    await sharing.save();
    const populated = await Sharing.findById(id).populate("ownerId requesterId", "email").lean();
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to reject" });
  }
}

/**
 * DELETE /sharing/:id — owner stops sharing (revokes access). Owner only.
 */
export async function stopSharing(req, res) {
  try {
    const { id } = req.params;
    const sharing = await Sharing.findById(id);
    if (!sharing) return res.status(404).json({ message: "Sharing not found" });
    if (sharing.ownerId.toString() !== req.user.id) return res.status(403).json({ message: "Only the owner can stop sharing" });

    await Sharing.findByIdAndDelete(id);
    res.json({ message: "Sharing stopped", id: sharing._id });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to stop sharing" });
  }
}
