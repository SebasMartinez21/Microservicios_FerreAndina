const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

// Envío de correos con reintentos (máximo 3 intentos por destinatario).
// Si no hay servidor SMTP configurado, usa el transporte jsonTransport de Nodemailer
// y deja constancia en los logs del contenedor.

const MAX_INTENTOS = 3;
const LOGO_PATH = path.join(__dirname, "..", "..", "assets", "logo-isotipo.png");
const LOGO_CID = "ferreandina-logo@ferreandina.com";

const smtpHost = (process.env.SMTP_HOST || "").trim();
const smtpPort = Number((process.env.SMTP_PORT || "587").trim()) || 587;
const smtpUser = (process.env.SMTP_USER || "").trim();
const smtpPass = (process.env.SMTP_PASS || "").replace(/\s+/g, "");
const rawFrom = (process.env.MAIL_FROM || smtpUser || "alertas@ferreandina.com").trim();
const mailFrom = rawFrom.includes("<") ? rawFrom : `FerreAndina S.A.S. <${rawFrom}>`;

if (smtpHost) {
  console.log(`[SMTP] Configurado: ${smtpHost}:${smtpPort} (usuario: ${smtpUser || "sin-auth"})`);
} else {
  console.warn("[SMTP] Desactivado: SMTP_HOST no está definido. Los correos de recuperación devolverán 503.");
}

const transporter = smtpHost
  ? nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      family: 4, // Evita fallos IPv6 (ENETUNREACH) dentro de contenedores Docker / Minikube
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
      auth: smtpUser ? { user: smtpUser, pass: smtpPass } : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });

function escaparHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function adjuntosLogo() {
  if (!fs.existsSync(LOGO_PATH)) return [];
  return [
    {
      filename: "logo-ferreandina.png",
      path: LOGO_PATH,
      cid: LOGO_CID,
      contentType: "image/png",
      contentDisposition: "inline",
    },
  ];
}

