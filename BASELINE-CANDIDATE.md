# Candidato de baseline PostgreSQL: bloqueado, para revisión

Estado: **referencia experimental ejecutada hasta 0020; no es equivalencia histórica certificada**. La referencia vive en la base aislada `baseline_candidate_20261031` del contenedor descartable autorizado; la copia histórica hasta 0017 vive en `experiments/baseline-reference/` y no modifica el historial original. No es una estrategia de actualización de bases existentes. El runner permite preflight y reproducción explícita en una base vacía de disposable/preview/desarrollo; un entrypoint manual separado permite una ejecución Production explícitamente confirmada, como se registra en la actualización del 2026-12-05.

## Actualización 2026-12-30: migración 0022

`0022_order_contact` agrega a `orders` cinco columnas opcionales con los datos escritos en cada compra: `contact_first_name`, `contact_last_name`, `contact_email`, `contact_phone` y `shipping_address`. El baseline completo pasa a tener 23 filas y timestamp final `1798635940005`. `apply` actualiza solo una base que coincida exactamente con la versión anterior (22 filas, timestamp `1798488518183`). La migración debe aplicarse en Production antes de publicar el código que usa las columnas.

## Actualización 2026-12-28: migración 0021

`0021_order_payment_method` agrega la columna opcional `orders.payment_method`. El baseline completo pasa a tener 22 filas y timestamp final `1798488518183`; las menciones a 21 filas más abajo describen la versión anterior. `apply` ahora también actualiza una base que coincida exactamente con esa versión anterior (21 filas, timestamp `1792497100143`, mismas tablas) aplicando solo lo pendiente; cualquier otra base no vacía se sigue rechazando. `preflight` la informa como `previous-baseline-eligible-for-upgrade`. Probado en PostgreSQL 16 con una copia de la base local y con una base vacía. La migración debe aplicarse en Production antes de publicar el código que usa la columna.

## Runner reutilizable experimental (requiere revisión explícita)

### Bootstrap automático solo para Vercel Preview

`npm run build` ejecuta `prebuild`, que llama `scripts/baseline-preview.ts`. El wrapper no hace nada salvo que `VERCEL_ENV=preview` **y** `BASELINE_PREVIEW_APPLY=1`. Para habilitarlo, configurar `BASELINE_PREVIEW_APPLY=1` únicamente en el scope **Preview** de Vercel. No crear ni configurar esta variable en Production. El único origen de conexión es `POSTGRES_URL_NON_POOLING`; no hay fallback a `POSTGRES_URL`, `DATABASE_URL` ni otra variable. El wrapper deriva host/database/user de esa URL y arma la confirmación exacta internamente. Desarrollo, local y Production salen sin conexión ni escrituras.

La primera aplicación exige PostgreSQL 16/18 y una base con `public` vacío, ningún schema de aplicación y sin `drizzle.__drizzle_migrations`; solo se toleran objetos del schema Neon `neon_auth`. Un baseline completo conocido (21 filas, timestamp `1792497100143` y ambas tablas de pago) es no-op. Cualquier otro estado no vacío, parcial o con drift falla cerrado. El baseline es experimental y no certifica equivalencia histórica.

`scripts/baseline-runner.ts` dispone de dos modos: preflight de solo lectura y apply fail-closed. El hook `prebuild` llama a `scripts/baseline-preview.ts`, que solo ejecuta apply cuando `VERCEL_ENV=preview` y `BASELINE_PREVIEW_APPLY=1`; obtiene la conexión únicamente desde `POSTGRES_URL_NON_POOLING`. La variable de activación debe existir solo en Preview, nunca en Production. El runner CLI nunca usa `POSTGRES_URL`, `DATABASE_URL` ni una URL de fallback. Neon puede ser el proveedor subyacente; valida host directo y fuerza SSL remoto.

Variables requeridas (solo nombres; no guardar valores en este documento):

- `BASELINE_DATABASE_URL`: URL PostgreSQL completa para ejecutar el runner CLI manualmente en un destino autorizado. No se configura en Vercel.
- `POSTGRES_URL_NON_POOLING`: usada por el hook automático solo en Preview; provista por la integración Neon de Vercel.
- `BASELINE_PREVIEW_APPLY=1`: bandera explícita para activar baseline automática en Preview; nunca añadirla a Production.
- `VERCEL_ENV`: el runner general requiere `preview`/`development` coincidente; para `disposable`, la URL debe apuntar estrictamente a loopback local. `VERCEL_ENV=production` se rechaza en el runner general. El entrypoint `scripts/baseline-production.ts` aplica validaciones y confirmaciones adicionales y es el único camino manual habilitado para Production.

