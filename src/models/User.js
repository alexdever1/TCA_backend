import mongoose from "mongoose";

const ROLES = ["admin", "user"];
const STATUSES = ["active", "blocked"];
const THEMES = ["light", "dark"];

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      default: "user",
    },
    status: {
      type: String,
      enum: STATUSES,
      default: "active",
    },
    theme: {
      type: String,
      enum: THEMES,
      default: "light",
    },
  },
  { timestamps: true }
);

export const User = mongoose.model("User", userSchema);
export { ROLES, STATUSES, THEMES };
