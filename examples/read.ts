// Read one tag's history from an Ignition SQL historian and print it as i3X VQTs.
//
//   HISTORIAN_URL=postgres://reader:…@historian-db:5432/ignition \
//   TAG=line2/filler/bowl_level npx tsx examples/read.ts
//
// DIALECT=mysql (mysql://…) or DIALECT=mssql (mssql://user:pass@host:1433/db) for the others.

import { IgnitionSqlHistorian, type HistorianDialect } from "../src/index";

const h = new IgnitionSqlHistorian("plant-historian", process.env.HISTORIAN_URL!, process.env.PROVIDER ?? "default",
  (process.env.DIALECT ?? "postgres") as HistorianDialect);
try {
  const to = new Date(), from = new Date(to.getTime() - 24 * 3600_000);
  const points = await h.read([{ attributeId: "bowl-level", address: process.env.TAG ?? "line2/filler/bowl_level" }],
    from.toISOString(), to.toISOString(), 1000);
  for (const p of points) console.log(p.timestamp, p.value, p.quality);
} finally {
  await h.close();
}
