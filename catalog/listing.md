# CESMII Smart Manufacturing Catalog — listing sheet

Fields follow what the Catalog shows on every entry (catalog.cesmii.net): name, vendor, description,
tags, SM imperative, category, asset link, vendor website, images. Image URLs below assume the repo is
public at the asset link; Jonathan links them from there.

| Field | Value |
|---|---|
| Name | Ignition SQL Historian → i3X History Adapter |
| Vendor | CivOps |
| Vendor website | https://civops.io |
| SM imperative | i3X |
| Category | Open Source |
| License | MIT |
| Asset link | https://github.com/Civops-Platform/i3x-ignition-historian |
| Tags | #Historian #Ignition #PostgreSQL #MySQL #SQLServer #History #OpenSource |
| Hero image | `catalog/hero-1600x900.png` → https://raw.githubusercontent.com/Civops-Platform/i3x-ignition-historian/main/catalog/hero-1600x900.png |
| Image source | `catalog/src/hero.html` (rendered by `catalog/render.sh`, headless Chrome at 1600×900) |
| Vendor logo | `catalog/civops-logo-light.png` (light backgrounds), `catalog/civops-logo-dark.png` (dark), 800×192; SVG sources in `catalog/src/` |

## Description (short — the line under the title)

Answers i3X history reads straight from the tables Ignition's SQL historian already writes, on PostgreSQL, MySQL or SQL Server, so nobody has to copy years of tag history into another database first.

## Description (long)

Ignition's historian layout is sensible once you have lived with it for a while. Data goes into one table per period, the partitions table says which is which, and a tag that is retired and re-created gets a new id while its old history stays under the old one. A query that only looks up the current id quietly loses everything before the re-creation, and it looks fine until someone asks about last quarter.

The adapter finds every id a tag path has had on the given provider, retired ones included, and matches paths without regard to case. It reads only the partitions that overlap the requested window, returns the points in time order with a cap on how many, and maps the dataintegrity code to i3X quality: 192 and up is Good, 64 to 191 is Uncertain, below 64 is Bad. Partition names are checked as plain identifiers before they go into any SQL.

A historian that cannot answer fails the request. It does not return an empty series, because an empty series reads like a quiet shift, and nobody should be planning around a quiet shift that never happened.

TypeScript on Node 22, MIT licensed. It has been run against PostgreSQL 16, MySQL 8.4 and SQL Server 2022 with synthetic data, and npm test runs on PGlite (Postgres compiled to WebAssembly), so the basic suite needs no database server at all.
