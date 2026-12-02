import request from "supertest";
import { createApp } from "../src/app";

const app = createApp();

describe("auth", () => {
  it("logs in with seed admin", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ username: "admin", password: "admin123" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe("ADMIN");
  });

  it("rejects bad password", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ username: "admin", password: "wrong" });
    expect(res.status).toBe(401);
  });

  it("returns me with token", async () => {
    const login = await request(app)
      .post("/auth/login")
      .send({ username: "admin", password: "admin123" });
    const res = await request(app)
      .get("/auth/me")
      .set("Authorization", `Bearer ${login.body.token}`);
    expect(res.status).toBe(200);
    expect(res.body.username).toBe("admin");
  });
});