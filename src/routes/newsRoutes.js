import { Router } from "express";
import { list, remove, getFullContent } from "../controllers/newsController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", list);
router.get("/:id/full-content", getFullContent);
router.delete("/:id", requireAuth, requireRole(["admin"]), remove);

export default router;
