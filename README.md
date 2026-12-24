# Data Mapping Studio

A local source-to-target mapping application with project membership, versioned definitions, workflow review, synthetic test data, and workbook exchange. Start on the Dashboard page. The sidebar opens the other 14 modules.

## Run locally

Use Node 26.15.1 or a compatible Node runtime with built-in SQLite. In a new copy run `npm install` first. From the project directory run

```sh
npm run build
npm run seed
npm run dev
```

Open [Data Mapping Studio](http://127.0.0.1:4317/dashboard). If the service cannot start, [Dashboard.html](Dashboard.html) opens a synthetic demo with browser-local object editing. Regenerate it with `node offline.js`. On macOS you can also open **Start Studio.command** in Finder after dependencies have been installed. Stop with Control-C. The server applies migration.sql and seeds an empty database on startup. Subsequent startups keep existing records. The build copies checked server modules and static assets into dist/. Run from the project root with `node dist/server.js` or change into dist/ for its own separate data directory. `npm start` runs the source tree without the optional .env file.

On first startup the five development accounts use a random password saved to `data/studio.db.demo-password` with owner-only permissions. For Compose, retrieve it with `docker compose exec studio cat data/studio.db.demo-password`. Alternatively set DEMO_PASSWORD before initializing the database. Existing accounts keep their passwords. The administrator password is overridden if ADMIN_PASSWORD is set before initialization.

| Username | Role | Access |
|---|---|---|
| admin | Administrator | All projects, users, metadata, editing and independent review |
| architect | Data Architect | Create and manage projects and schemas, edit mappings |
| analyst | Data Analyst | Edit mappings, rules, lookup data and test records |
| reviewer | Reviewer | Comment, review, return, reject, approve and publish |
| viewer | Viewer | Approved or published versions and reports, project metadata |

## Package and test

```sh
npm run typecheck
npm test
npm run perf
npm run samples
npx playwright install chromium
npm run e2e
docker compose up --build
```

For an existing Chrome installation, use `CHROME_CHANNEL=chrome npm run e2e` instead of installing Chromium. Browser tests start a separate ephemeral in-memory service. The performance test uses SQLite in memory. Compose provides a development instance bound to loopback with a named volume. The first Docker build needs access to the Node image and npm registry.

## Architecture

The server uses Node HTTP, SQLite in WAL mode, Node crypto scrypt, cookie sessions, prepared statements and transactions. A browser ES module renders accessible HTML controls, SVG connections, Lucide icons and CSS. The same restricted expression parser is imported by the frontend and backend. JSZip and xml-js handle Open XML workbooks. pdf-lib writes PDF reports. The test harness uses node:test and Playwright. The production build emits unbundled JavaScript modules. TypeScript checks JavaScript with JSDoc and non-strict compiler settings.

This is an offline-compatible implementation. The requested Next.js, React, TypeScript source, Tailwind, shadcn, TanStack, React Flow, Recharts, Prisma, PostgreSQL service, Auth.js, Zod, ExcelJS and Vitest stack was unavailable in the build environment. SQL output targets PostgreSQL. It is never executed.

## Documentation

- [User and administrator guides](GUIDE.md)
- [API and database diagram](ARCHITECTURE.md)
- [Acceptance results, performance and known limitations](CHECKLIST.md)
- [Source CSV](samples/Source.csv) and [Excel](samples/Source.xlsx)
- [Target CSV](samples/Target.csv) and [Excel](samples/Target.xlsx)
- [Customer mapping workbook](samples/Customer-Mapping.xlsx)
- [Synthetic customer records](samples/customers.json)

Use synthetic data only. This build is intended for local evaluation. Review the limits in CHECKLIST.md before considering deployment.
