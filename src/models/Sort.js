import mongoose from "mongoose";

const sortSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sort",
      default: null,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

sortSchema.index({ parentId: 1, order: 1 });

export const Sort = mongoose.model("Sort", sortSchema);
