import mongoose from "mongoose";

const newsSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
    },
    link: {
      type: String,
      required: true,
      unique: true,
    },
    source: {
      type: String,
      default: "RSS",
    },
    description: {
      type: String,
      default: "",
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

newsSchema.index({ publishedAt: -1 });

export const News = mongoose.model("News", newsSchema);
