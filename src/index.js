import "dotenv/config";
import express from "express";
import { connectDb } from "./config/db.js";
import routes from "./routes/index.js";
import { startNewsCron, fetchAndSaveNews } from "./jobs/newsCron.js";

const app = express();
const PORT = process.env.PORT ?? 5000;

app.use(express.json());
app.use("/api", routes);

connectDb()
  .then(async () => {
    startNewsCron();
    await fetchAndSaveNews();
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
