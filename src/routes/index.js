import { Router } from "express";
import authRoutes from "./authRoutes.js";
import adminRoutes from "./adminRoutes.js";
import newsRoutes from "./newsRoutes.js";
import sortRoutes from "./sortRoutes.js";
import wordRoutes from "./wordRoutes.js";
import sharingRoutes from "./sharingRoutes.js";

const router = Router();

router.get("/health", (_, res) => res.json({ ok: true }));
router.use("/auth", authRoutes);
router.use("/admin", adminRoutes);
router.use("/news", newsRoutes);
router.use("/sorts", sortRoutes);
router.use("/words", wordRoutes);
router.use("/sharing", sharingRoutes);

export default router;
