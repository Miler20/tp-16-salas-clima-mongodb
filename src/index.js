const mongoose = require("mongoose");
const { leerConfiguracion, leerSecretoSesion } = require("./config/entorno");
const { crearAlmacenSesiones, crearSesiones } = require("./config/sesiones");
const {
  conectarBaseDatos,
  desconectarBaseDatos,
  mostrarErrorConexion,
} = require("./config/base-datos");
const { crearServicioReservasMongo } = require("./servicios/reservas-mongo");
const { crearServicioUsuarios } = require("./servicios/usuarios");
const { crearRepositorioUsuariosMongo } = require("./servicios/usuarios-mongo");
const { crearServicioClima } = require("./servicios/clima");
const { crearApp } = require("./app");

async function main() {
  const { puerto, formatoRegistro, modoClima, enProduccion } =
    leerConfiguracion();
  const secreto = leerSecretoSesion();
  await conectarBaseDatos(); // Primero conectamos, después abrimos la página.
  const servicioReservas = crearServicioReservasMongo();
  const repositorioUsuarios = crearRepositorioUsuariosMongo();
  await repositorioUsuarios.preparar(); // El índice existe antes de escuchar.
  const sesiones = crearSesiones({
    almacen: crearAlmacenSesiones(mongoose.connection),
    secreto,
    segura: enProduccion,
  });
  const app = crearApp({
    servicioReservas,
    servicioUsuarios: crearServicioUsuarios(repositorioUsuarios),
    servicioClima: crearServicioClima({ modo: modoClima }),
    sesiones,
    formatoRegistro,
    enProduccion,
  });
  const servidor = app.listen(puerto, () => {
    console.log(`Aplicación disponible en http://localhost:${puerto}`);
  });

  let cerrando = false;
  function cerrar() {
    if (cerrando) return;
    cerrando = true;
    servidor.close(async () => {
      try {
        await desconectarBaseDatos();
      } catch (error) {
        console.error("Error al cerrar:", error.name);
        process.exitCode = 1;
      }
    });
  }
  process.once("SIGINT", cerrar);
  process.once("SIGTERM", cerrar);
  servidor.on("error", (error) => {
    console.error("Error de servidor:", error.code);
    process.exitCode = 1;
    desconectarBaseDatos().catch(() => {
      process.exitCode = 1;
    });
  });
}

main().catch(async (error) => {
  if (/^(Falta|PORT|CLIMA_MODO)/.test(error.message))
    console.error(error.message);
  else mostrarErrorConexion(error);
  process.exitCode = 1;
  try {
    await desconectarBaseDatos();
  } catch (fallo) {
    console.error("Error al cerrar:", fallo.name);
  }
});
