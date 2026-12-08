# Ignition SQL historian → i3X history adapter

Answers [CESMII i3X](https://www.cesmii.org/) history reads (`POST /objects/history`) straight from the tables Ignition's SQL historian already writes, on **PostgreSQL**, **MySQL / MariaDB** or **Microsoft SQL Server**. The i3X server keeps no copy of the history.

![Ignition historian to i3X](catalog/hero-1600x900.png)

## What it reads

```
sqlth_drv         (id, name, provider)                one row per gateway/provider
sqlth_scinfo      (id, scname, drvid)                 scan classes
sqlth_te          (id, tagpath, scid, datatype, created, retired)
sqlth_partitions  (pname, drvid, start_time, end_time)
sqlt_data_*       (tagid, intvalue, floatvalue, stringvalue, datevalue, dataintegrity, t_stamp)
```

- Every tag id a path has had on the provider, **retired ones included**, so history from before a tag was re-created is not lost. Paths match case-insensitively.
- Only the partitions that overlap the requested window are read; points come back in time order, capped at `maxPoints`.
- `dataintegrity` → i3X quality: 192 and up **Good**, 64–191 **Uncertain**, below 64 **Bad**, missing **Uncertain**.
- Partition names are checked as plain SQL identifiers before use; anything else is refused.
- A historian that cannot answer makes `read()` reject. So does a tag path the historian does not hold on that provider: that is a configuration error. It never returns an empty series, which a client would read as "nothing happened".

Use a database login that can only `SELECT` the historian tables.

## Use

Requires Node 22 or later. The package ships TypeScript source; run it with `tsx` or your own build.

```ts
import { IgnitionSqlHistorian } from "./src/index";

const h = new IgnitionSqlHistorian("plant-historian", process.env.HISTORIAN_URL!, "default", "postgres");
const points = await h.read(
  [{ attributeId: "line2/filler/bowl-level", address: "line2/filler/bowl_level" }],
  "2026-09-01T00:00:00Z", "2026-10-31T00:00:00Z", 1000);
// [{ attributeId, value: 41.5, quality: "Good", timestamp: "2026-09-10T08:00:00.000Z" }, …]
await h.close();
```

| Dialect | URL |
|---|---|
| `postgres` | `postgres://user:pass@host:5432/db` |
| `mysql` | `mysql://user:pass@host:3306/db` |
| `mssql` | `mssql://user:pass@host:1433/db` (add `?trustServerCertificate=true` for a self-signed certificate, `?encrypt=false` to turn TLS off) |

`provider` is the historian provider name in `sqlth_drv` (Ignition's default is `default`). A host that already manages its own Postgres connection can pass `postgresClient(pool)` instead of a URL. `examples/read.ts` reads one tag from the last 24 hours.

## Test

```bash
npm test                     # runs the adapter's SQL on PGlite (Postgres in WebAssembly): no server needed
bash scripts/test-dialects.sh  # real PostgreSQL 16, MySQL 8.4 and SQL Server 2022 in Docker, then removed
```

The SQL Server image is x86-64 only; on an ARM host without emulation that one test is skipped. All test data is synthetic: two monthly partitions, a retired and re-created tag, a neighbouring tag and a second provider that must not leak in.

## License

MIT. See [LICENSE](LICENSE). From [CivOps](https://civops.io).

## Related i3X work

The other open-source i3X pieces from the same author, with their CESMII Smart Manufacturing Catalog listings: [https://ryancahalane.com/applications#i3x](https://ryancahalane.com/applications#i3x)
