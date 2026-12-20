import assert from "node:assert/strict";
import { test } from "node:test";
import { openDb } from "../src/db.ts";
import { normalizeTelegram, normalizeWebsite, normalizeX, pruneUploads, saveUpload, UploadError } from "../src/uploads.ts";

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1f1c7b60000000049454e44ae426082", "hex");
const png = `data:image/png;base64,${PNG.toString("base64")}`;

test("X handles and links become x.com links", () => {
  assert.equal(normalizeX("@ink_dev"), "https://x.com/ink_dev");
  assert.equal(normalizeX("ink_dev"), "https://x.com/ink_dev");
  assert.equal(normalizeX("https://twitter.com/ink_dev?s=20"), "https://x.com/ink_dev");
  assert.equal(normalizeX("x.com/ink_dev/status/123456"), "https://x.com/ink_dev/status/123456");
  assert.equal(normalizeX(""), null);
  assert.throws(() => normalizeX("javascript:alert(1)"), UploadError);
  assert.throws(() => normalizeX("https://evil.com/ink"), UploadError);
});

test("Telegram usernames and invite links become t.me links", () => {
  assert.equal(normalizeTelegram("@inkcoin"), "https://t.me/inkcoin");
  assert.equal(normalizeTelegram("https://t.me/+AbCdEf123"), "https://t.me/+AbCdEf123");
  assert.throws(() => normalizeTelegram("https://evil.com/x"), UploadError);
});

test("websites must be https", () => {
  assert.equal(normalizeWebsite("example.com"), "https://example.com/");
  assert.equal(normalizeWebsite("http://example.com/a"), "https://example.com/a");
  assert.throws(() => normalizeWebsite("javascript:alert(1)"), UploadError);
  assert.throws(() => normalizeWebsite("ftp://example.com"), UploadError);
});

test("uploads are content-addressed and only real images are kept", () => {
  const db = openDb(":memory:");
  const a = saveUpload(db, { image: png, x: "@a" }, 1000);
  const b = saveUpload(db, { image: png, x: "a" }, 2000);
  assert.equal(a.id, b.id);
  assert.match(a.uri, /^sepia:[0-9a-f]{64}$/);
  assert.throws(() => saveUpload(db, { image: `data:image/png;base64,${Buffer.from("<svg onload=alert(1)>").toString("base64")}` }, 1), UploadError);
  assert.throws(() => saveUpload(db, {}, 1), UploadError);
  pruneUploads(db, 1000 + 3 * 86400);
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM uploads").get() as { n: number }).n, 0);
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM images").get() as { n: number }).n, 0);
});
