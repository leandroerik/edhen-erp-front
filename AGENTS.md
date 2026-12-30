# AGENTS.md (edhen-erp-front)

Standalone React/TS/Vite SPA (Spanish UI, textile ERP). Backend is **Google Apps Script + Google Sheets**, not sibling `edhen-pos-back`. `README.md` (POS/Java docs) and `../AGENTS.md` are stale; trust `package.json`, `vite.config.ts`, `src/`, and CI/workflow files. No other repo instruction files (`CLAUDE.md`/Cursor/Copilot rules) exist.

## Commands (verified)

```powershell
.\run.bat              # npm install if node_modules missing, then npm run dev (http://localhost:5173)
npm run dev
npx tsc -b             # real typecheck (tsc --noEmit does nothing with this solution-style tsconfig)
npm run build          # tsc -b && vite build
npm run lint           # currently broken (see note); use npx tsc -b to verify TS changes
npm run deploy         # builds and pushes gh-pages; prefer CI deploy below
```

- `npm run lint` fails before linting: `eslint.config.js` feeds `reactHooks.configs['recommended-latest']` (legacy array-style plugins) into ESLint 10 flat config. Fixing lint is separate work.
- No test runner/script/files; there is no single-test command.
- TS (`tsconfig.app.json`): strict + `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`. Unused imports/params fail build; use `import type` / inline `type`. No path aliases; relative imports may include `.tsx` (e.g. `./App.tsx`). CRLF/LF mixed in tree - match the file you edit.
- CI: push to `main` runs `.github/workflows/deploy.yml` (Node 22, `npm ci`, `npm run build` with repo var `VITE_API_URL`, copies `index.html` -> `404.html`, deploys Pages). Prefer this over `npm run deploy`.
- Env: `.env.development` is tracked (default GAS URL). Don't commit `dist/` or local `.env`.

## Architecture (high signal)

- Entry: `src/main.tsx` wraps `BrowserRouter` (`basename={import.meta.env.BASE_URL}`) + `ErpStoreProvider`. Routes in `src/App.tsx`: `/resumen`, `/rollos`, `/articulos`, `/carga-capas`, `/cortes`, `/talleres`, `/pagos`, `/ajustes`; `/`, `/stock`, `*` -> `/resumen`.
- Deep links (query params): `/articulos?articulo=<id|codigo>`, `/carga-capas?encimada=<id|codigo>`, `/talleres?taller=<id|nombre>`, `/pagos?corte=<corteId>`. `ArticulosPage` filters are client-side; metric cards derive from filtered list.
- Layout: `src/features/<dominio>/{pages,components}`, shared UI in `src/shared/{layout,components}`. No feature barrel/shared API layer beyond `gasClient.ts`.
- State/data: `src/data/erpStore.tsx` (`useErpStore`). Boot: localStorage `edhen_erp_data_v1` -> demo fallback in `src/data/mock.ts` (per entity) -> async bootstrap hydrates only **non-empty** arrays. Writes are local-first + fire-and-forget via `postGasAction` (`postGasBatch` when available); failures only log.
- Sync behavior: "Sincronizar Sheets" (`?action=bootstrap`) **overwrites local state** for any present array (can clear entities) and also pushes side effects: provider-ID migration + ART/ENC code renumbering fixes. `refrescarComprasDesdeSheets()` updates only `compras` when Sheets returns non-empty; `sincronizarPreciosEncimada()` pushes recalced precios/metrajes to source Encimada.
- HTTP: `src/api/client.ts` is unused dead code (axios dep present but not used by app). All real requests use `fetch` in `src/api/gasClient.ts`. POST uses `Content-Type: text/plain;charset=utf-8` to avoid CORS preflight - keep for new GAS calls.
- GAS URL resolution: localStorage `edhen_erp_gas_url` -> `VITE_API_URL` -> hardcoded `DEFAULT_GAS_URL` in `gasClient.ts` (Ajustes can override per browser).
- Ajustes backup/restore/limpiar/restablecer demo affect local state + localStorage only (no Sheets writes). Restore may trigger auto-Corte effects; later sync/reload reimports.
- Fabric/color/model selects hardcoded in `src/data/mock.ts` (`mockTelas`, `mockColores`, `mockModelos`) - Sheets has no catalog tabs. `telasUnicas` dedupes display lists; `colorSwatchClass` maps color name -> Tailwind swatch.
- Stock logic: `src/data/mock.ts` holds `stockDesdeCompras`, `usosStockDesdeDatos`, `mockStock` (demo fallback). `src/utils/stock.ts` holds stock-level/UI helpers (`getStockInfo`, rollo formatting), not derivation.
- Styling: Tailwind v4 via `@tailwindcss/vite`, global `src/index.css` (`@import "tailwindcss"`), no `tailwind.config.js`. UI Spanish; use `formatARS`, `fechaISO`/`toISODate`. Types in `src/types/index.ts`.
- Non-obvious helper locations: `features/pagos/pagos.utils.ts` (payment balances/estados), `features/articulos/stockRollos.ts` (rollo options, falls back to `mockStock` when no compras), `features/articulos/exportArticulosPos.ts` + `features/resumen/exportStockPos.ts` (POS-import CSVs), `features/carga-capas/resumenEncimada.ts` (canvas remito PNG, Web Share API with download fallback), `features/carga-capas/marcaLocal.ts` (localStorage `edhen_erp_marca_local`, edited from `MarcaLocalModal`).

