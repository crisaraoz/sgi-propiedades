import express from "express";
import cors from "cors";
import { env } from "./env.js";
import { authRouter } from "./routes/auth.js";
import { errorHandler } from "./middleware/error.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: env.WEB_ORIGIN }));
  app.use(express.json());
  app.use("/auth", authRouter);
  app.use(errorHandler);
  return app;
}