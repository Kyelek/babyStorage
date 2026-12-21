---
description: Arrancar el servidor y la base de datos local
disable-model-invocation: true
---

Arranca el backend local.

1. Si http://localhost:8080/health ya responde, dilo y no arranques otro.
2. Ejecuta `./startbbdd.cmd` desde la raíz del repo en segundo plano.
3. Espera a que http://localhost:8080/health/db responda `{"status":"ok","database":"up"}` y da esa dirección.

Para pararlo, detén la tarea. Con Docker, `docker compose stop db`. Sin Docker, cierra su PostgreSQL con `pg_ctl stop -D backend/.local-db` (el `pg_ctl` está en la carpeta `embedded-pg` de los temporales), porque puede quedarse abierto.