Ejecutar desde cualquier directorio con `npx tsx` (no se agrega ni modifica ningún script de package.json):

```sh
npx tsx /ruta/absoluta/al/proyecto/scripts/baseline-runner.ts \
  --mode preflight \
  --expected-host '<host exacto de BASELINE_DATABASE_URL>' \
  --expected-database '<nombre exacto de base>' \
  --expected-user '<usuario exacto de base>' \
   --target-environment disposable
```

El ejemplo usa la base local descartable. El modo `preflight` es de solo lectura: comprueba identidad de host (comparando la URL), base y usuario, versión PostgreSQL, schemas/relations y metadata de Drizzle. No crea esquemas ni ejecuta migraciones. El runner acepta majors 16 y 18; la repetibilidad se probó en PostgreSQL 16.14 y el bootstrap en Neon Preview PostgreSQL 18.6. `neon_auth` se reconoce como schema gestionado de Neon y se conserva sin cambios; el app-schema en `public` y la metadata Drizzle igual deben estar vacíos para `apply`. Para Vercel Preview/Development, usar `--target-environment preview` (o `development`) y ejecutar con `VERCEL_ENV` coincidente; la URL debe ser el endpoint directo, no el pooler. El runner general no se usa contra Production.

Solo después de revisar el destino, el preflight y este documento, una persona debe autorizar por separado la aplicación en una base vacía disposable local o Vercel Preview/Development. El comando de escritura requiere confirmación exacta del nombre de base:

```sh
npx tsx /ruta/absoluta/al/proyecto/scripts/baseline-runner.ts \
  --mode apply \
  --expected-host '<host exacto de BASELINE_DATABASE_URL>' \
  --expected-database '<nombre exacto de base>' \
  --expected-user '<usuario exacto de base>' \
   --target-environment disposable \
  --confirm-database '<nombre exacto de base>'
```

`apply` adquiere un advisory lock de sesión antes de inspeccionar el estado, retiene la misma conexión (pool de una conexión) durante la comprobación y las dos llamadas al migrador, primero `experiments/baseline-reference/migrations` (corregidas `0000`–`0017`) y luego `src/drizzle/migrations` (journal `0000`–`0020`, aplicando solo las pendientes). Las rutas se resuelven desde el archivo del runner, no desde el directorio actual. Verifica al final 21 entradas, timestamp final `1792497100143` y tablas `public.order_payments` y `public.payment_exceptions`. La conexión se cierra incluso ante error; los mensajes no imprimen URL ni credenciales.

### Entry point manual Production (no automatizar)

`scripts/baseline-production.ts` es el único camino Production. Exige `VERCEL_ENV=production`, la conexión directa `POSTGRES_URL_NON_POOLING` coincidente con `PGHOST_UNPOOLED`, `PGDATABASE=neondb`, `PGUSER=neondb_owner`, `--confirm-production tienda_nube/main/neondb` y, para `apply`, `BASELINE_PRODUCTION_APPLY=1` más `--confirm-database neondb`. Primero debe ejecutarse `preflight` y revisar su resultado. Nunca agregar `BASELINE_PRODUCTION_APPLY` a la configuración persistente de Vercel ni conectar esta ruta a `prebuild`.

El runner es un guardarraíl operativo, no una certificación de equivalencia y no actualiza bases existentes. Revisar el destino y obtener aprobación explícita antes de cada ejecución de `apply`; nunca ejecutar `apply` como parte de despliegue automático. Mantener las dos correcciones históricas descritas en el manifiesto bajo revisión y no alterar el journal ni migraciones originales.

## Evidencia y bloqueos

