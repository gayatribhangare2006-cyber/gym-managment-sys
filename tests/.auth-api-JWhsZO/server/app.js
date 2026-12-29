import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { authRouter } from "./routes/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
const dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(dirname, "..");
function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : false);
  app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));
  app.use(express.json({ limit: "64kb", type: "application/json" }));
  app.use(cookieParser());
  app.get("/api/health", (_req, res) => {
    const ready = process.env.MONGODB_URI && process.env.JWT_ACCESS_SECRET;
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "configuration_required" });
  });
  app.use("/api/auth", authRouter);
  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(projectRoot, "dist");
    app.use(express.static(distPath, { index: false, maxAge: "1y", immutable: true }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
export {
  createApp
};
