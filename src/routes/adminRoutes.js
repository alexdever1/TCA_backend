import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { listUsers, updateUser, deleteUser, transferAdmin } from "../controllers/adminController.js";

const router = Router();

router.use(requireAuth, requireRole(["admin"]));

router.get("/", (req, res) => {
  res.json({ message: "Admin area", user: req.user.email });
});

router.get("/users", listUsers);
router.patch("/users/:id", updateUser);
router.delete("/users/:id", deleteUser);
router.post("/users/:id/transfer", transferAdmin);

export default router;
