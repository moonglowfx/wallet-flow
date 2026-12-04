# Reporte final · Wallet Flow v3.2.1 · 2026-12-04

**Veredicto: LISTO PARA DESPLEGAR.** Sin hallazgos abiertos de esta versión.

## Qué se corrigió
- Hoja «Registrar movimiento» desplazada a la izquierda en iPhone (captura de Miguel). Causas: el `input type="date"` nativo de iOS ignora `width:100%` y se salía del contenedor, y `scrollIntoView` de la fila de categorías desplazaba también los contenedores con `overflow:hidden` (la hoja entera). Arreglo: CSS de fecha para iOS, sin `scrollIntoView`, contenedor con `overflow-x:hidden` y `touch-action: pan-y`.
- Categorías rediseñadas: mosaicos de icono (3 columnas bajo 375 px, 4 desde 375), sin desplazamiento horizontal. Plegado: dos filas con las más usadas y la elegida; «Ver todas (+N)» despliega el resto con animación. Radiogroup con flechas, Inicio y Fin.
- Cuenta en tarjetas (nombre y saldo), fecha con atajos Hoy/Ayer, gasto hormiga como interruptor, monto a 28 px (antes la regla global de 16 px lo encogía), coma decimal aceptada, pie con «Guardar gasto/ingreso/cambios» y eliminar como icono en móvil.
- Objetivos táctiles pequeños (lápices de editar, «Ver ruedas», «Ver Bóveda», píldoras de Fijos): área de toque ampliada con `.touch-hit` en pantallas táctiles.

## Cobertura
- Modal a 320, 375, 430 y 1280 px: ancho de contenido = ancho visible, ninguna etiqueta recortada ni partida.
- Las seis pestañas a 320 y 430 px: sin desborde horizontal.
- Alta real de punta a punta: «12,5» → 12.5, cuenta Efectivo, categoría automática, fecha de ayer y gasto hormiga guardados en la API.
- Modo edición: botón eliminar, «Guardar cambios», categoría guardada seleccionada.
- 14 pruebas de lógica OK, build de producción OK, consola sin errores propios.
- No probado: iPhone real (el panel no emula el selector de fecha nativo de iOS). API sin cambios desde v3.2.0 (63/63 el 2026-12-03).

## Residuos
Base local `wallet_flow_dev.db` borrada al terminar. Nada creado en producción.
