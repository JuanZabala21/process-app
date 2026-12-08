# Taller · Gestión de producción

Aplicación web para seguir trabajos desde el diseño hasta la entrega. React y TypeScript sirven el tablero; Express y PostgreSQL almacenan los trabajos y las sesiones compartidas.

## Desarrollo local

Requiere Node.js 20.19+ o 22.12+ y PostgreSQL. Para ejecutar PostgreSQL localmente también se puede usar Docker con Compose.

1. Ejecuta `npm install`.
2. Copia `.env.example` a `.env` y configura `DATABASE_URL`, `SESSION_SECRET` (32 caracteres aleatorios como mínimo), `ADMIN_EMAIL` y `ADMIN_PASSWORD` (8 caracteres como mínimo). El primer arranque crea el usuario inicial solo cuando no hay usuarios; cambiar estas variables después no cambia su contraseña.
3. Para usar Docker, define la misma contraseña en `POSTGRES_PASSWORD` y en `DATABASE_URL`, y ejecuta `docker compose up -d db`. La base de datos estará disponible en `localhost:5433` y sus datos se conservan en un volumen. Alternativamente, crea la base de datos indicada en `DATABASE_URL` en tu servidor PostgreSQL.
4. Ejecuta `npm run dev` y abre la dirección que muestra Vite. La API corre en el puerto 3001.

Para detener la base de datos ejecuta `docker compose stop db`; para reanudarla, `docker compose up -d db`. La contraseña de PostgreSQL se establece al crear el volumen por primera vez: cambiarla en `.env` no modifica la contraseña de una base de datos ya inicializada.

## Despliegue

Configura PostgreSQL persistente y las mismas variables de entorno en el proveedor elegido. Ejecuta `npm install`, `npm run build` y arranca con `npm start`, definiendo `NODE_ENV=production` y el puerto asignado por el proveedor en `PORT`. La API sirve los archivos compilados y necesita HTTPS detrás de un proxy confiable para la cookie segura. Los permisos de la base de datos deben permitir crear tablas en el primer arranque. Configura las opciones TLS de PostgreSQL requeridas por tu proveedor en `DATABASE_URL`.

El tablero recibe actualizaciones en vivo mientras está conectado. El administrador puede crear usuarios y editar o eliminar cualquier pedido. Los pedidos nuevos registran su creador y se pueden filtrar con «Mis pedidos»; los anteriores a esta función aparecen sin creador registrado. El primer usuario existente se convierte en administrador al actualizar la base de datos. La recuperación de contraseña y los archivos adjuntos todavía no están implementados. La actualización en vivo funciona entre usuarios conectados a una misma instancia del servidor; para varias réplicas se necesita un canal compartido.

La hora de entrega es opcional y se guarda como hora local del taller, sin conversión de zona horaria. Las fechas existentes se mantienen sin hora. El administrador gestiona el catálogo de materiales; los materiales usados en pedidos no se pueden eliminar. Los nombres de materiales existentes se incorporan automáticamente al catálogo al iniciar la aplicación.
