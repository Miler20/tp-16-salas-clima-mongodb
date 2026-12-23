# TP 16 - Reservas con una consulta externa

Continuación del TP 15. Se agrega una pantalla con la temperatura y el viento de la ciudad, para consultar antes de salir hacia la sala. Los mismos datos están en la web y en la API. Cuentas, permisos, token CSRF y límite de ingresos siguen igual que en la unidad 15.

## Instalación

Requiere Node.js 22 o superior y una base en MongoDB Atlas Free (base `reservas_salas_u16`).

1. Copiar `.env.example` como `.env`.
2. Generar un secreto y pegarlo en `SESSION_SECRET`:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

3. Completar `MONGODB_URI` con los datos propios.
4. Ejecutar:

```bash
npm ci
npm run check
node --env-file=.env scripts/comprobar-conexion.js
node --env-file=.env src/index.js
```

5. Abrir `http://localhost:3000`.

`npm run check` revisa formato, lint y pruebas automáticas. Para correr solo las pruebas: `npm test`. Usan memoria y respuestas simuladas: no tocan la base ni necesitan internet.

| Variable | Uso |
|---|---|
| `PORT` | Puerto local. Predeterminado: 3000. |
| `NODE_ENV` | `development` en local (HTTP). |
| `MONGODB_URI` | Conexión privada a Atlas. |
| `SESSION_SECRET` | Firma las cookies de sesión. Mínimo 32 caracteres. |
| `CLIMA_MODO` | `local` (predeterminado) o `externo`. |

`.env` está excluido de Git.

## Clima de la ciudad

| Ruta | Respuesta |
|---|---|
| `GET /clima` | Vista EJS |
| `GET /api/clima` | JSON |

Las dos son lecturas públicas: no piden sesión ni token.

### Elegir el modo

Se cambia `CLIMA_MODO` en `.env` y se reinicia el servidor. Con otro valor, la aplicación no inicia y avisa.

