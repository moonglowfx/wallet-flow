# Plan de QA · Wallet Flow v3.2.0 · 2026-12-03

Alcance: cambios de v3.2.0.
- Precarga oscura no bloqueante: `index.html`, plugin `nonBlockingCss` de `vite.config.js`, `main.jsx`, `App.jsx`.
- Por mes con carril de cuentas y subpestaña «Por categorías» (ruedas): `MonthlyExpensesView.jsx`, `monthly/CategoryWheels.jsx`, `monthly/monthUtils.js`.
- Autocategoría y memoria de conceptos: `data/autoCategorize.js`, `data/categories.js`, `TransactionModal.jsx`.

Entorno: preview `wallet-flow` (puerto 5191) con base local aislada `wallet_flow_dev.db` (`scripts/dev-local.mjs`), usuario `qadev` con 3 cuentas y 72 movimientos `qa-*`. Producción: solo lecturas anónimas tras el despliegue.

Casos:
1. Precarga: build real servido por `scripts/static-slow.mjs` con CSS retrasado 3 s y muestreo cada 100 ms (`?probe`): nunca blanco, precarga visible hasta montar, también con la pestaña oculta.
2. Carril de cuentas: importes «gastado» = API al céntimo; selección persiste; cuenta elegida visible en móvil.
3. Ruedas: suma de leyenda = total, porcentajes = 100, máximo 7 + «Otras categorías», transferencias excluidas, detalle con foco, Escape y retorno de foco.
4. Autocategoría: historial > palabras aprendidas > reglas; sin falsos positivos cortos; modo edición no cambia la categoría; la sincronización en segundo plano no resetea el formulario; sugerencias rellenan cuenta, moneda y monto.
5. Seguridad: título con HTML inerte; sonda de API de 63 comprobaciones; `npm audit`.
6. Responsive: 320, 375, 768, 1024, 1280, 1920 px sin desborde horizontal.
