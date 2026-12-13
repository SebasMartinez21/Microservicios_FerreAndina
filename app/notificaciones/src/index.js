const express = require("express");
const path = require("path");

const db = require("./config/db");
const eventos = require("./servicios/eventos");
const { enviarRecuperacion } = require("./servicios/correo");
const { validarToken } = require("./middlewares/auth");
const { ErrorHttp } = require("./errores");

const app = express();
app.use(express.json());

// Documentación de la API (Swagger). Se ve desde el gateway en /api/notificaciones/api-docs
app.get("/api-docs", (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>API de Notificaciones - FerreAndina</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css">
</head>
<body>
  <div id="swagger"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>SwaggerUIBundle({ url: "/api/notificaciones/api-docs/openapi.yaml", dom_id: "#swagger" });</script>
</body>
</html>`);
});
app.get("/api-docs/openapi.yaml", (req, res) => res.sendFile(path.join(__dirname, "..", "openapi.yaml")));

// Esta cabecera solo se agrega desde el flujo de recuperación del Gateway.
app.post("/interno/recuperacion", async (req, res) => {
  if (!process.env.GATEWAY_TOKEN || req.get("X-Recuperacion-Token") !== process.env.GATEWAY_TOKEN) {
    console.warn("[Recuperacion] Rechazado (401): X-Recuperacion-Token inválido o GATEWAY_TOKEN ausente");
    return res.sendStatus(401);
  }
  const { correo, token } = req.body ?? {};
  if (typeof correo !== "string" || typeof token !== "string" || !/^[a-zA-Z0-9]{64}$/.test(token)) {
    console.warn("[Recuperacion] Datos inválidos (400)", { correo });
    return res.sendStatus(400);
  }
  try {
    console.log(`[Recuperacion] Enviando correo a ${correo}...`);
    const enviado = await enviarRecuperacion(correo, token);
    if (!enviado) {
      console.warn("[Recuperacion] No enviado (503): falta configurar SMTP_HOST en el contenedor");
      return res.sendStatus(503);
    }
    console.log(`[Recuperacion] Correo enviado correctamente a ${correo}`);
    return res.sendStatus(204);
  } catch (error) {
    console.error("[Recuperacion] Falló el envío SMTP:", error.code, error.message, error.response || "");
    return res.sendStatus(502);
  }
});

app.use(validarToken);

app.get("/health", (req, res) => res.json({ estado: "ok" }));
app.use("/alertas", require("./rutas/alertas"));
app.use("/preferencias", require("./rutas/preferencias"));

// Ruta que no existe
app.use((req, res) => res.status(404).json({ codigo: "NO_ENCONTRADO", mensaje: "Ruta no encontrada" }));

// Cualquier error no controlado
app.use((error, req, res, next) => {
  if (error instanceof ErrorHttp) return res.status(error.estado).json({ codigo: error.codigo, mensaje: error.message });
  if (error.type === "entity.parse.failed") return res.status(400).json({ codigo: "DATOS_INVALIDOS", mensaje: "El cuerpo no es un JSON válido" });
  console.log(error);
  res.status(500).json({ codigo: "ERROR_INTERNO", mensaje: "Error interno del servidor" });
});

const PUERTO = process.env.PORT || 3000;
async function arrancar() {
  await db.conectar();
  app.listen(PUERTO, () => console.log("Notificaciones escuchando en el puerto " + PUERTO));
  eventos.iniciar();
}
arrancar();
