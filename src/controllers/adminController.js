import { User } from "../models/User.js";
import { Word } from "../models/Word.js";
import { Sharing } from "../models/Sharing.js";

async function adminCount() {
  return User.countDocuments({ role: "admin", status: "active" });
}

/**
 * GET /admin/users — list all users (admin only). No passwordHash.
 */
export async function listUsers(req, res) {
  try {
    const users = await User.find().select("-passwordHash").sort({ createdAt: -1 }).lean();
    res.json({ items: users });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to list users" });
  }
}

/**
 * PATCH /admin/users/:id — block/unblock, promote/demote. Admin only.
 * Body: { status?: 'active'|'blocked', role?: 'admin'|'user' }
 * Rules: at least one admin; blocked users cannot be admin.
 */
export async function updateUser(req, res) {
  try {
    const { id } = req.params;
    const { status, role } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const isAdmin = user.role === "admin";
    const count = await adminCount();

    if (status !== undefined) {
      if (!["active", "blocked"].includes(status)) {
        return res.status(400).json({ message: "Invalid status" });
      }
      if (status === "blocked" && isAdmin && count <= 1) {
        return res.status(400).json({ message: "Cannot block the last admin. Promote another admin first." });
      }
      user.status = status;
      if (status === "blocked" && isAdmin) user.role = "user";
    }

    if (role !== undefined) {
      if (!["admin", "user"].includes(role)) return res.status(400).json({ message: "Invalid role" });
      if (role === "admin" && user.status === "blocked") {
        return res.status(400).json({ message: "Blocked users cannot be admin. Unblock first." });
      }
      if (role === "user" && isAdmin && count <= 1) {
        return res.status(400).json({ message: "Must always have at least one admin." });
      }
      user.role = role;
    }

    await user.save();
    const out = await User.findById(user._id).select("-passwordHash").lean();
    res.json(out);
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to update user" });
  }
}

/**
 * DELETE /admin/users/:id — delete user and their data. Admin only.
 * Cannot delete last admin.
 */
export async function deleteUser(req, res) {
  try {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user.role === "admin") {
      const count = await adminCount();
      if (count <= 1) return res.status(400).json({ message: "Cannot delete the last admin." });
    }

    await Word.deleteMany({ userId: user._id });
    await Sharing.deleteMany({ $or: [{ ownerId: user._id }, { requesterId: user._id }] });
    await User.findByIdAndDelete(user._id);

    res.json({ message: "User deleted", id: user._id });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to delete user" });
  }
}

/**
 * POST /admin/users/:id/transfer — transfer admin to this user (demote self, promote target). Admin only.
 * Target must be active. At least one admin remains (the target).
 */
export async function transferAdmin(req, res) {
  try {
    const currentId = req.user.id;
    const { id: targetId } = req.params;

    if (currentId === targetId) return res.status(400).json({ message: "Cannot transfer to yourself" });

    const [current, target] = await Promise.all([
      User.findById(currentId).select("role"),
      User.findById(targetId).select("role status"),
    ]);
    if (!current || current.role !== "admin") return res.status(403).json({ message: "Only admins can transfer" });
    if (!target) return res.status(404).json({ message: "User not found" });
    if (target.status === "blocked") return res.status(400).json({ message: "Blocked users cannot be admin" });

    target.role = "admin";
    current.role = "user";
    await Promise.all([target.save(), current.save()]);

    const out = await User.findById(targetId).select("-passwordHash").lean();
    res.json({ message: "Admin authority transferred", newAdmin: out });
  } catch (err) {
    res.status(500).json({ message: err.message || "Failed to transfer admin" });
  }
}
