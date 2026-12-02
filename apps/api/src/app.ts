import express from "express";
import cors from "cors";
import { env } from "./env.js";
import { authRouter } from "./routes/auth.js";
import { propertiesRouter } from "./routes/properties.js";
import { leasesRouter } from "./routes/leases.js";
import { paymentsRouter } from "./routes/payments.js";
import { expensesRouter } from "./routes/expenses.js";
import { documentsRouter } from "./routes/documents.js";
import { searchRouter } from "./routes/search.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { usersRouter } from "./routes/users.js";
import { receiptsRouter } from "./routes/receipts.js";
import { errorHandler } from "./middleware/error.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: env.WEB_ORIGIN }));
  app.use(express.json());
  app.use("/auth", authRouter);
  app.use("/properties", propertiesRouter);
  app.use("/leases", leasesRouter);
  app.use("/payments", paymentsRouter);
  app.use("/receipts", receiptsRouter);
  app.use("/expenses", expensesRouter);
  app.use("/documents", documentsRouter);
  app.use("/search", searchRouter);
  app.use("/dashboard", dashboardRouter);
  app.use("/users", usersRouter);
  app.use(errorHandler);
  return app;
}