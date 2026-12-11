# AGENTS.md — edhen-erp-front

Textile-manufacturing ERP (Spanish UI): standalone React 19 + TypeScript + Vite 8 SPA. Its
backend is **Google Apps Script + Google Sheets**, not the sibling `edhen-pos-back` Spring app.
`../AGENTS.md` is stale for this folder: it is a normal tracked repo, not mock-only/untracked.

`README.md` is inherited from the POS project and is wrong here (mentions H2, Lucide, backend
folders). Trust `package.json`, `vite.config.ts`, and `src/`.

## Commands (verified)

```powershell
.\run.bat              # npm install if needed, then npm run dev -> :5173
npm run dev
npx tsc -b             # real typecheck; `npx tsc --noEmit` checks nothing (solution-style tsconfig)
npm run build          # tsc -b && vite build (succeeds; warns about a >500 kB chunk)
npm run lint           # always fails today, see below
```

- `npm run lint` fails before linting (exit 2): `eslint.config.js:15` passes
  `reactHooks.configs['recommended-latest']` (legacy array-style `plugins`) into ESLint 10 flat
  config. Verify changes with `npx tsc -b`; fixing lint is a separate change.
- `tsconfig.app.json` is strict beyond default: `noUnusedLocals`, `noUnusedParameters`, and
  `verbatimModuleSyntax` are on, so unused imports/params fail the build and type-only imports
  must use `import type` (or inline `type`) — the codebase follows this. No path aliases; imports
  are relative and may keep the `.tsx` extension (e.g. `./App.tsx`).
- There is no test runner, test script, or test file. CI uses Node 22.
- Push to `main` deploys via `.github/workflows/deploy.yml` (`npm ci` + `npm run build` with the
  `VITE_API_URL` repo variable, copies `index.html` to `404.html`, deploys Pages). `npm run deploy`
  also exists but pushes a `gh-pages` branch; prefer the workflow.
- `.env.development` is tracked on purpose and holds the default GAS URL. `.gitignore` ignores
  `node_modules`, `dist`, `*.local`, `.env`, and `.DS_Store`.

## Architecture / data flow

- `src/main.tsx` mounts `BrowserRouter` with `basename={import.meta.env.BASE_URL}` and
  `ErpStoreProvider`. `src/App.tsx` routes `/resumen`, `/rollos`, `/articulos`, `/carga-capas`,
  `/cortes`, `/talleres`, `/pagos`, `/ajustes`; `/`, `/stock`, and unknown paths redirect to
  `/resumen`.
- Deep links open detail modals via query params: `/articulos?articulo=<id|codigo>`,
  `/carga-capas?encimada=<id|codigo>` (carga-capas = Encimadas), `/talleres?taller=<id|nombre>`,
  and `/pagos?corte=<corteId>` (used from Resumen). `ArticulosPage` search/tela/taller filters
  are client-side; its metric cards derive from the filtered list, not stored.
- Feature code lives in `src/features/<dominio>/{pages,components}`; reusable UI in
  `src/shared/{layout,components}`. There is no features barrel or shared API layer beyond
  `gasClient.ts`.
- Business state lives in `src/data/erpStore.tsx` (`useErpStore`). On boot it reads localStorage
  `edhen_erp_data_v1`, falls back to `src/data/mock.ts` demo data per entity, then asynchronously
  replaces **non-empty** arrays from Sheets.
- Writes are local-first and fire-and-forget: mutations update state then call `postGasAction`
  (batched via `postGasBatch` where available); failures only log. "Sincronizar Sheets" pulls
  `?action=bootstrap` and **overwrites** local state — it never pushes. Manual sync also accepts
  empty arrays, so syncing can clear an entity that is empty in Sheets.
- `refrescarComprasDesdeSheets()` fetches bootstrap but applies only `compras` (no-op when Sheets
  returns none), for refreshing prices/metrajes without a full sync; `sincronizarPreciosEncimada()`
  pushes recalculated prices/metrajes back onto the source `Encimada` via `guardarEncimada`.
- `src/api/client.ts` (axios) is unused dead code. All HTTP is `fetch` in `gasClient.ts`; do not
  add calls to `client.ts`. Writes POST JSON with `Content-Type: text/plain;charset=utf-8` on
  purpose to skip the CORS preflight — keep that convention for new GAS calls.
- GAS URL resolution: localStorage `edhen_erp_gas_url` → `VITE_API_URL` → hardcoded
  `DEFAULT_GAS_URL` in `gasClient.ts`. Ajustes can override it per browser.
- Ajustes backup/restore, "limpiar todo", and "restablecer demo" only change local state +
  localStorage; they do **not** write to Sheets (restore can still trigger the auto-Corte effect
  below). A later sync or reload re-imports Sheet data.
- Fabric/color/model selects are hardcoded from `src/data/mock.ts` (`mockTelas`, `mockColores`,
  `mockModelos`). The Sheets backend has no catalog tabs (only Articulos, Cortes, Encimadas,
  Compras, Talleres, Pagos_Talleres, Proveedores), so adding a tela/color/modelo requires editing
  code. Display-only helpers derive from data instead: `telasUnicas` dedupes telas from records
  for tables/filters, and `colorSwatchClass` maps a color name to a Tailwind swatch class.
