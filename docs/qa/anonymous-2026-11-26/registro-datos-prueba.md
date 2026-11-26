# Registro de datos de prueba

Todo se creó en la base local aislada `wallet_flow_dev.db` (puerto 5191), con prefijo `ZZ-QA-` o `zzqa`: usuarios de sonda (`zzqa*`), un usuario de interfaz (`zzqa-ui1`), cuentas, movimientos, suscripciones y deudas `ZZ-QA-*`.

Limpieza: el archivo `wallet_flow_dev.db` se eliminó al terminar. Producción (`wallet-flow-olive.vercel.app`): solo lecturas anónimas (`GET /` y dos `GET` de API sin sesión); no se creó ningún dato. Residuos: ninguno.