## Google Sheets / GAS (manual)

- Live API: `google-apps-script/Codigo.gs`. GET `?action=bootstrap` or per-entity (`articulos|cortes|compras|pagos|talleres`). POST actions include `guardarArticulo|guardarCorte|guardarEncimada|guardarCompra|guardarPago|guardarTaller|guardarProveedor|actualizarEstadoCorte|eliminarArticulo|eliminarEncimada|eliminarTaller|guardarVarios` (batch; callers fall back if false), `migrarProveedores`, `migrarTodo`. No npm build/test for GAS - edit in Apps Script and redeploy Web App (must run as owner, access "Cualquiera").
- `google-apps-script/README.md` tab/setup notes are partially stale (e.g. tab list) - verify against `Codigo.gs`.
- Nested objects stored as `<field>_json`; IDs stringified. Keep `inicializarHojas()`/seeds in sync when schema changes. `CargarDatosReales.gs` and `src/data/datosReales.ts` are seed/import for root `2026-TEXTIL.xlsx` (not runtime; `datosReales.ts` not imported).

## Non-obvious invariants (preserve)

- Stock derived only: `stockDesdeCompras(compras, usosStockDesdeDatos(encimadas, articulos))`. Lote key `${compra.codigo}-${lote.id}`; unmatched usage applied FIFO by oldest `compra.fecha`. `mockStock` only for demo.
- `saveEncimada` regenerates/updates linked `Articulo` rows (`encimadaId`/`encimadaItemId`) and pushes to Sheets; deleting an encimada renumbers the rest.
- `erpStore` renumbers `ART-`/`ENC-` on delete/sync (`normalizarCodigos`/`renumerarConsecutivos`) and repairs descriptions like `Encimada ENC-...`. `addArticulo` creates a Corte only if it has `tallerId`; an effect also auto-creates one when article has `tallerId` but no `corteId` (runs after hydrate, so restore can POST generated cortes). Deliberate.
- `deletePagoTaller` POSTs `eliminarPago` to GAS; `updatePagoTaller` reuses `guardarPago` (upsert). Requires redeploying `Codigo.gs` for delete to persist in Sheets.
- Provider IDs `prov-N` (`siguienteId('prov',...)`); legacy `prov-<nombre>` repaired by `migrarProveedores` (remaps compras).
- Dates are `YYYY-MM-DD` via `fechaISO`/`toISODate`; Sheets ISO timestamps can break `<input type="date">` if mishandled.
- Build base `/edhen-erp-front/` (dev `/`), CI writes `404.html` for SPA routes - do not hardcode absolute asset/route paths.
