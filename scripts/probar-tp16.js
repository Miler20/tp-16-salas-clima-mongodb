// Recorre por HTTP la secuencia de la consigna contra el servidor ya iniciado.
// Uso: node scripts/probar-tp16.js
// Termina con seis ingresos fallidos: para repetirlo hay que reiniciar el
// servidor, porque el contador de intentos queda en su memoria.
// Las cuentas y claves son ficticias. No muestra claves, tokens ni cookies.
const assert = require("node:assert/strict");

const base = `http://localhost:${process.env.PORT ?? 3000}`;
const cuentaA = {
  email: "estudiante@example.com",
  clave: "Aula-16-clave-demo",
};
const cuentaB = {
  email: "companero@example.com",
  clave: "Otra-clave-demo-16",
};

function crearReserva(estudiante, sala, personas) {
  return {
    estudiante,
    email: "contacto@example.com",
    sala,
    fecha: "2026-12-02",
    turno: "Tarde",
    personas: String(personas),
  };
}

let filas = [];
function iniciarSeccion(titulo) {
  mostrarFilas();
  console.log(`\n## ${titulo}\n`);
}
function mostrarFilas() {
  if (filas.length === 0) return;
  console.log(
    "| Método y ruta | Cuenta | Esperado | Obtenido | Verificación |",
  );
  console.log("|---|---|---|---|---|");
  for (const fila of filas) console.log(`| ${fila.join(" | ")} |`);
  filas = [];
}
// Agrega a la última fila lo que se comprobó después de la respuesta.
function verificado(texto) {
  filas.at(-1)[4] = texto;
}

// Cada cliente conserva su cookie, como Postman y el navegador.
function crearCliente(interfaz) {
  let cookie = null;
  let cuenta = "sin sesión";

  async function pedir(metodo, ruta, { json, form, token } = {}) {
    const headers = {};
    let body;
    if (cookie) headers.Cookie = cookie;
    if (token) headers["X-CSRF-Token"] = token;
    if (form) body = new URLSearchParams(form);
    if (json) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(json);
    }
    const respuesta = await fetch(base + ruta, {
      method: metodo,
      redirect: "manual",
      headers,
      body,
    });
    for (const recibida of respuesta.headers.getSetCookie()) {
      const [par] = recibida.split(";");
      cookie = par.endsWith("=") ? null : par;
    }
    const texto = await respuesta.text();
    assert.ok(!/claveHash|\$2[aby]\$/.test(texto), "No debe exponer hashes");
    const esJson = respuesta.headers.get("content-type")?.includes("json");
    return {
      estado: respuesta.status,
      datos: esJson ? JSON.parse(texto) : texto,
      destino: respuesta.headers.get("location"),
      cabeceras: respuesta.headers,
    };
  }

  async function probar(metodo, ruta, esperado, opciones) {
    const respuesta = await pedir(metodo, ruta, opciones);
    const esperados = [esperado].flat();
    filas.push([
      `${metodo} ${ruta}`,
      `${cuenta} (${interfaz})`,
      esperados.join(" o "),
      respuesta.estado,
      respuesta.destino ? `Va a ${respuesta.destino}` : "",
    ]);
    assert.ok(esperados.includes(respuesta.estado), `${metodo} ${ruta}`);
    return respuesta;
  }

  return {
    probar,
    usarNombre: (nombre) => (cuenta = nombre),
    // La API entrega el token en JSON y la web en el campo oculto.
    async leerToken() {
      if (interfaz === "API") {
        return (await pedir("GET", "/api/auth/csrf")).datos.csrfToken;
      }
      const pagina = cuenta === "sin sesión" ? "/auth/login" : "/reservas";
      const { datos } = await pedir("GET", pagina);
      return datos.match(/name="_csrf" value="([0-9a-f]+)"/)[1];
    },
    async escribir(metodo, ruta, esperado, json) {
      const token = await this.leerToken();
      return probar(metodo, ruta, esperado, { json, token });
    },
    async enviar(ruta, esperado, campos = {}) {
      const _csrf = await this.leerToken();
      return probar("POST", ruta, esperado, { form: { ...campos, _csrf } });
    },
  };
}

