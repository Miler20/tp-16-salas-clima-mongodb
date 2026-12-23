# Evidencias del TP 16

Registro del 23/12/2026. No incluye claves, tokens, cookies ni hashes.

## Pruebas automáticas

Salida de `npm test`: las pruebas de clima y los totales.

```text
✔ éxito: el modo externo elige hora, temperatura y viento (27.4572ms)
✔ el modo local no llama a solicitar (6.5005ms)
✔ fallo: error HTTP 500 responde 502 en la web y la API (397.0461ms)
✔ fallo: falta la temperatura responde 502 en la web y la API (45.0413ms)
✔ fallo: el cuerpo no es JSON responde 502 en la web y la API (40.5521ms)
✔ fallo: red caída responde 502 en la web y la API (45.4133ms)
✔ fallo: espera agotada responde 504 en la web y la API (139.1763ms)
✔ modo local: la vista y el JSON muestran lo mismo (19.1328ms)
✔ modo externo: la vista y el JSON muestran lo mismo (19.035ms)
✔ CLIMA_MODO es local si falta y rechaza otros valores (0.733ms)
ℹ tests 56
ℹ pass 56
ℹ fail 0
```

## Refactor: antes y después

| Caso | `GET /clima` | `GET /api/clima` | Respuestas |
|---|---|---|---|
| Modo local | 200 | 200 | Idénticas |
| Modo externo simulado | 200 | 200 | Idénticas |
| Error HTTP 500 simulado | 502 | 502 | Idénticas |

## Modo externo real

Con `CLIMA_MODO=externo`, el 23/12/2026: `GET /api/clima` respondió 200 con hora 2026-12-23 17:15, 27.8 °C, 2.5 km/h y fuente Open-Meteo. `GET /clima` mostró los mismos valores.

## Navegador

`http://localhost:3000/clima` en modo local muestra el aviso «Valores ficticios de práctica», la localidad, la hora, la temperatura, el viento y la fuente.

## Colección de Postman

`postman/TP16-Clima.postman_collection.json`, ejecutada con Newman contra Atlas en modo local: 11 solicitudes y 15 comprobaciones, 0 fallidas. El registro respondió 409 porque la cuenta ficticia ya existía.

| Solicitud | Método y ruta | Estado |
|---|---|---|
| Clima local | GET /api/clima | 200 |
| Listado disponible | GET /api/reservas | 200 |
| Token anónimo | GET /api/auth/csrf | 200 |
| Registro | POST /api/auth/registro | 409 |
| Ingreso | POST /api/auth/login | 200 |
| Token renovado | GET /api/auth/csrf | 200 |
| Crear reserva | POST /api/reservas | 201 |
| Cambio del dueño | PATCH /api/reservas/6b2c3072330b73a7e0bb1a1e | 200 |
| Cambio sin token | PATCH /api/reservas/6b2c3072330b73a7e0bb1a1e | 403 |
| Eliminar la reserva de prueba | DELETE /api/reservas/6b2c3072330b73a7e0bb1a1e | 204 |
| Salir | POST /api/auth/salir | 204 |

## Recorrido completo contra Atlas

Base `reservas_salas_u16`, modo local. Salida de `node scripts/probar-tp16.js`.

- Cuenta A: `estudiante@example.com`. Cuenta B: `companero@example.com`. Las dos son ficticias.
- «API» usa JSON y `X-CSRF-Token`. «web» usa formularios y el campo oculto `_csrf`.

### 1. Cuentas, cookie y token

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| GET /api/auth/csrf | sin sesión (API) | 200 | 200 |  |
| POST /api/auth/registro | sin sesión (API) | 201 o 409 | 201 |  |
| POST /api/auth/login | sin sesión (API) | 200 | 200 |  |
| POST /api/reservas | A (API) | 403 | 403 | Token anterior al login rechazado |
| GET /auth/registro | sin sesión (web) | 200 | 200 |  |
| POST /auth/registro | sin sesión (web) | 201 o 409 | 201 |  |
| POST /auth/login | sin sesión (web) | 303 | 303 | Va a /reservas |

### 2. Altas: el dueño sale de la sesión

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| POST /api/reservas | A (API) | 201 | 201 | Dueño: A, aunque el cuerpo enviaba otro propietario |
| POST /api/reservas | A (API) | 201 | 201 | Dueño: A, aunque el cuerpo enviaba otro propietario |
| POST /reservas | B (web) | 302 | 302 | Dueño: B |
| POST /reservas | B (web) | 302 | 302 | Dueño: B |

### 3. Operaciones propias

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| PUT /api/reservas/6b2c2ed6af70633cac014df4 | A (API) | 200 | 200 | Datos nuevos y mismo dueño |
| PATCH /api/reservas/6b2c2ed6af70633cac014df4 | A (API) | 200 | 200 | Solo cambió personas |
| POST /api/reservas | A (API) | 201 | 201 | Va a /api/reservas/6b2c2edaaf70633cac014e10 |
| DELETE /api/reservas/6b2c2edaaf70633cac014e10 | A (API) | 204 | 204 |  |
| GET /api/reservas/6b2c2edaaf70633cac014e10 | A (API) | 404 | 404 |  |
| POST /reservas | B (web) | 302 | 302 | Va a /reservas |
| POST /reservas/6b2c2edcaf70633cac014e16/editar | B (web) | 303 | 303 | La API devuelve personas: 5 |
| POST /reservas/6b2c2edcaf70633cac014e16/estado | B (web) | 303 | 303 | La API devuelve estado: confirmada |
| POST /reservas/6b2c2edcaf70633cac014e16/eliminar | B (web) | 303 | 303 | Va a /reservas |
| GET /reservas/6b2c2edcaf70633cac014e16 | B (web) | 404 | 404 |  |

