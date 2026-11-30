# ShipNow

API REST de logística para gestionar usuarios y repartidores, catálogo, inventario, pedidos y entregas. ShipNow reserva stock al crear un pedido, lo devuelve al cancelar y sincroniza el pedido cuando finaliza la entrega. Incluye seguimiento, documentos de usuario y comprobantes, OpenAPI y pruebas funcionales.

Entrega Final de Backend III de Coderhouse. El proyecto integra una API de logística con un flujo de envío, documentación OpenAPI, pruebas funcionales y ejecución en contenedores. La configuración incluida está pensada para una demostración académica local con datos sintéticos. Para exponerla a Internet o usar datos reales se requieren autenticación, autorización por recurso, TLS y una base de datos con acceso autenticado.

## Inicio rápido con Docker Compose

Requisitos: Docker con el motor en ejecución y Compose v2. Desde la raíz del proyecto:

```powershell
docker compose config --quiet
docker compose up --build -d --wait
docker compose ps
curl.exe -fsS http://127.0.0.1:8080/health
curl.exe -fsS http://127.0.0.1:8080/api/docs/
curl.exe -fsS "http://127.0.0.1:8080/api/products?page=1&limit=20"
```

Abrí [Swagger UI](http://127.0.0.1:8080/api/docs/). El puerto del contenedor es 8080. Para usar un puerto de host alternativo, configurá `SHIPNOW_HOST_PORT` antes de arrancar Compose. MongoDB no publica un puerto en el host. Su healthcheck inicializa `rs0` al primer arranque y espera un primario escribible antes de iniciar la API.

### Arquitectura

```mermaid
flowchart LR
    Client[Cliente o Swagger UI] --> Routes[Rutas y middlewares Express]
    Routes --> Controllers[Controladores]
    Controllers --> Services[Servicios de dominio]
    Services --> Repositories[Repositorios]
    Repositories --> Models[Modelos Mongoose]
    Models --> Mongo[(MongoDB rs0)]
    Services --> Uploads[(Volumen de archivos)]
    Controllers --> Logs[(Winston)]
```

- **Stack** · Node.js 24, Express 5, MongoDB 8, Mongoose, Zod, bcrypt, Multer, Winston, Faker, Swagger UI y OpenAPI 3.0.3.
- **Pruebas** · Mocha, Chai y Supertest.

| Ruta del proyecto | Responsabilidad |
| --- | --- |
| `src/app.js`, `src/server.js` | Aplicación Express y ciclo de vida del servidor |
| `src/routes`, `controllers`, `middlewares`, `validations` | Contratos HTTP y validación |
| `src/services`, `repositories`, `models` | Reglas, transacciones y persistencia |
| `src/config`, `constants`, `utils` | Entorno, logging y utilidades compartidas |
| `src/docs`, `mocks`, `scripts` | OpenAPI, datos de demo y reconciliación de archivos |
| `tests/functional`, `tests/setup` | Pruebas y configuración aislada |

## Ejecución local

Requisitos: Node.js 24, npm, MongoDB Community y mongosh. Desde un checkout limpio, instalá todas las dependencias y prepará la configuración local:

```powershell
npm ci --include=dev
Copy-Item .env.example .env
```

Antes de iniciar Node, asegurate de que MongoDB tenga un replica set escribible. Si vas a crear una instancia local nueva, usá un directorio de datos vacío y un puerto libre. El ejemplo usa el puerto de la configuración por defecto:

```powershell
New-Item -ItemType Directory -Path "$env:LOCALAPPDATA/ShipNowMongo" -Force
mongod --dbpath "$env:LOCALAPPDATA/ShipNowMongo" --replSet rs0 --bind_ip 127.0.0.1 --port 27017
```

En otra terminal, conectate con `mongosh "mongodb://127.0.0.1:27017/admin?directConnection=true"`. Solo en un replica set nuevo, ejecutá:

```javascript
rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "127.0.0.1:27017" }] })
db.hello()
```

Esperá `setName: "rs0"` e `isWritablePrimary: true`. Si ya hay un servicio operativo, revisá su configuración y reutilizalo sin reinicializarlo.

Con MongoDB listo, iniciá la API y comprobá health. Swagger UI queda disponible en `http://127.0.0.1:8080/api/docs/`.

```powershell
npm run dev
# En otra terminal
curl.exe -fsS http://127.0.0.1:8080/health
```

En Windows, si PowerShell bloquea `npm.ps1`, usá `npm.cmd` en los comandos de npm.

| Variable | Uso |
| --- | --- |
| `PORT` | Obligatoria, entero entre 1 y 65535. Demo en 8080. |
| `MONGODB_URI` | Obligatoria, URI de MongoDB. Las transacciones requieren un replica set. |
| `NODE_ENV` | Obligatoria. `development`, `test` o `production`. |
| `LOG_LEVEL` | Opcional. `fatal`, `error`, `warning`, `info`, `http` o `debug`. |
| `SHIPNOW_HOST_PORT`, `SHIPNOW_IMAGE` | Variables opcionales de Compose para aislar el puerto de host y la etiqueta de imagen. |

Node valida configuración al arrancar. Desarrollo lee `.env`, da prioridad a variables del proceso y escucha en loopback. Producción escucha en todas las interfaces del contenedor, con acceso por loopback del host en Compose. Test exige `.env.test` y una base específica. El health `GET /health` publica estado, entorno, uptime en segundos y timestamp. Devuelve 503 si no puede confirmar un primario escribible en un segundo. Las peticiones concurrentes comparten una sonda. Al vencer el plazo se aborta el comando con el driver, y durante el cierre se aborta la sonda activa y se dejan de aceptar conexiones.

| Entorno | Swagger | Mocks y diagnóstico | Logs |
| --- | --- | --- | --- |
| Desarrollo | Sí | Solo loopback | Archivos y consola, nivel debug por defecto |
| Test | Sí | Solo loopback | Directorio temporal dedicado |
| Producción | Sí, para la demo | Deshabilitados | Archivos persistentes, nivel info por defecto |

## Contrato HTTP

| Base | Métodos y rutas relativas |
| --- | --- |
| `/api/users` | GET /, GET /:id, POST /, PATCH /:id, DELETE /:id, POST /:id/documents |
| `/api/products` | GET /, GET /:id, POST /, PATCH /:id, PATCH /:id/stock, DELETE /:id |
| `/api/orders` | GET /, GET /:id, POST /, PATCH /:id, DELETE /:id |
| `/api/deliveries` | GET /, GET /:id, GET /order/:orderId, POST /, PATCH /:id, PATCH /:id/cancel, DELETE /:id, POST /:id/receipts |
| `/api/mocks` | GET /users, /drivers, /products, /orders, /deliveries y POST /seed |
| Diagnóstico | GET /health, GET /api/logger/test, Swagger en /api/docs/ |

- Las listas usan `page=1` y `limit=20`. El máximo es 100. Usuarios filtra por `role`, productos por `category` o `status`, y pedidos y entregas por `status`. El orden descendente por fecha y ObjectId es estable.
- JSON admite 100 KiB. Los objetos y las consultas de listado rechazan propiedades desconocidas. Las contraseñas deben tener al menos 8 caracteres y como máximo 72 bytes UTF-8.
- Las rutas bajo `/api` tienen 120 peticiones por IP y minuto en desarrollo y producción. La política usa una ventana fija por proceso y devuelve 429 con `Retry-After` en segundos. Al abrir la ventana siguiente se reinician los contadores. El mapa admite 10.000 IP por ventana y rechaza IP nuevas si se llena. Cada cliente puede usar su cupo al final de una ventana y de nuevo al inicio de la siguiente. Express ignora `X-Forwarded-For` en esta configuración. Detrás de un proxy, las conexiones comparten el cupo del par inmediato y los endpoints internos comprueban el socket. Conservá el acceso directo por loopback para esta demo.
- Un pedido admite hasta 50 líneas. Mocks admite 1–50 registros por colección y hashes en grupos de cuatro para acotar el pool de bcrypt. El seed escribe en una transacción, con pedidos `processing`, entregas `pending` y stock reservado.
- Éxitos con `status` y el `payload` correspondiente. Listas agregan `pagination`. Errores con `status`, `code` y `message`. Los códigos se definen en `src/utils/errorDictionary.js`. Los mensajes de validación pueden variar. El alta de usuario devuelve `_id` y conserva `id` como alias de compatibilidad.
- El stock y las transiciones relacionadas se ejecutan con transacciones. Un usuario referenciado por pedidos o entregas devuelve 409 al eliminarlo. La eliminación de entregas existentes siempre devuelve 409. Los pedidos nuevos conservan `unitPrice` por línea. Los anteriores pueden carecer del campo porque no se reconstruye con el precio actual.

- **Inventario.** El stock disponible es un entero entre 0 y 9.007.199.254.740.991. En los aumentos se cuenta el stock disponible más las unidades de pedidos `pending`, `processing` y `shipped`. El pedido reserva unidades al crearse. Las devoluciones se validan en la escritura y un desborde revierte toda la cancelación con `409 STOCK_LIMIT_EXCEEDED`.
- **Importes.** El precio de entrada y el total nuevo se limitan a 1.000.000.000.000,00. Los precios nuevos se redondean al centavo con mitades hacia arriba y el cálculo multiplica y suma centavos enteros. El total incluye el precio unitario histórico de las líneas nuevas. Una lectura de un pedido anterior conserva su importe original. Un precio legado válido se normaliza para los pedidos nuevos sin reescribir el catálogo. Una operación fuera de rango devuelve `400 MONEY_OUT_OF_RANGE`.
- **Cancelaciones.** Un pedido pendiente o en preparación puede cancelarse si carece de entrega o la entrega está cancelada. Un pedido enviado puede cancelarse si su entrega ya está cancelada. Entregas activas o completadas bloquean la cancelación. La devolución de stock se confirma una vez y la entrega cancelada queda como historial.
- **Seguimiento.** `GET /api/deliveries/order/:orderId` conserva el resumen del envío y del repartidor. El pedido del resumen contiene ID, estado, prioridad y total. Los clientes que antes leían líneas del pedido o comprobantes allí deben consultar `GET /api/deliveries/:id` con el `_id` de la entrega.

### Flujo de pedido a envío

En ShipNow, `Delivery` representa el envío. Incluye el pedido asociado, el repartidor, el domicilio, el estado logístico y los comprobantes. `Order` representa el pedido comercial y gestiona la reserva de inventario.

1. Prepará un repartidor sintético de forma explícita. Usá este comando solo contra la base de demostración configurada en la URI:

   - **Compose:** `docker compose exec api npm run demo:driver -- --demo`
   - **Local, con la base de demo configurada en `.env`:** `npm run demo:driver -- --demo`

   El comando devuelve `driverId` y reutiliza ese repartidor si se vuelve a ejecutar. El identificador se puede verificar con `GET /api/users?role=driver`. La ejecución normal de la API no crea fixtures. Creá mediante Swagger UI un usuario normal con datos sintéticos y un producto con al menos una unidad en stock.
2. Creá el pedido usando `{"user":"<id>","products":[{"product":"<id>","quantity":1}]}`. El stock se reserva al responder 201.
3. Cambiá el pedido de `pending` a `processing`. Creá la entrega con `order`, `driver` y `deliveryAddress`. Cambiá la entrega a `assigned`.
4. Cambiá el pedido a `shipped`, luego la entrega a `in_transit` y finalmente a `delivered`. El último cambio también completa el pedido.
5. Consultá `GET /api/deliveries/order/:orderId` y adjuntá un comprobante si corresponde.

### Archivos, conservación y logs

El campo multipart `document` requiere `documentType` igual a `identification`, `proof_of_address` u `other`. El campo `receipt` solo se admite para entregas `delivered`. Se permite un PDF, JPG, JPEG o PNG por solicitud, hasta 5 MiB y hasta diez archivos por entidad. La cuota se comprueba antes de escribir y se verifica otra vez en una actualización atómica. El servicio verifica extensión, MIME y prefijo binario. Esa comprobación no sustituye un análisis de malware.

Los archivos quedan en `uploads/users/documents` y `uploads/deliveries/receipts` con nombres UUID. MongoDB guarda metadatos y la API no publica los binarios. Ante una escritura incierta se conserva el archivo. `npm run uploads:reconcile` informa referencias ausentes y posibles huérfanos de más de 24 horas sin borrar. Revisá los candidatos contra MongoDB y respaldos antes de decidir su disposición. Incluí los volúmenes MongoDB y uploads en el mismo plan de recuperación.

Winston escribe JSON con timestamp en `logs/error.log` y `logs/combined.log`. Cada destino rota por tamaño a partir de 10 MiB, con hasta 14 archivos configurados. La API genera `X-Request-Id` y lo registra en errores HTTP, sin registrar cuerpos ni consultas. Los fallos de apertura o escritura informan el código por stderr sin incluir rutas. Consultá la API en contenedores con `docker compose exec api tail -n 50 /app/logs/combined.log` y MongoDB con `docker compose logs mongo`. Excluí de Git entornos reales, secretos, `node_modules/`, `coverage/`, `logs/`, `uploads/` y temporales.

## Tests

Creá una instancia de MongoDB descartable para las pruebas, con directorio de datos propio y un puerto local libre. Repetí la preparación de `rs0` de la sección de ejecución local usando el puerto de pruebas, por ejemplo `27028`. Configurá `.env.test` con `PORT=3001`, `NODE_ENV=test` y `MONGODB_URI=mongodb://127.0.0.1:27028/shipnow_test?replicaSet=rs0`. Las pruebas crean índices y limpian sus fixtures en `shipnow_test`. Las suites se ejecutan en serie, y los uploads y logs de prueba se limpian de sus directorios temporales.

```powershell
npm ci --include=dev
npm test -- --reporter dot
npm test -- --grep "Uploads - Pruebas funcionales"
npm test -- --grep "Regresiones de preentrega 8"
```

**Verificación final del 30/11/2026.** Una instalación desde los manifiestos con `npm ci --include=dev --offline --no-audit` terminó con código 0. Se usaron Node.js 24 y una instancia temporal de MongoDB 8.3 con `rs0`. La suite completa ejecutó 179 casos y la corrida específica de uploads ejecutó 23. Ambas terminaron con todos los casos aprobados, cero fallidos, cero pendientes y código 0. Se comprobó que las cuatro colecciones de prueba quedaron sin documentos y que las corridas no dejaron directorios temporales de logs ni uploads. Las pruebas incluyen el cierre por `SIGTERM` y `SIGINT` con solicitudes activas.

`npm audit --omit=dev` terminó con código 0 y reportó cero vulnerabilidades en el árbol de producción.

Si Mocha falta, revisá que la instalación incluya dependencias de desarrollo. Si hay errores de transacciones, revisá el nombre de la base, el puerto y el primario de `rs0`. Si Compose no responde, verificá el motor de Docker antes de usar `docker compose up`.

## Imagen independiente y persistencia

```powershell
docker build --no-cache -t shipnow-api:local .
docker run --rm --init --env-file .env.container -p 127.0.0.1:8080:8080 -v shipnow-demo-uploads:/app/uploads -v shipnow-demo-logs:/app/logs shipnow-api:local
```

Creá `.env.container` localmente con `NODE_ENV=production`, `PORT=8080` y una URI cuyo replica set sea alcanzable desde el contenedor, incluidos sus nombres de miembros anunciados. La red interna de Compose ya resuelve ese requisito mediante `mongo:27017`. La imagen final usa el usuario `node` y la instalación de producción reproducible mediante el lockfile. `SIGTERM` y `SIGINT` cierran HTTP, MongoDB y los transportes de logging con un plazo máximo de diez segundos.

### Verificación final en Docker Desktop

El 30/11/2026 se validó Compose con proyecto, etiqueta, puerto de host y volúmenes exclusivos para la demo:

- Compose construyó la imagen y los dos servicios alcanzaron el estado `healthy`. MongoDB eligió un primario escribible y la API se ejecutó con UID 1000.
- Health respondió `200` con entorno `production`. Los cuatro listados paginados respondieron `200`. Mocks y diagnóstico de Winston respondieron `404` y sus operaciones quedaron fuera de OpenAPI en producción.
- El flujo sintético llegó a `delivered` tanto en la entrega como en el pedido. El seguimiento devolvió el resumen del envío por ID de pedido.
- Chrome cargó Swagger UI con 26 operaciones de producción. Ambos formularios multipart devolvieron `201`. Una carga con firma binaria inválida devolvió `400 INVALID_FILE_TYPE`.
- Al recrear la API, se conservaron los datos y metadatos en MongoDB, el hash SHA-256 de ambos archivos y el registro de uploads en `combined.log`. Los servicios se detuvieron y la API salió con código 0.

Compose conserva los volúmenes `mongo-data`, `uploads` y `logs` al reiniciar o al usar `docker compose down`. En una revisión aislada, usá un nombre de proyecto, un puerto y una etiqueta de imagen propios.
