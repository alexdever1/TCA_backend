import mongoose from "mongoose";

const wordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    sortId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sort",
      required: true,
    },
    subsortId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Sort",
      required: true,
    },
    word: {
      type: String,
      required: true,
      trim: true,
    },
    wordLower: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true }
);

// One word per sort (no duplicate across subsorts of the same sort). Same word allowed in different sorts.
wordSchema.index({ userId: 1, sortId: 1, wordLower: 1 }, { unique: true });
wordSchema.index({ userId: 1, sortId: 1 });
wordSchema.index({ userId: 1, subsortId: 1 });

export const Word = mongoose.model("Word", wordSchema);
