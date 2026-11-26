# Matriz de acceso · Wallet Flow

Obtenida con `scripts/probe.mjs` (API viva, base local). El modelo no tiene roles intermedios: sesión por cookie firmada, un usuario solo ve lo suyo, y `isAdmin` (el primer usuario registrado) habilita los respaldos.

| Recurso / acción | Anónimo | Usuario A (dueño) | Usuario B (ajeno) | No-admin | Admin |
|---|---|---|---|---|---|
| 27 rutas protegidas | 401 | permitido | 404/400 en ids de A | n/a | permitido |
| Leer `/state` | 401 | solo lo suyo | solo lo suyo (sin datos de A) | solo lo suyo | solo lo suyo |
| Editar / borrar cuenta, movimiento, suscripción, deuda de A | 401 | permitido | 404, sin efecto | 404, sin efecto | 404 (solo lo suyo) |
| Crear movimiento o transferir usando cuentas de A | 401 | permitido | 400/404, sin efecto | 400/404 | 400/404 |
| Crear cuenta con el id de otra | 401 | 409 | 409 | 409 | 409 |
| Importar con ids de otro usuario | 401 | ids nuevos | ids nuevos, sin pisar | ids nuevos | ids nuevos |
| `PUT /users/me` con `isAdmin`, `id`, `pinHash` | 401 | ignorado | ignorado | ignorado | ignorado |
| `POST /database/backup`, `/restore`, `GET /snapshot/latest` | 401 | 403 | 403 | 403 | permitido |
| `GET /database/info` (campo `clientUrl`) | 401 | oculto | oculto | oculto | visible |
| Cookie de sesión tras logout | n/a | revocada (401) | revocada | revocada | revocada |
| Cambiar PIN | 401 | cierra las demás sesiones | idem | idem | idem |

Resultado: sin fugas ni escaladas abiertas tras las correcciones. Sesiones: token manipulado, caducado, vacío o con `x-user-id` falso, todos sin efecto.
