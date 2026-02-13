import { Router } from "express";
import { requestAccess, list, listUsers, approve, reject, stopSharing } from "../controllers/sharingController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

router.get("/users", listUsers);
router.post("/request", requestAccess);
router.get("/", list);
router.patch("/:id/approve", approve);
router.patch("/:id/reject", reject);
router.delete("/:id", stopSharing);

export default router;
