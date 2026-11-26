# Plan de QA · Wallet Flow · 2026-11-26

Alcance pedido: pantalla blanca al abrir en el teléfono + flujo completo (registro, login por PIN, cuentas, movimientos, transferencias, deudas, suscripciones, ajustes). Entorno: local, base SQLite aislada (`wallet_flow_dev.db`, puerto 5191). Producción: solo lectura anónima con `curl`.

| Fase | Estado | Nota |
|---|---|---|
| 0 Arranque | hecha | Rama `qa/anonymous-2026-11-26`; servidor local con base aislada (`npm run dev:local`). |
| 1 Mapa | hecha | 27 rutas de API (auth, cuentas, movimientos, transferencias, suscripciones, deudas, importación, respaldos, prisma). Sin roles múltiples: un usuario normal y un administrador (el primero que se registra). |
| 2 Matriz de acceso | hecha | Anónimo, usuario A, usuario B (IDOR), no-admin; ver `matriz-roles.md`. |
| 3 Funcional | hecha | Validaciones por API (63 comprobaciones) y flujo real en el navegador a 375 y 320 px. |
| 4 Flujos de punta a punta | hecha | Registro → cuenta → gasto → saldo correcto; transferencia USD→COP; abonos de deuda; importación con ids ajenos. |
| 5 Seguridad | hecha | Auth, sesión, IDOR, mass assignment, CSRF, inyección, cabeceras, límites. |
| 6 Corrección | hecha | Ver `hallazgos.md`. |
| 7 Verificación final | hecha | Sonda 63/63, build de producción OK. |
| 8 Datos de prueba | hecha | Base local borrada al terminar; nada en producción. |
| 9 Reporte | hecha | `reporte-final.md`. |
