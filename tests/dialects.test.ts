// The same historian on a real database server per dialect. Each test runs only when
// its URL is set, and is skipped otherwise; scripts/test-dialects.sh starts all three
// in Docker and sets them.
//
//   I3X_TEST_PG     postgres://user:pass@127.0.0.1:5432/postgres
//   I3X_TEST_MYSQL  mysql://root:pass@127.0.0.1:3306
//   I3X_TEST_MSSQL  mssql://sa:pass@127.0.0.1:1433/master?trustServerCertificate=true

import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import mysql from "mysql2/promise";
import mssql from "mssql";
import { IgnitionSqlHistorian } from "../src/index";
import { EXPECTED, MSSQL_TYPES, MYSQL_TYPES, PG_TYPES, seed } from "./seed";

const PG = process.env.I3X_TEST_PG, MYSQL = process.env.I3X_TEST_MYSQL, MSSQL = process.env.I3X_TEST_MSSQL;
const BOWL = [{ attributeId: "tag:bowl/value", address: "line2/filler/bowl_level" }];

async function check(h: IgnitionSqlHistorian) {
  const pts = await h.read(BOWL, "2026-09-01T00:00:00Z", "2026-10-31T00:00:00Z", 1000);
  assert.deepEqual(pts.map((p) => [p.timestamp, p.value, p.quality]), EXPECTED);
  const capped = await h.read(BOWL, "2026-09-01T00:00:00Z", "2026-10-31T00:00:00Z", 2);
  assert.equal(capped.length, 2, "max points honoured");
}

async function retry<T>(f: () => Promise<T>, tries: number): Promise<T> {
  for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i >= tries) throw e; await new Promise((r) => setTimeout(r, 2000)); } }
}

test("PostgreSQL server", { skip: !PG && "no I3X_TEST_PG", timeout: 120_000 }, async () => {
  const admin = await retry(async () => { const c = new pg.Client(PG!); await c.connect(); return c; }, 30);
  await admin.query("DROP DATABASE IF EXISTS hist"); await admin.query("CREATE DATABASE hist"); await admin.end();
  const u = new URL(PG!); u.pathname = "/hist";
  const c = new pg.Client(u.toString()); await c.connect();
  for (const s of seed(PG_TYPES)) await c.query(s);
  await c.end();
  const h = new IgnitionSqlHistorian("pg-hist", u.toString(), "default", "postgres");
  try { await check(h); } finally { await h.close(); }
});

test("MySQL server", { skip: !MYSQL && "no I3X_TEST_MYSQL", timeout: 120_000 }, async () => {
  const c = await retry(() => mysql.createConnection(MYSQL!), 40);
  await c.query("DROP DATABASE IF EXISTS hist"); await c.query("CREATE DATABASE hist"); await c.query("USE hist");
  for (const s of seed(MYSQL_TYPES)) await c.query(s);
  await c.end();
  const u = new URL(MYSQL!); u.pathname = "/hist";
  const h = new IgnitionSqlHistorian("mysql-hist", u.toString(), "default", "mysql");
  try { await check(h); } finally { await h.close(); }
});

test("SQL Server", { skip: !MSSQL && "no I3X_TEST_MSSQL", timeout: 180_000 }, async () => {
  const u = new URL(MSSQL!);
  const cfg = { server: u.hostname, port: Number(u.port || 1433), user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: "master", options: { trustServerCertificate: true, encrypt: true } };
  const pool = await retry(() => new mssql.ConnectionPool(cfg).connect(), 60);
  await pool.request().query("IF DB_ID('hist') IS NOT NULL BEGIN ALTER DATABASE hist SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE hist; END; CREATE DATABASE hist;");
  await pool.close();
  const hp = await new mssql.ConnectionPool({ ...cfg, database: "hist" }).connect();
  for (const s of seed(MSSQL_TYPES)) await hp.request().query(s);
  await hp.close();
  u.pathname = "/hist";
  const h = new IgnitionSqlHistorian("mssql-hist", u.toString(), "default", "mssql");
  try { await check(h); } finally { await h.close(); }
});
