function leerConfiguracion(entorno = process.env) {
  const puerto = Number(entorno.PORT ?? 3000);

  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
    throw new Error("PORT debe ser un entero entre 1 y 65535");
  }

  const modoClima = entorno.CLIMA_MODO ?? "local";
  if (!["local", "externo"].includes(modoClima)) {
    throw new Error("CLIMA_MODO debe ser local o externo");
  }

  const formatoRegistro =
    entorno.NODE_ENV === "production" ? "combined" : "dev";

  return {
    puerto,
    formatoRegistro,
    modoClima,
    enProduccion: entorno.NODE_ENV === "production",
  };
}

function leerUriMongo(entorno = process.env) {
  const uri = entorno.MONGODB_URI;
  if (!uri || !uri.startsWith("mongodb+srv://")) {
    throw new Error("Falta MONGODB_URI o su formato no es correcto.");
  }
  return uri;
}

function leerSecretoSesion(entorno = process.env) {
  const secreto = entorno.SESSION_SECRET;
  if (!secreto || secreto.length < 32) {
    throw new Error("Falta SESSION_SECRET o tiene menos de 32 caracteres.");
  }
  return secreto;
}

module.exports = { leerConfiguracion, leerUriMongo, leerSecretoSesion };