- `src/data/mock.ts` is misnamed: besides demo data it also holds the runtime stock logic
  (`stockDesdeCompras`, `usosStockDesdeDatos`, `mockStock`). Look there, not in
  `src/utils/stock.ts`, when changing stock derivation.
- Styling is Tailwind v4 through `@tailwindcss/vite`; global CSS is `src/index.css`
  (`@import "tailwindcss"`). There is no `tailwind.config.js`. UI copy is Spanish; reuse
  `formatARS` for money and `fechaISO`/`toISODate` for dates. Shared TS types live in
  `src/types/index.ts`.
- Shared helpers live in `src/utils/` (`format`, `stock`, `codigos`, `orden`, `talleres`, `telas`,
  `colores`, `export`). `utils/export.ts` powers CSV downloads; `features/articulos/exportArticulosPos.ts`
  and `features/resumen/exportStockPos.ts` build POS-import CSVs. `features/pagos/pagos.utils.ts`
  derives payment balances/estados; `features/articulos/stockRollos.ts` builds roll options and
  falls back to `mockStock` when there are no compras. `features/carga-capas/resumenEncimada.ts`
  draws a remito-style PNG via `<canvas>` (logo + brand header + model blocks listing talles and
  color/prendas + big total, optional model subset) for the share/download modal; it uses Web Share API with a
  download fallback. Branding lives in `marcaLocal.ts` (localStorage `edhen_erp_marca_local`) and is
  editable from `MarcaLocalModal` inside the share modal.

## Google Sheets backend (manual deploy)

- `google-apps-script/Codigo.gs` is the live API. GET: `?action=bootstrap` (all) or per-entity
  `articulos`/`cortes`/`compras`/`pagos`/`talleres`. POST actions: `guardarArticulo`,
  `guardarCorte`, `guardarEncimada`, `guardarCompra`, `guardarPago`, `guardarTaller`,
  `guardarProveedor`, `actualizarEstadoCorte`, `eliminarArticulo`, `eliminarEncimada`,
  `eliminarTaller`, `guardarVarios` (batch; callers fall back to one-by-one if it returns false),
  `migrarProveedores` (renumera IDs viejos `prov-<nombre>` a `prov-N` y actualiza las compras),
  `migrarTodo`. npm never builds or tests it: paste into the Apps Script editor and redeploy the
  Web App after changes.
- `google-apps-script/README.md` documents first-time setup, but its tab list (line 44) is stale:
  `Codigo.gs` creates no `Telas`/`Colores` tabs. The Web App must run as the owner with access
  "Cualquiera" or browser fetches fail.
- Nested objects are persisted as `<field>_json` columns and parsed back on read; IDs are
  stringified so strict `===` comparisons work. `upsertFila` appends missing columns, but keep
  `inicializarHojas()` and the seed script in sync so fresh sheets have the expected schema.
- `CargarDatosReales.gs` and `src/data/datosReales.ts` are seed/import data for the tracked
  root `2026-TEXTIL.xlsx` workbook, not runtime data. `datosReales.ts` is not imported anywhere.

## Non-obvious behavior to preserve

- Stock is never stored; derive it via
  `stockDesdeCompras(compras, usosStockDesdeDatos(encimadas, articulos))`. Lotes are keyed
  `${compra.codigo}-${lote.id}`; usage without a matching lote is applied FIFO by tela/color,
  oldest `compra.fecha` first. `mockStock` is only the demo-data fallback.
- `saveEncimada` regenerates/updates the `Articulo`s linked to that encimada (`encimadaId` +
  `encimadaItemId`) and pushes them to Sheets; deleting an encimada renumbers the rest.
- `erpStore` renumbers `ART-`/`ENC-` codes consecutively on delete/sync
  (`normalizarCodigos` + `renumerarConsecutivos`) and repairs descriptions like
  `Encimada ENC-…`. `addArticulo` creates a matching `Corte` only when the article has a
  `tallerId`; an effect also auto-creates one for an article with `tallerId` but no `corteId`.
  That effect fires after `hidratarDatos` too, so even a "local-only" backup restore can POST
  generated cortes to Sheets. These are deliberate.
- `deletePagoTaller` removes the payment only locally — there is no GAS delete action for pagos.
- Provider IDs must be `prov-N`: new providers use `siguienteId('prov', …)`. Legacy slugs
  (`prov-<nombre>`) are repaired by the `migrarProveedores` action on boot/sync, which also remaps
  `compra.proveedorId`.
- Dates are stored as `YYYY-MM-DD` (`fechaISO`, `toISODate`), not UTC ISO strings. Sheets returns
  full ISO timestamps; `toISOString()` shifts the day and breaks `<input type="date">`.
- Build `base` is `/edhen-erp-front/` (dev is `/`), and CI copies `index.html` to `404.html` for
  SPA deep links. Do not hardcode absolute asset or route paths.
- Sources mix CRLF and LF; match the file you edit instead of normalizing line endings.
- Do not commit `dist/` or local `.env` files; `.env.development` is the checked-in default.