function renderPlantillaHtml({ etiqueta, colorEtiqueta, titulo, contenidoHtml, pieNota }) {
  const tieneLogo = fs.existsSync(LOGO_PATH);
  const bloqueLogo = tieneLogo
    ? `<img src="cid:${LOGO_CID}" alt="FerreAndina" width="72" height="34" style="display:block;border:0;width:72px;height:34px;" />`
    : "";

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escaparHtml(titulo)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
          <!-- Cabecera corporativa -->
          <tr>
            <td style="background:linear-gradient(135deg,#24364a 0%,#354c66 100%);background-color:#24364a;padding:22px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  ${tieneLogo ? `<td width="84" valign="middle" style="padding-right:12px;">${bloqueLogo}</td>` : ""}
                  <td valign="middle">
                    <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;line-height:1.2;">
                      Ferre<span style="color:#7dd3fc;">Andina</span> S.A.S.
                    </div>
                    <div style="margin-top:3px;font-size:11px;font-family:Consolas,Monaco,'Courier New',monospace;letter-spacing:0.12em;text-transform:uppercase;color:#cbd5e1;">
                      Control de Inventarios · Eje Cafetero
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Cuerpo -->
          <tr>
            <td style="padding:28px;">
              <div style="display:inline-block;padding:4px 10px;border-radius:4px;background-color:${colorEtiqueta}18;border:1px solid ${colorEtiqueta}40;color:${colorEtiqueta};font-size:11px;font-weight:700;font-family:Consolas,Monaco,'Courier New',monospace;letter-spacing:0.06em;text-transform:uppercase;">
                ${escaparHtml(etiqueta)}
              </div>
              <h1 style="margin:14px 0 12px 0;font-size:20px;font-weight:700;color:#0f172a;line-height:1.3;">
                ${escaparHtml(titulo)}
              </h1>
              ${contenidoHtml}
            </td>
          </tr>

          <!-- Pie -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                ${escaparHtml(pieNota)}
              </p>
              <p style="margin:8px 0 0 0;font-size:11px;font-family:Consolas,Monaco,'Courier New',monospace;color:#94a3b8;">
                FerreAndina S.A.S. · Manizales · Pereira · Armenia
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function armarMensaje(alerta) {
  const producto = escaparHtml(alerta.productoNombre || "Producto");
  const bodega = escaparHtml(alerta.bodegaId ?? "—");

  if (alerta.tipo === "ORDEN_SUGERIDA") {
    const refId = escaparHtml(alerta.referencia?.id ?? "—");
    return {
      asunto: `[FerreAndina] Orden de compra sugerida - ${alerta.productoNombre}`,
      texto: `Se generó una orden de compra sugerida en borrador (ID ${alerta.referencia?.id}) para el producto ${alerta.productoNombre} en la bodega ${alerta.bodegaId}.`,
      html: renderPlantillaHtml({
        etiqueta: "Orden de compra sugerida",
        colorEtiqueta: "#2563eb",
        titulo: "Reabastecimiento automático en borrador",
        contenidoHtml: `
          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
            Se generó una orden de compra sugerida en estado <strong>BORRADOR</strong> lista para revisión en el módulo de Compras.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:12px 16px;font-size:13px;color:#334155;">
            <tr><td style="padding:4px 0;color:#64748b;">Producto</td><td align="right" style="padding:4px 0;font-weight:600;color:#0f172a;">${producto}</td></tr>
            <tr><td style="padding:4px 0;color:#64748b;">Bodega ID</td><td align="right" style="padding:4px 0;font-family:Consolas,monospace;font-weight:600;">#${bodega}</td></tr>
            <tr><td style="padding:4px 0;color:#64748b;">Orden borrador</td><td align="right" style="padding:4px 0;font-family:Consolas,monospace;font-weight:600;color:#2563eb;">#${refId}</td></tr>
          </table>`,
        pieNota: "Notificación automática generada por el bus de eventos de FerreAndina.",
      }),
    };
  }

  if (alerta.tipo === "TRASLADO_SUGERIDO") {
    const refId = escaparHtml(alerta.referencia?.id ?? "—");
    return {
      asunto: `[FerreAndina] Stock bajo con traslado sugerido - ${alerta.productoNombre}`,
      texto: `El producto ${alerta.productoNombre} en la bodega ${alerta.bodegaId} bajó a ${alerta.stockActual} (mínimo ${alerta.stockMinimo}). Se creó la sugerencia de traslado #${alerta.referencia?.id}.`,
      html: renderPlantillaHtml({
        etiqueta: "Traslado sugerido RF16",
        colorEtiqueta: "#d97706",
        titulo: "Stock bajo con excedente disponible en otra sede",
        contenidoHtml: `
          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
            El inventario bajó del mínimo configurado y se detectó excedente trasladable desde otra bodega del Eje Cafetero.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:12px 16px;font-size:13px;color:#334155;">
            <tr><td style="padding:4px 0;color:#78350f;">Producto</td><td align="right" style="padding:4px 0;font-weight:600;color:#0f172a;">${producto}</td></tr>
            <tr><td style="padding:4px 0;color:#78350f;">Bodega destino</td><td align="right" style="padding:4px 0;font-family:Consolas,monospace;font-weight:600;">#${bodega}</td></tr>
            <tr><td style="padding:4px 0;color:#78350f;">Stock actual / mínimo</td><td align="right" style="padding:4px 0;font-family:Consolas,monospace;font-weight:600;color:#b45309;">${escaparHtml(alerta.stockActual)} / ${escaparHtml(alerta.stockMinimo)}</td></tr>
            <tr><td style="padding:4px 0;color:#78350f;">Sugerencia</td><td align="right" style="padding:4px 0;font-family:Consolas,monospace;font-weight:600;">#${refId}</td></tr>
          </table>`,
        pieNota: "Puedes aprobar o descartar esta sugerencia desde el módulo de Inventario.",
      }),
    };
  }

  return {
    asunto: `[FerreAndina] Alerta de stock bajo - ${alerta.productoNombre}`,
    texto: `El producto ${alerta.productoNombre} en la bodega ${alerta.bodegaId} bajó a ${alerta.stockActual} unidades (mínimo ${alerta.stockMinimo}).`,
    html: renderPlantillaHtml({
      etiqueta: "Alerta de stock bajo",
      colorEtiqueta: "#dc2626",
      titulo: "Producto por debajo del mínimo operativo",
      contenidoHtml: `
        <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
          Se registró un quiebre de stock que requiere atención en la operación de bodega.
        </p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:12px 16px;font-size:13px;color:#334155;">
          <tr><td style="padding:4px 0;color:#991b1b;">Producto</td><td align="right" style="padding:4px 0;font-weight:600;color:#0f172a;">${producto}</td></tr>
          <tr><td style="padding:4px 0;color:#991b1b;">Bodega ID</td><td align="right" style="padding:4px 0;font-family:Consolas,monospace;font-weight:600;">#${bodega}</td></tr>
          <tr><td style="padding:4px 0;color:#991b1b;">Stock actual / mínimo</td><td align="right" style="padding:4px 0;font-family:Consolas,monospace;font-weight:700;color:#dc2626;">${escaparHtml(alerta.stockActual)} / ${escaparHtml(alerta.stockMinimo)}</td></tr>
        </table>`,
      pieNota: "Notificación automática generada por el sistema de alertas de FerreAndina.",
    }),
  };
}

async function enviarConReintentos(destinatario, alerta) {
  const { asunto, texto, html } = armarMensaje(alerta);
  let intentos = 0;
  let ultimoError = null;

  while (intentos < MAX_INTENTOS) {
    intentos++;
    try {
      await transporter.sendMail({
        from: mailFrom,
        to: destinatario,
        subject: asunto,
        text: texto,
        html,
        attachments: adjuntosLogo(),
      });
      console.log(`Correo enviado a ${destinatario}: ${asunto}`);
      return {
        destinatario,
        estado: "ENVIADO",
        intentos,
        ultimo_error: null,
        enviado_en: new Date(),
      };
    } catch (error) {
      ultimoError = error.message;
    }
  }

  return {
    destinatario,
    estado: "FALLIDO",
    intentos,
    ultimo_error: ultimoError,
    enviado_en: null,
  };
}

async function enviarRecuperacion(correo, token) {
  if (!smtpHost) return false;

  const html = renderPlantillaHtml({
    etiqueta: "Seguridad de cuenta",
    colorEtiqueta: "#2563eb",
    titulo: "Código para restablecer tu contraseña",
    contenidoHtml: `
      <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#334155;">
        Recibimos una solicitud para restablecer la contraseña de tu cuenta corporativa en <strong>FerreAndina S.A.S.</strong>
      </p>
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#475569;">
        Copia y pega este token de un solo uso:
      </p>
      <div style="background-color:#f8fafc;border:1.5px dashed #3b82f6;border-radius:8px;padding:16px;text-align:center;margin-bottom:18px;">
        <span style="font-family:Consolas,Monaco,'Courier New',monospace;font-size:14px;font-weight:700;letter-spacing:0.04em;color:#0f172a;word-break:break-all;user-select:all;">
          ${escaparHtml(token)}
        </span>
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eff6ff;border-left:3px solid #2563eb;border-radius:4px;padding:10px 14px;">
        <tr>
          <td style="font-size:12px;line-height:1.5;color:#1e3a8a;">
            <strong>Importante:</strong> este código vence en <strong>1 hora</strong> y solo puede utilizarse una vez. Ingrésalo en la pantalla <em>Definir nueva contraseña</em> junto con tu nueva clave (mín. 8 caracteres).
          </td>
        </tr>
      </table>`,
    pieNota: "Si no solicitaste este restablecimiento, puedes ignorar este correo de forma segura; tu contraseña actual no cambiará.",
  });

  await transporter.sendMail({
    from: mailFrom,
    to: correo,
    subject: "Restablece tu contraseña · FerreAndina S.A.S.",
    text: `Tu código para restablecer la contraseña en FerreAndina es: ${token}\nVence en una hora y es de un solo uso.`,
    html,
    attachments: adjuntosLogo(),
  });
  return true;
}

module.exports = { enviarConReintentos, enviarRecuperacion };
