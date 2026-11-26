# Reporte final · Wallet Flow v3.1.2 · 2026-11-26

**Veredicto: LISTO CON RESERVAS.** Sin hallazgos Críticos ni Altos abiertos. Reservas: tres decisiones tuyas (WF-09, WF-11, WF-13) y cabeceras de seguridad sin añadir (WF-12).

## Resumen
- La pantalla blanca era el arranque del iPhone instalado (sin imagen de arranque, el sistema pinta blanco). Ahora hay 12 pantallas oscuras con el logo, `color-scheme: dark`, un vigilante con botón «Reintentar» y una pantalla de error con salida en lugar del blanco permanente.
- Seguridad de la API sólida: IDOR, escalada, sesión, bloqueo de PIN y límites pasan; se cerraron la cookie viva tras logout, los montos sin tope, las fechas imposibles y otros cuatro puntos menores.
- Flujo real en navegador a 375 y 320 px: registro, cuenta, gasto (saldo 1500,50 → 1475,10), las seis pestañas sin desborde ni errores propios.

## Hallazgos
Ver `hallazgos.md` (13 entradas; 8 corregidas, 3 requieren decisión, 2 abiertas menores). Commits en la rama `qa/anonymous-2026-11-26`: `fix(arranque)` y `fix(seguridad)`.

## Matriz de acceso
Ver `matriz-roles.md`. Sin fugas abiertas.

## Cobertura
- Probado: 63 comprobaciones de API (`scripts/probe.mjs`), flujo de registro, cuenta y movimiento en el navegador, desborde a 375 y 320 px en las seis pestañas, vigilante de arranque simulando un script caído, `ErrorBoundary` con una caché dañada, build de producción, `npm audit`, cabeceras.
- No probado: la pantalla de arranque en un iPhone real (el navegador integrado no emula la imagen de arranque de iOS: se verificó que los PNG existen, miden lo correcto y que el HTML los enlaza), Android instalado, importación/exportación de Excel con archivos reales, Turso en producción, transferencias y deudas desde la interfaz (sí por API), 768/1280/1920 px, lectores de pantalla.
- Producción: solo lecturas anónimas. Los cambios no están desplegados.

## Riesgos de seguridad restantes
- WF-13 `xlsx`: ver arriba.
- WF-12: añadir CSP, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy` en `vercel.json`.
- WF-11: cualquiera puede bloquear temporalmente un usuario si conoce su nombre.
- Los tokens emitidos antes de este cambio no se pueden revocar al cerrar sesión; caducan solos (máx. 30 días).
- Cuentas ya existentes en producción: el aviso de «primer usuario = admin» depende de la base real; conviene comprobar quién tiene `isAdmin`.

## Residuos de datos de prueba
Ninguno: base local `wallet_flow_dev.db` borrada; nada creado en producción.

## Compuertas pendientes (decides tú)
1. `git push` de la rama y despliegue a Vercel (sin esto, el teléfono sigue viendo la versión anterior).
2. WF-09: ¿borrar una cuenta con movimientos se bloquea, se borra en cascada o se permite?
3. WF-13: ¿migrar `xlsx` al build corregido del CDN de SheetJS?
4. WF-12: ¿añado las cabeceras de seguridad en `vercel.json`?
