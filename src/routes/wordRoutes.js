import { Router } from "express";
import { create, list, getOne, update, remove, checkExists } from "../controllers/wordController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

router.get("/", list);
router.get("/check-exists", checkExists);
router.get("/:id", getOne);
router.post("/", create);
router.patch("/:id", update);
router.delete("/:id", remove);

export default router;
