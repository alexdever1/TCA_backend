import { Router } from "express";
import { getTree, create, update, remove } from "../controllers/sortController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/tree", getTree);
router.post("/", requireAuth, requireRole(["admin"]), create);
router.patch("/:id", requireAuth, requireRole(["admin"]), update);
router.delete("/:id", requireAuth, requireRole(["admin"]), remove);

export default router;
