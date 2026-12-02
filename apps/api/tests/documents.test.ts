import request from "supertest";
import { createApp } from "../src/app";
import { loginAs } from "./helpers";

const app = createApp();

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z5+B/g8EAwABAQABAQAAAA==",
  "base64"
);

const MINI_PDF = Buffer.from("%PDF-1.4\n%%EOF\n");

async function createTestProperty(token: string) {
  const res = await request(app)
    .post("/properties")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Docs Test Property",
      type: "RENTAL",
      address: "Calle Docs",
      locality: "Rosario",
      province: "Santa Fe",
    });
  return res.body.id as string;
}

describe("documents upload", () => {
  it("accepts pdf upload", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createTestProperty(token);
    const res = await request(app)
      .post("/documents")
      .set("Authorization", `Bearer ${token}`)
      .field("propertyId", propertyId)
      .field("category", "CONTRACT")
      .attach("file", MINI_PDF, { filename: "contract.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(201);
    expect(res.body.id).toBeTruthy();
    expect(res.body.mimeType).toBe("application/pdf");
    expect(res.body.originalName).toBe("contract.pdf");
    expect(res.body.propertyId).toBe(propertyId);
  });

  it("accepts png upload", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createTestProperty(token);
    const res = await request(app)
      .post("/documents")
      .set("Authorization", `Bearer ${token}`)
      .field("propertyId", propertyId)
      .field("category", "PHOTO")
      .attach("file", PNG_1X1, { filename: "photo.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(res.body.mimeType).toBe("image/png");
  });

  it("rejects exe upload", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createTestProperty(token);
    const res = await request(app)
      .post("/documents")
      .set("Authorization", `Bearer ${token}`)
      .field("propertyId", propertyId)
      .field("category", "OTHER")
      .attach("file", Buffer.from("MZ"), {
        filename: "malware.exe",
        contentType: "application/x-msdownload",
      });
    expect(res.status).toBe(400);
  });

  it("rejects files over 10MB", async () => {
    const token = await loginAs(app, "admin", "admin123");
    const propertyId = await createTestProperty(token);
    const big = Buffer.alloc(10 * 1024 * 1024 + 1, 0);
    const res = await request(app)
      .post("/documents")
      .set("Authorization", `Bearer ${token}`)
      .field("propertyId", propertyId)
      .field("category", "OTHER")
      .attach("file", big, { filename: "big.pdf", contentType: "application/pdf" });
    expect(res.status).toBe(413);
  });
});