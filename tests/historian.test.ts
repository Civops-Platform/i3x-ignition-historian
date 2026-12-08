// The adapter's SQL run on real Postgres (PGlite: Postgres compiled to WebAssembly,
// in-process, so `npm test` needs no database). Synthetic data only.

import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { IgnitionSqlHistorian, expand, mssqlLimit, postgresClient, qualityOfIntegrity } from "../src/index";
import { EXPECTED, PG_TYPES, seed } from "./seed";

const BOWL = [{ attributeId: "tag:bowl/value", address: "line2/filler/bowl_level" }];
const FROM = "2026-09-01T00:00:00Z", TO = "2026-10-31T00:00:00Z";

async function seeded() {
  const db = new PGlite();
  for (const s of seed(PG_TYPES)) await db.query(s);
  return db;
}

test("quality codes: 192+ Good, 64–191 Uncertain, below 64 Bad, missing Uncertain", () => {
  assert.equal(qualityOfIntegrity(192), "Good");
  assert.equal(qualityOfIntegrity(255), "Good");
  assert.equal(qualityOfIntegrity(100), "Uncertain");
  assert.equal(qualityOfIntegrity(64), "Uncertain");
  assert.equal(qualityOfIntegrity(0), "Bad");
  assert.equal(qualityOfIntegrity(null), "Uncertain");
});

test("two partitions, a retired tag id, case-insensitive paths, quality mapped, ordered, other tags and providers kept out", async () => {
  const h = new IgnitionSqlHistorian("plant-historian", postgresClient(await seeded()), "default");
  try {
    const pts = await h.read(BOWL, FROM, TO, 1000);
    assert.deepEqual(pts.map((p) => [p.timestamp, p.value, p.quality]), EXPECTED);
    assert.ok(pts.every((p) => p.attributeId === "tag:bowl/value"));
    assert.ok(!pts.some((p) => p.value === 999 || p.value === 555), "no neighbouring tag, no other provider");
  } finally { await h.close(); }
});

test("one tag path bound to two attributes answers both; a tag path the historian does not hold fails the read", async () => {
  const h = new IgnitionSqlHistorian("plant-historian", postgresClient(await seeded()), "default");
  try {
    const pts = await h.read([...BOWL, { attributeId: "tag:bowl/copy", address: "LINE2/FILLER/BOWL_LEVEL" }], FROM, TO, 1000);
    assert.equal(pts.filter((p) => p.attributeId === "tag:bowl/copy").length, EXPECTED.length);
    await assert.rejects(h.read([{ attributeId: "x", address: "no/such/tag" }], FROM, TO, 1000), /no tag no\/such\/tag on provider "default"/);
    assert.deepEqual(await h.read([], FROM, TO, 1000), []);
  } finally { await h.close(); }
});

test("time window and max points are honoured", async () => {
  const h = new IgnitionSqlHistorian("plant-historian", postgresClient(await seeded()), "default");
  try {
    const oct = await h.read(BOWL, "2026-10-01T00:00:00Z", "2026-10-05T12:00:00Z", 1000);
    assert.deepEqual(oct.map((p) => p.timestamp), ["2026-10-05T08:00:00.000Z"]);
    assert.equal((await h.read(BOWL, FROM, TO, 2)).length, 2);
  } finally { await h.close(); }
});

test("a partition name that is not a plain identifier is refused, not interpolated", async () => {
  const db = await seeded();
  await db.query(`INSERT INTO sqlth_partitions VALUES ('x; DROP TABLE sqlth_te', 1, ${Date.parse("2026-10-01T00:00:00Z")}, ${Date.parse("2026-11-01T00:00:00Z")}, 0, 0)`);
  const h = new IgnitionSqlHistorian("plant-historian", postgresClient(db), "default");
  try {
    await assert.rejects(h.read(BOWL, FROM, TO, 1000), /refusing partition name/);
    assert.equal((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM sqlth_te")).rows[0].n, 4, "the tag table is untouched");
  } finally { await h.close(); }
});

test("a historian that cannot answer fails the read; it never returns an empty series", async () => {
  const db = await seeded();
  const h = new IgnitionSqlHistorian("plant-historian", postgresClient(db), "default");
  await db.close();
  await assert.rejects(h.read(BOWL, FROM, TO, 1000));
});

test("dialect SQL: list expansion and placeholders per database; SQL Server caps with TOP", () => {
  const q = "SELECT a FROM t WHERE p = ? AND id IN (?) AND ts BETWEEN ? AND ? ORDER BY ts";
  assert.deepEqual(expand(q, ["x", [1, 2, 3], 10, 20], (n) => `$${n}`), { sql: "SELECT a FROM t WHERE p = $1 AND id IN ($2, $3, $4) AND ts BETWEEN $5 AND $6 ORDER BY ts", params: ["x", 1, 2, 3, 10, 20] });
  assert.equal(expand(q, ["x", [1, 2], 10, 20], () => "?").sql, "SELECT a FROM t WHERE p = ? AND id IN (?, ?) AND ts BETWEEN ? AND ? ORDER BY ts");
  const ms = expand(q, ["x", [7], 10, 20], (n) => `@p${n}`);
  assert.equal(ms.sql, "SELECT a FROM t WHERE p = @p1 AND id IN (@p2) AND ts BETWEEN @p3 AND @p4 ORDER BY ts");
  assert.equal(mssqlLimit(ms.sql, 500), "SELECT TOP (500) a FROM t WHERE p = @p1 AND id IN (@p2) AND ts BETWEEN @p3 AND @p4 ORDER BY ts");
  assert.equal(expand("WHERE id IN (?)", [[]], () => "?").sql, "WHERE id IN (NULL)", "an empty list matches nothing rather than breaking the SQL");
});