- El journal `src/drizzle/migrations/meta/_journal.json` enumera `0000`–`0020`. Los archivos `0018`–`0020` y el journal tienen cambios de trabajo preexistentes; deben conservarse tal como están.
- `0000_romantic_stature.sql` no crea `users`; `0001_add_stock_movements.sql` agrega una FK hacia `public.users`, creada recién en `0002_left_cassandra_nova.sql`. Capturar `duplicate_object` no resuelve una tabla ausente. Por inspección, una reproducción limpia en ese orden falla antes de completar `0001`.
- También hay superposición: `0001` crea `stock_movements` y agrega `products.is_visible`; `0002` intenta crear la misma tabla y agregar esa columna sin `IF NOT EXISTS`. Reordenar o saltar arbitrariamente sentencias no demuestra el resultado histórico correcto.
- El snapshot más reciente es `0017_snapshot.json`. Las migraciones `0018`–`0020` agregan `orders.user_id`, `order_payments` y `payment_exceptions`; tampoco hay prueba de que el snapshot `0017` represente todas las migraciones manuales anteriores. `schema.ts` es otra fuente a contrastar, no una prueba independiente de equivalencia.
- El historial incluye transformaciones de datos, por ejemplo `0008`, `0011`, `0016` y el backfill de `0017`. Un baseline de esquema vacío no reproduce por sí solo la actualización de datos existentes. `src/drizzle/seed.ts` borra y repuebla datos y usa una URL por defecto: no sirve como prueba de equivalencia ni debe incluirse automáticamente.
- Varias referencias históricas están calificadas como `public`, por ejemplo en `0001`, `0002` y `0017`. Cambiar solo `search_path` a un esquema único no aísla esas referencias. El test `postgres.integration.test.ts` usa un subconjunto sintético y explícitamente no valida migraciones.
- La copia experimental corregida se ejecutó en la base descartable `baseline_candidate_20261031` del contenedor autorizado, hasta `0017`. El preflight confirmó base vacía; después se observaron 25 tablas públicas y 18 filas en `drizzle.__drizzle_migrations`, con timestamp final `1792497100140`.
- La comparación de catálogo con `src/drizzle/migrations/meta/0017_snapshot.json` encontró los mismos 25 nombres de tablas y 211 nombres de columnas, pero no equivalencia literal: `product_variants.reserved_stock` está NOT NULL en la base y nullable en el snapshot; la base tiene CHECK de precio, FK e índice de `order_items.variant_id` e índice parcial de pedidos pendientes no declarados en el snapshot; hay dos diferencias de nombres de FK. El snapshot enumera columnas serial pero su mapa `sequences` vacío no basta para comparar secuencias físicas.
- Las diferencias principales tienen explicación en SQL histórico: `0003` añade `reserved_stock NOT NULL`, la FK e índice de `order_items.variant_id` y el índice parcial de pedidos; `0014` añade el CHECK de precio. Por eso el snapshot `0017` está incompleto respecto del resultado del SQL. Los nombres de FK dependen de truncamiento/lógica de nombres de PostgreSQL y no cambian la semántica de referencia/acción observada. La copia corregida del SQL, no el snapshot aislado, es la referencia experimental provisional para una instalación limpia.
- Tras un preflight que confirmó base/rol esperados, 25 tablas y solo 18 registros hasta el timestamp `0017`, se ejecutó el migrador con la URL explícita y un config separado para aplicar `0018`–`0020`. La verificación de solo lectura posterior observó 27 tablas, 21 registros hasta `1792497100143`, ambas tablas de pagos y `orders.user_id` nullable como exige preservar pedidos legados. La operación se limitó a la base candidata.
- Se creó una segunda base vacía `baseline_clean_20261031` en el mismo contenedor descartable y se reprodujo el mismo procedimiento en dos etapas: copia corregida `0000`–`0017`, luego SQL original `0018`–`0020`. Ambas bases tienen 21 filas de metadata con timestamps y hashes iguales; sus dumps `pg_dump --schema-only` de `public` y `drizzle` fueron idénticos (1.525 líneas normalizadas). Los conteos de defaults coinciden: una shipping method, una shipping rule, cuatro variant types y dos tablas de pago. `migrate` volvió a ejecutarse sin cambios en ambas candidatas y reportó éxito. Esto demuestra repetibilidad del **procedimiento experimental corregido** en el mismo PostgreSQL 16.14, no equivalencia con una instalación histórica ni portabilidad a otras versiones/roles.
- Una comparación manual read-only final entre las 27 tablas físicas y las 27 entidades de `src/drizzle/schema.ts` encontró coincidencia en columnas, tipos, nulabilidad, defaults, PK, índices y checks inspeccionados, con tres diferencias solo de nombre en FKs inline (`orders.user_id`, `order_payments.order_id`, `payment_exceptions.order_id`). `schema.ts` ahora declara esos nombres físicos explícitamente para evitar churn innecesario. La comparación fue manual, no un validador automatizado ni certificación de objetos extra del servidor.
- El runner pasó TypeScript y ESLint focalizado. Su modo `preflight` se ejecutó sobre `baseline_clean_20261031` con conexión de solo lectura, después de verificar contenedor/puerto y base/usuario/versión; reportó `non-empty-review-required`, schema `drizzle`, 21 registros y timestamp `1792497100143`, sin DDL/DML. Luego, con autorización separada y preflight de target vacío, `apply` reprodujo la referencia en `baseline_runner_20261031`, verificó 21 entradas y tablas de pagos. Los tres dumps normalizados `public`+`drizzle` de candidata, clean y runner son idénticos (1.525 líneas).
- El bootstrap se probó en el Vercel Preview deployment `fc121d8`: el build quedó Ready; en el Neon Preview branch `preview/chore/initial-project-import`, PostgreSQL 18.6, el hook ejecutó la baseline. Una transacción `READ ONLY` posterior confirmó 21 registros hasta `1792497100143`, 27 tablas públicas y `order_payments`/`payment_exceptions`. Production/main no fue modificado. El endpoint del Preview, consultado desde el navegador, devolvió HTTP 404; requiere diagnóstico separado.
- Actualización 2026-12-05: después de snapshot previo y autorización explícita, el entrypoint manual ejecutó la baseline en Neon Production `main`/`neondb`. La verificación posterior de solo lectura observó PostgreSQL 18.7, 21 registros hasta `1792497100143`, 27 tablas públicas y `order_payments`/`payment_exceptions`. La consulta adicional observó cero productos, categorías, imágenes y usuarios; el catálogo vacío es intencional y no se ejecutó `db:seed`. Esto registra el estado observado, no convierte la referencia experimental en certificación de equivalencia histórica.
- Los snapshots existentes terminaban en `0017`; no describían `0018`–`0020`. No se usó `drizzle-kit generate`, porque comparar contra 0017 puede proponer DDL duplicado para cambios ya representados por migraciones manuales. Se creó `src/drizzle/migrations/meta/0020_snapshot.json` directamente con `generateDrizzleJson` de la API instalada, encadenado al `id` de 0017 y sin generar SQL. Una segunda ejecución del script `experiments/baseline-reference/snapshot-0020.mjs verify` regeneró el modelo y `generateMigration` devolvió diff vacío frente al snapshot guardado.