### 4. Consulta privada de la cuenta creadora

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| GET /api/reservas/6b2c2ed6af70633cac014df4/creador | A (API) | 200 | 200 | Solo id y email de A |
| GET /reservas/6b2c2ed7af70633cac014dfe/creador | B (web) | 200 | 200 | Muestra el email de B |
| GET /reservas/6b2c2ed6af70633cac014df4/creador | B (web) | 403 | 403 |  |
| GET /api/reservas/6b2c2ed6af70633cac014df4/creador | sin sesión (API) | 401 | 401 |  |

### 5. Operaciones ajenas con cuerpos válidos

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| GET /reservas?q=Ana+Uno | B (web) | 200 | 200 | Sin acciones en la reserva de A |
| GET /reservas/6b2c2ed6af70633cac014df4/editar | B (web) | 403 | 403 |  |
| GET /reservas/6b2c2ed6af70633cac014df4/estado | B (web) | 403 | 403 |  |
| GET /reservas/6b2c2ed6af70633cac014df4/eliminar | B (web) | 403 | 403 |  |
| POST /reservas/6b2c2ed6af70633cac014df4/editar | B (web) | 403 | 403 | Reserva de A sin cambios |
| POST /reservas/6b2c2ed6af70633cac014df4/estado | B (web) | 403 | 403 | Reserva de A sin cambios |
| POST /reservas/6b2c2ed6af70633cac014df4/eliminar | B (web) | 403 | 403 | Reserva de A sin cambios |
| PUT /api/reservas/6b2c2ed7af70633cac014dfe | A (API) | 403 | 403 | Reserva de B sin cambios |
| PATCH /api/reservas/6b2c2ed7af70633cac014dfe | A (API) | 403 | 403 | Reserva de B sin cambios |
| DELETE /api/reservas/6b2c2ed7af70633cac014dfe | A (API) | 403 | 403 | Reserva de B sin cambios |
| POST /api/auth/salir | A (API) | 204 | 204 |  |
| POST /api/auth/login | sin sesión (API) | 200 | 200 |  |
| PUT /api/reservas/6b2c2ed6af70633cac014df4 | B (API) | 403 | 403 | Reserva de A sin cambios |
| PATCH /api/reservas/6b2c2ed6af70633cac014df4 | B (API) | 403 | 403 | Reserva de A sin cambios |
| DELETE /api/reservas/6b2c2ed6af70633cac014df4 | B (API) | 403 | 403 | Reserva de A sin cambios |

### 6. Token ausente y escrituras sin sesión

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| PATCH /api/reservas/6b2c2ed7af70633cac014dfe | B (API) | 403 | 403 | Sin token, aunque la reserva es propia |
| POST /reservas/6b2c2ed7af70633cac014dfe/estado | B (web) | 403 | 403 | Sin campo oculto, aunque la reserva es propia |
| POST /api/reservas | sin sesión (API) | 401 | 401 | Token anónimo válido, sin login |
| DELETE /api/reservas/6b2c2ed6af70633cac014df4 | sin sesión (API) | 401 | 401 |  |
| GET /reservas/6b2c2ed6af70633cac014df4/editar | sin sesión (web) | 303 | 303 | Va a /auth/login |
| POST /reservas/6b2c2ed6af70633cac014df4/eliminar | sin sesión (web) | 303 | 303 | Va a /auth/login; reservas y total sin cambios |

### 7. Validaciones con sesión

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| PATCH /api/reservas/6b2c2ed7af70633cac014dfe | B (API) | 400 | 400 |  |
| PATCH /api/reservas/6b2c2ed7af70633cac014dfe | B (API) | 400 | 400 | El propietario no es editable |
| PATCH /api/reservas/ffffffffffffffffffffffff | B (API) | 404 | 404 |  |

### 8. Consultas públicas y cabeceras

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| GET /api/reservas/consulta?q=ana&orden=personas-asc&limite=1&pagina=2 | sin sesión (API) | 200 | 200 | Total 2, una por página |
| GET /reservas?sala=Sala+Norte&limite=20 | sin sesión (web) | 200 | 200 | Filtro por sala; sin emails de cuentas |
| GET /css/estilos.css | sin sesión (web) | 200 | 200 | Helmet presente y CSS disponible |

### 9. Clima: la web y la API muestran lo mismo

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| GET /api/clima | sin sesión (API) | 200 | 200 | Ejemplo local: 2026-12-14 15:00, 24.5 °C, 12.3 km/h |
| GET /clima | sin sesión (web) | 200 | 200 | Mismos valores. Rótulo: Valores ficticios de práctica. No son el clima real. |

### 10. Límite de intentos compartido

| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |
|---|---|---|---|---|
| POST /api/auth/login | sin sesión (API) | 401 | 401 | Fallo 1 |
| POST /auth/login | sin sesión (web) | 401 | 401 | Fallo 2 |
| POST /api/auth/login | sin sesión (API) | 401 | 401 | Fallo 3 |
| POST /auth/login | sin sesión (web) | 401 | 401 | Fallo 4 |
| POST /api/auth/login | sin sesión (API) | 401 | 401 | Fallo 5 |
| POST /api/auth/login | sin sesión (API) | 429 | 429 | Sexto intento |
| POST /auth/login | sin sesión (web) | 429 | 429 | Bloqueado también con la clave correcta |
