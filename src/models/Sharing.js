import mongoose from "mongoose";

const STATUSES = ["pending", "approved", "rejected"];

const sharingSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    requesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: STATUSES,
      default: "pending",
    },
  },
  { timestamps: true }
);

sharingSchema.index({ ownerId: 1, requesterId: 1 }, { unique: true });
sharingSchema.index({ requesterId: 1, status: 1 });

export const Sharing = mongoose.model("Sharing", sharingSchema);
export { STATUSES };