- `local`: lee `src/datos/clima-ejemplo.json`, que tiene la estructura de Open-Meteo con valores ficticios. No usa internet. La vista y el JSON los rotulan como ficticios.
- `externo`: consulta [Open-Meteo](https://open-meteo.com/) con `fetch` y espera cinco segundos como máximo. No necesita clave. La vista y el JSON citan la fuente.

La localidad es la Ciudad de Buenos Aires. Se cambia en `ciudad`, dentro de `src/servicios/clima.js`.

Respuesta de `GET /api/clima` en modo local:

```json
{
  "localidad": "Ciudad de Buenos Aires",
  "hora": "2026-12-14 15:00",
  "temperatura": 24.5,
  "unidadTemperatura": "°C",
  "viento": 12.3,
  "unidadViento": "km/h",
  "fuente": "Ejemplo local",
  "esEjemplo": true,
  "aviso": "Valores ficticios de práctica. No son el clima real."
}
```

### Fallos

| Fallo del proveedor | Estado |
|---|---|
| Error HTTP, red caída o datos inválidos | 502 |
| Espera agotada | 504 |

La API responde `{ "error": "..." }` y la web muestra una página con el mismo mensaje. Las reservas siguen funcionando.

### Refactor

En la primera versión, `GET /clima` y `GET /api/clima` estaban en `src/app.js` y cada una repetía el código que arma `esEjemplo` y `aviso`. Ese código pasó a una sola función, `presentarClima`, en `src/controladores/clima.js`. Las rutas ahora solo llaman al controlador.

Se compararon las respuestas de las dos rutas antes y después, en tres casos: modo local, modo externo simulado y error HTTP 500 simulado. Estado, tipo de contenido y cuerpo quedaron idénticos. Se excluyó el número de solicitud del pie de página, que cambia en cada visita.

## Regla de propiedad

- `propietario` es una referencia obligatoria a `Usuario`. Se toma de la sesión al crear; si el cliente envía ese campo en un alta, se ignora.
- Solo la cuenta creadora puede reemplazar, modificar o eliminar su reserva.
- La decisión está en `src/servicios/reservas-mongo.js`, que usan las dos interfaces. Las escrituras filtran por ID y propietario en la misma operación. Si no hay resultado, el servicio distingue entre reserva inexistente (404) y ajena (403).
- PUT conserva el propietario. PUT y PATCH responden 400 si el cuerpo lo incluye.
- Los botones se muestran solo en reservas propias, pero eso es una ayuda visual: la URL directa también responde 403.

| Situación | API | Web |
|---|---|---|
| Sin sesión | 401 | 303 a `/auth/login` |
| Reserva de otra cuenta | 403 | Página 403 |
| Token CSRF ausente o viejo | 403 | Página 403 |
| Datos o ID inválidos | 400 | 400 |
| Reserva inexistente | 404 | 404 |

**Reservas anteriores sin propietario:** si se copian datos de otra unidad, se pueden consultar, pero nadie puede modificarlas. No se asignan a la cuenta activa. En esta práctica se usó una base nueva y no se borró ninguna anterior.

### populate

La reserva guarda solo el ID de la cuenta. `populate` hace una segunda consulta y reemplaza ese ID por el documento de `Usuario`. Se pide con `select: "email"`, así que el hash nunca sale de la base.

Se usa únicamente en `GET /reservas/:id/creador` y `GET /api/reservas/:id/creador`, visibles solo para el propietario. Si la cuenta ya no existe, `populate` devuelve `null` y se muestra un aviso en lugar de un error.

Las consultas públicas incluyen el ID del propietario, pero no el email de su cuenta. El campo `email` que aparece en una reserva es el dato de contacto que ya tenía el modelo, cargado en el formulario.

## Cookies y token CSRF

El navegador envía la cookie de sesión solo. El token prueba que la solicitud salió de una página de esta aplicación.

1. Al abrir un formulario o pedir `GET /api/auth/csrf`, el servidor crea un token y lo guarda en la sesión.
2. La web lo envía en el campo oculto `_csrf`. La API lo envía en `X-CSRF-Token`.
3. `exigirCsrf` lo compara antes de la sesión y de los validadores, y quita `_csrf` del cuerpo.
4. Al ingresar se genera otra sesión y al salir se destruye. En los dos casos el token anterior deja de valer y hay que pedir uno nuevo.

La cookie `reservas.sid` sigue siendo HttpOnly y SameSite Lax, y las sesiones se guardan en MongoDB. Las consultas públicas no crean sesiones.

## Límite de ingresos

Los dos logins comparten un contador por IP: cinco credenciales incorrectas en quince minutos y 429 a partir del sexto intento, aunque la clave sea correcta.

- El contador está en la memoria del proceso: se borra al reiniciar Node y no se comparte entre varios servidores. No tiene relación con las sesiones, que están en MongoDB.
- Varias personas detrás de una misma red pueden compartir IP y bloquearse entre sí.
- Usar siempre `localhost`: `127.0.0.1` y `::1` cuentan como IP distintas.

## Cabeceras y dependencias

Helmet agrega Content-Security-Policy, `X-Content-Type-Options` y otras cabeceras, y quita `X-Powered-By`. Las opciones que obligan a usar HTTPS se activan solo en producción, tema de la unidad 17.

Resultado de `npm audit` el 23/12/2026:

- `npm audit fix` actualizó `cross-spawn` (herramienta de desarrollo) y `mongoose` sin cambios incompatibles.
- Quedan 3 avisos críticos, todos por el driver `mongodb` 6 que usan `mongoose` y `connect-mongo`. La corrección propuesta exige `connect-mongo` 6, un cambio incompatible, y no se aplicó. Conviene evaluarla antes de un despliegue.

## Pruebas con Postman

Importar `postman/TP16-Clima.postman_collection.json` y ejecutarla en orden, con el servidor iniciado y `CLIMA_MODO=local`. Consulta el clima, ingresa, renueva el token, crea una reserva, la modifica como dueño y la elimina. También se puede ejecutar por consola con Newman, el ejecutor de colecciones de Postman:

```bash
npx newman@6 run postman/TP16-Clima.postman_collection.json
```

A mano:

Clima, con `CLIMA_MODO=local`: `GET {{baseUrl}}/api/clima` responde 200 sin sesión ni token. Comparar los valores con `/clima` en el navegador.

Para las escrituras: entorno con `baseUrl`, `csrfToken` e `idReserva`, y cookies habilitadas. Desactivar *Automatically follow redirects* para ver los 303.

1. `GET /api/auth/csrf`: guardar el token.
2. `POST /api/auth/registro` y `POST /api/auth/login` con `X-CSRF-Token`.
3. Pedir otra vez `GET /api/auth/csrf`: el token anterior ya no sirve.
4. `POST /api/reservas` sin propietario: 201. Guardar `idReserva`.
5. `PUT` (200), `PATCH` (200) y `DELETE` de una reserva descartable (204).
6. Salir, pedir un token, ingresar con la otra cuenta y pedir un token nuevo. Repetir PUT, PATCH y DELETE sobre la primera reserva: 403.
7. Quitar el token: 403. Con token anónimo y sin login: 401.

La misma secuencia, más los formularios web y el clima, se ejecuta con el servidor iniciado:

```bash
node scripts/probar-tp16.js
```

Usa dos cuentas ficticias, conserva dos reservas de cada una y elimina las descartables. Al final provoca el bloqueo de ingresos: para repetirlo hay que reiniciar el servidor.

## Matriz de resultados

| Evidencia | Esperado | Observado |
|---|---|---|
| Consulta local | Vista con etiqueta de ejemplo y JSON 200 con los mismos valores | 200 en las dos; 24.5 °C y 12.3 km/h, rotulados como ficticios |
| Fallo simulado | Error elegido y estado esperado | Error HTTP 500 del proveedor: 502. Espera agotada: 504 |
| Pruebas | `npm test` con éxito y error aprobados | 56 aprobadas, 0 fallidas; 10 son de clima |
| Listado disponible | 200 sin login | 200 |
| Cambio del dueño | Permitido | PATCH 200 en una reserva propia; 403 en una ajena |
| Modo externo | Datos de Open-Meteo con su cita | 200 en las dos, con los mismos valores |
| Consulta sin login | Texto, filtro, orden y páginas funcionan | 200; texto, orden y página en la API, filtro por sala en la web |
| Alta web y alta API | Dueño asignado desde la sesión | 201 en la API y 302 en la web; el dueño fue la cuenta de la sesión aunque se envió otro |
| Operaciones propias | PUT, PATCH, DELETE y POST web permitidos | 200, 200 y 204 en la API; 303 en la web; los cambios se leyeron por la API |
| Operaciones ajenas | Todas rechazadas; datos sin cambios | 403 en PUT, PATCH, DELETE y los tres POST web; la reserva quedó igual |
| URL directa de edición ajena | 403 | 403 en editar, estado y eliminar |
| Token ausente y token anterior al login | 403 sin escritura | 403 en los dos casos; sin cambios |
| Consulta privada del autor | Solo propietario; sin hash | 200 para el dueño con `id` y `email`; 403 para otra cuenta; 401 sin sesión |
| Cinco fallos y sexto intento | 401 y luego 429 en los dos logins | Cinco 401 alternando web y API; después 429 en las dos |
| Cabeceras y páginas | Helmet presente; CSS y formularios funcionan | Cabeceras presentes, CSS 200 y formularios enviados |

Resultados del 23/12/2026 contra Atlas. El detalle de cada solicitud está en [`evidencias/registro-pruebas.md`](evidencias/registro-pruebas.md).

## Archivos principales

- `src/servicios/clima.js`: modo local y externo, límite de espera y elección de datos.
- `src/datos/clima-ejemplo.json`: JSON de práctica.
- `src/controladores/clima.js`: presentación común de la web y la API.
- `views/clima/actual.ejs`: pantalla de clima.
- `tests/clima.test.js`: éxito y fallos con `solicitar` reemplazado.

- `src/modelos/reserva.js`: referencia `propietario`.
- `src/servicios/reservas-mongo.js`: regla de propiedad y lectura con populate.
- `src/middleware/csrf.js`: creación y comprobación del token.
- `src/middleware/limite-ingresos.js`: contador compartido.
- `src/config/cabeceras.js`: Helmet.
- `views/reservas/creador.ejs`: cuenta creadora.
- `tests/permisos.test.js`: pruebas de propiedad, token, límite y cabeceras.