## Candidato propuesto, sujeto a resolución

La referencia experimental hasta 0020 se construyó con dos correcciones explícitas hasta 0017, documentadas en `experiments/baseline-reference/MANIFEST.md`, más las migraciones originales `0018`–`0020`. El runner pasó preflight y apply contra nuevas bases loopback descartables. Mantener el journal y SQL históricos intactos; no conectar ni ejecutar contra Vercel hasta confirmar instancia Preview, endpoint directo y autorización específica.

Alternativas para establecer la referencia: (1) una base histórica verificable, con procedencia y estado de migraciones comprobados, comparada sin copiar datos sensibles; o (2) una reproducción **documentada y revisada** mediante una copia aislada del historial con correcciones mínimas explícitas. La primera depende de evidencia externa; la segunda requiere decisiones sobre conflictos y no prueba por sí sola lo que ocurrió en una instalación histórica. Si ambas están disponibles, contrastarlas. No elegir unilateralmente cuál es canónica.

## Gates antes de adopción

1. Ejecutar primero `preflight` contra una base disposable local o una branch Vercel Preview dedicada. No apuntar a Production. Verificar que el host sea directo (no pooler), el rol, database, versión PostgreSQL y que la identidad coincida con los argumentos; el script nunca obtiene URL por fallback.
2. Solo una base realmente vacía puede pasar a `apply`. Bases con tablas, schemas extra o metadata previa quedan clasificadas para revisión y no las adopta el runner.
3. Probar el runner primero en las bases descartables existentes, luego en una branch Preview vacía. Cualquier cambio Vercel requiere confirmar target y alcance; Production solo puede usarse mediante el entrypoint manual y su confirmación reforzada.
4. Para una base existente, usar solo diagnóstico de lectura, respaldos y evaluación de historial. No insertar marcadores ni ejecutar 0018–0020 automáticamente sin una estrategia específica de adopción validada.
5. Antes de baseline formal, revisar datos iniciales, snapshots, transformaciones históricas, grants, extensiones y compatibilidad con el major real de PostgreSQL. La base experimental probada fue 16.14.

## Decisiones pendientes

- ¿Cuál será la fuente de verdad aceptada para el estado final y qué evidencia demuestra su procedencia?
- ¿Cómo resolver las inconsistencias de `0001`/`0002` en una referencia reproducible, sin reinterpretar silenciosamente la historia?
- ¿Qué datos iniciales son obligatorios para una instalación nueva y cuáles son solo transformaciones de datos existentes?
- ¿Qué aislamiento dentro del contenedor existente permite manejar las referencias a `public` sin afectar ningún otro recurso?

Las bases candidatas hasta 0020 son **referencias experimentales reproducibles**, no una equivalencia histórica certificada ni una estrategia de adopción para bases existentes. El runner y el hook se probaron en loopback PG16.14 y en Neon Preview PG18.6; la baseline se aplicó después en Neon Production/main con autorización y post-check read-only. `schema.ts` y snapshot 0020 reflejan el estado modelado; el diff de Drizzle contra regeneración fresca está vacío. El replay requiere conservar las dos correcciones explícitas en la copia de 0001/0002. La comparación física fue manual.
