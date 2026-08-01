# link-forwarder — ARCHIVED

Superseded on 2026-08-01. The forwarder now lives in the `dbms-management` repo and
reads from the central Turso `audience` database instead of Notion.

**Current home:** `/Volumes/GMLDAS/Development/Software/General/dbms-management/workers/forwarder/`
**Design spec:** `docs/superpowers/specs/2026-08-01-link-forwarder-turso-design.md`

Do not deploy from this repo. `worker.js` here queries Notion properties that are no
longer the source of truth, and `Link-app/` plus `Link-forwarder.zip` are older still —
they reference pre-2026 property names and would break every link if deployed.

The old Worker (`link-forwarder`) is deliberately still deployed in Cloudflare as the
rollback target and must not be deleted.
