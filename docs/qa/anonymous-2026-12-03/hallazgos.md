# Hallazgos · Wallet Flow v3.2.0 · 2026-12-03

Escala: Crítico · Alto · Medio · Bajo · Info. Rama `qa/anonymous-2026-12-03`.

| ID | Sev. | Área | Hallazgo | Estado |
|----|------|------|----------|--------|
| H-01 | Medio | Precarga | Con la pestaña o la app en segundo plano, `requestAnimationFrame` no corre: React no montaba y el vigilante mostraba «tardando… Reintentar» aunque todo hubiera cargado. | Corregido (`38e8aa7`): `setTimeout` en `main.jsx` y `App.jsx`. Re-sondeado con la pestaña oculta: precarga oscura desde la primera muestra, sin blanco, React monta al llegar el CSS. |
| H-02 | Bajo | Por categorías | Al cerrar el detalle de una categoría el foco caía en `body` (teclado/lector perdían el sitio). Además el efecto del detalle dependía de `onClose` en línea y se re-ejecutaba en cada render del padre, devolviendo el foco al botón Cerrar. | Corregido: efecto solo al montar, `onClose` por ref, foco devuelto a la tarjeta que lo abrió salvo que otro diálogo (editar) ya lo tenga. Verificado: foco vuelve a «Mascotas», `overflow` restaurado. |
| H-03 | Bajo | Por mes | Con una cuenta guardada al final del carril (p. ej. Efectivo), a 320 px la cuenta elegida quedaba fuera de vista: `scrollIntoView` suave se cancelaba durante la animación de entrada y además podía mover la página. | Corregido: se desplaza solo el carril (`scrollTo`), instantáneo al montar y suave al cambiar. Verificado: Efectivo visible (140–308 px de 320). |
| H-04 | Info | Dependencias | `ws` 8.22.1 (vía `@libsql/client`) con aviso alto de DoS. | Corregido: `npm audit fix` → `ws` 8.23.1 (solo lockfile). |
| H-05 | Alto (previo) | Dependencias | `xlsx` sigue con prototype pollution y ReDoS; npm no publica parche. Ya estaba en WF-13 del 26-nov. | Abierto, decisión tuya (migrar al build de SheetJS del CDN). No es de esta versión. |
| H-06 | Info | Modal | Al abrir un movimiento en modo edición el foco queda en `body`, no dentro del modal. | Abierto menor (comportamiento previo a v3.2.0). |
| H-07 | Info | Datos | Borrar una cuenta con movimientos deja movimientos huérfanos (sonda I9). | Decisión de producto pendiente desde WF-09. |