const api = crearCliente("API");
const web = crearCliente("web");
const visitante = crearCliente("API");
const visitanteWeb = crearCliente("web");

async function buscar(q) {
  const query = new URLSearchParams({ q, limite: 20 });
  const respuesta = await fetch(`${base}/api/reservas/consulta?${query}`);
  return (await respuesta.json()).datos;
}

async function obtener(id) {
  return (await fetch(`${base}/api/reservas/${id}`)).json();
}

async function ingresarApi(cuenta, nombre) {
  const { datos } = await api.escribir("POST", "/api/auth/login", 200, cuenta);
  api.usarNombre(nombre);
  return datos;
}

async function main() {
  iniciarSeccion("1. Cuentas, cookie y token");
  await api.probar("GET", "/api/auth/csrf", 200);
  await api.escribir("POST", "/api/auth/registro", [201, 409], cuentaA);
  const tokenAnonimo = await api.leerToken();
  const usuarioA = await ingresarApi(cuentaA, "A");
  const nueva = crearReserva("Ana Uno", "Sala Norte", 2);
  await api.probar("POST", "/api/reservas", 403, {
    json: nueva,
    token: tokenAnonimo,
  });
  verificado("Token anterior al login rechazado");
  await web.probar("GET", "/auth/registro", 200);
  await web.enviar("/auth/registro", [201, 409], cuentaB);
  await web.enviar("/auth/login", 303, cuentaB);
  web.usarNombre("B");

  iniciarSeccion("2. Altas: el dueño sale de la sesión");
  for (const reserva of [nueva, crearReserva("Ana Dos", "Sala Sur", 3)]) {
    if ((await buscar(reserva.estudiante)).length > 0) continue;
    const intento = { ...reserva, propietario: "f".repeat(24) };
    const { datos } = await api.escribir("POST", "/api/reservas", 201, intento);
    assert.equal(datos.propietario, usuarioA.id);
    verificado("Dueño: A, aunque el cuerpo enviaba otro propietario");
  }
  for (const reserva of [
    crearReserva("Beto Uno", "Sala Norte", 1),
    crearReserva("Beto Dos", "Sala Multimedia", 4),
  ]) {
    if ((await buscar(reserva.estudiante)).length > 0) continue;
    await web.enviar("/reservas", 302, reserva);
    const [creada] = await buscar(reserva.estudiante);
    assert.ok(creada.propietario && creada.propietario !== usuarioA.id);
    verificado("Dueño: B");
  }
  const [deAna] = await buscar("Ana Uno");
  const [deBeto] = await buscar("Beto Uno");
  assert.equal(deAna.propietario, usuarioA.id);
  assert.notEqual(deBeto.propietario, usuarioA.id);

  iniciarSeccion("3. Operaciones propias");
  const rutaA = `/api/reservas/${deAna.id}`;
  const completaA = { ...nueva, personas: 4, estado: "confirmada" };
  const put = await api.escribir("PUT", rutaA, 200, completaA);
  assert.equal(put.datos.personas, 4);
  assert.equal(put.datos.propietario, usuarioA.id);
  verificado("Datos nuevos y mismo dueño");
  const patch = await api.escribir("PATCH", rutaA, 200, { personas: 2 });
  assert.deepEqual(patch.datos, { ...put.datos, personas: 2 });
  verificado("Solo cambió personas");
  const descartable = crearReserva("Descartable API", "Sala Sur", 1);
  const { id: idA } = (
    await api.escribir("POST", "/api/reservas", 201, descartable)
  ).datos;
  await api.escribir("DELETE", `/api/reservas/${idA}`, 204);
  await api.probar("GET", `/api/reservas/${idA}`, 404);

  await web.enviar("/reservas", 302, {
    ...descartable,
    estudiante: "Descartable web",
  });
  const [{ id: idB }] = await buscar("Descartable web");
  await web.enviar(`/reservas/${idB}/editar`, 303, {
    ...descartable,
    estudiante: "Descartable web",
    personas: "5",
    estado: "pendiente",
  });
  assert.equal((await obtener(idB)).personas, 5);
  verificado("La API devuelve personas: 5");
  await web.enviar(`/reservas/${idB}/estado`, 303, { estado: "confirmada" });
  assert.equal((await obtener(idB)).estado, "confirmada");
  verificado("La API devuelve estado: confirmada");
  await web.enviar(`/reservas/${idB}/eliminar`, 303, { confirmar: "si" });
  await web.probar("GET", `/reservas/${idB}`, 404);

  iniciarSeccion("4. Consulta privada de la cuenta creadora");
  const creador = await api.probar("GET", `${rutaA}/creador`, 200);
  assert.deepEqual(creador.datos.creador, usuarioA);
  verificado("Solo id y email de A");
  const paginaCreador = `/reservas/${deBeto.id}/creador`;
  const vista = await web.probar("GET", paginaCreador, 200);
  assert.ok(vista.datos.includes(cuentaB.email));
  verificado("Muestra el email de B");
  await web.probar("GET", `/reservas/${deAna.id}/creador`, 403);
  await visitante.probar("GET", `${rutaA}/creador`, 401);

  iniciarSeccion("5. Operaciones ajenas con cuerpos válidos");
  const antesA = await obtener(deAna.id);
  const antesB = await obtener(deBeto.id);
  const ajenaWeb = `/reservas/${deAna.id}`;
  const listado = (await web.probar("GET", "/reservas?q=Ana+Uno", 200)).datos;
  assert.ok(!listado.includes(`${ajenaWeb}/editar`));
  verificado("Sin acciones en la reserva de A");
  for (const accion of ["editar", "estado", "eliminar"]) {
    await web.probar("GET", `${ajenaWeb}/${accion}`, 403);
  }
  for (const [accion, campos] of [
    ["editar", { ...completaA, personas: "6" }],
    ["estado", { estado: "pendiente" }],
    ["eliminar", { confirmar: "si" }],
  ]) {
    await web.enviar(`${ajenaWeb}/${accion}`, 403, campos);
    assert.deepEqual(await obtener(deAna.id), antesA);
    verificado("Reserva de A sin cambios");
  }
  const rutaB = `/api/reservas/${deBeto.id}`;
  for (const [metodo, json] of [
    ["PUT", completaA],
    ["PATCH", { personas: 6 }],
    ["DELETE"],
  ]) {
    await api.escribir(metodo, rutaB, 403, json);
    assert.deepEqual(await obtener(deBeto.id), antesB);
    verificado("Reserva de B sin cambios");
  }
  await api.escribir("POST", "/api/auth/salir", 204);
  api.usarNombre("sin sesión");
  await ingresarApi(cuentaB, "B");
  for (const [metodo, json] of [
    ["PUT", { ...completaA, personas: 6 }],
    ["PATCH", { estado: "pendiente" }],
    ["DELETE"],
  ]) {
    await api.escribir(metodo, rutaA, 403, json);
    assert.deepEqual(await obtener(deAna.id), antesA);
    verificado("Reserva de A sin cambios");
  }

  iniciarSeccion("6. Token ausente y escrituras sin sesión");
  const total = (await buscar("")).length;
  await api.probar("PATCH", rutaB, 403, { json: { personas: 6 } });
  verificado("Sin token, aunque la reserva es propia");
  await web.probar("POST", `/reservas/${deBeto.id}/estado`, 403, {
    form: { estado: "confirmada" },
  });
  verificado("Sin campo oculto, aunque la reserva es propia");
  await visitante.escribir("POST", "/api/reservas", 401, nueva);
  verificado("Token anónimo válido, sin login");
  await visitante.escribir("DELETE", rutaA, 401);
  await visitanteWeb.probar("GET", `${ajenaWeb}/editar`, 303);
  await visitanteWeb.enviar(`${ajenaWeb}/eliminar`, 303, { confirmar: "si" });
  assert.deepEqual(await obtener(deAna.id), antesA);
  assert.deepEqual(await obtener(deBeto.id), antesB);
  assert.equal((await buscar("")).length, total);
  verificado("Va a /auth/login; reservas y total sin cambios");

  iniciarSeccion("7. Validaciones con sesión");
  await api.escribir("PATCH", rutaB, 400, { estado: "inventado" });
  await api.escribir("PATCH", rutaB, 400, { propietario: usuarioA.id });
  verificado("El propietario no es editable");
  const inexistente = `/api/reservas/${"f".repeat(24)}`;
  await api.escribir("PATCH", inexistente, 404, { personas: 1 });

  iniciarSeccion("8. Consultas públicas y cabeceras");
  const criterios = "q=ana&orden=personas-asc&limite=1&pagina=2";
  const consulta = await visitante.probar(
    "GET",
    `/api/reservas/consulta?${criterios}`,
    200,
  );
  assert.ok(consulta.datos.total >= 2 && consulta.datos.datos.length === 1);
  verificado(`Total ${consulta.datos.total}, una por página`);
  const publica = await visitanteWeb.probar(
    "GET",
    "/reservas?sala=Sala+Norte&limite=20",
    200,
  );
  assert.ok(!publica.datos.includes(cuentaA.email));
  assert.ok(!publica.datos.includes(cuentaB.email));
  verificado("Filtro por sala; sin emails de cuentas");
  assert.match(
    publica.cabeceras.get("content-security-policy"),
    /default-src 'self'/,
  );
  assert.equal(publica.cabeceras.get("x-content-type-options"), "nosniff");
  assert.equal(publica.cabeceras.get("x-powered-by"), null);
  await visitanteWeb.probar("GET", "/css/estilos.css", 200);
  verificado("Helmet presente y CSS disponible");

  iniciarSeccion("9. Clima: la web y la API muestran lo mismo");
  const { datos: clima } = await visitante.probar("GET", "/api/clima", 200);
  verificado(
    `${clima.fuente}: ${clima.hora}, ${clima.temperatura} ${clima.unidadTemperatura}, ${clima.viento} ${clima.unidadViento}`,
  );
  const vistaClima = await visitanteWeb.probar("GET", "/clima", 200);
  for (const valor of [
    clima.localidad,
    clima.hora,
    `${clima.temperatura} ${clima.unidadTemperatura}`,
    `${clima.viento} ${clima.unidadViento}`,
    clima.fuente,
    clima.aviso,
  ]) {
    assert.ok(vistaClima.datos.includes(valor), valor);
  }
  verificado(`Mismos valores. Rótulo: ${clima.aviso}`);

  iniciarSeccion("10. Límite de intentos compartido");
  const mala = { ...cuentaA, clave: "clave-incorrecta" };
  for (let intento = 1; intento <= 5; intento += 1) {
    if (intento % 2) {
      await visitante.escribir("POST", "/api/auth/login", 401, mala);
    } else await visitanteWeb.enviar("/auth/login", 401, mala);
    verificado(`Fallo ${intento}`);
  }
  await visitante.escribir("POST", "/api/auth/login", 429, mala);
  verificado("Sexto intento");
  await visitanteWeb.enviar("/auth/login", 429, cuentaA);
  verificado("Bloqueado también con la clave correcta");
  mostrarFilas();
  console.log("\nTodo correcto.");
}

main().catch((error) => {
  mostrarFilas();
  console.error("\nFALLÓ:", error.message);
  process.exitCode = 1;
});
