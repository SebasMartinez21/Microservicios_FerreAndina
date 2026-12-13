const db = require("../config/db");
const { ErrorHttp } = require("../errores");

// Consultas SQL de la tabla stock

function formato(fila) {
  return {
    productoId: fila.producto_id,
    bodegaId: fila.bodega_id,
    cantidad: fila.cantidad,
    stockMinimo: fila.stock_minimo,
  };
}

async function listarPorBodega({ bodegaId, bajoMinimo, pagina, limite }) {
  let where = " WHERE bodega_id = ?";
  if (bajoMinimo) where += " AND cantidad < stock_minimo";

  const [[{ total }]] = await db.query("SELECT COUNT(*) AS total FROM stock" + where, [bodegaId]);
  const [filas] = await db.query(
    "SELECT * FROM stock" + where + " ORDER BY producto_id LIMIT ? OFFSET ?",
    [bodegaId, limite, (pagina - 1) * limite]
  );
  return { total, datos: filas.map(formato) };
}

async function listarPorProducto(productoId) {
  const [filas] = await db.query(
    "SELECT stock.* FROM stock JOIN bodegas ON bodegas.id = stock.bodega_id WHERE producto_id = ? AND bodegas.activa = 1 ORDER BY bodega_id",
    [productoId]
  );
  return filas.map(formato);
}

// Crea la fila si no existía y fija el mínimo
async function fijarMinimo(productoId, bodegaId, stockMinimo) {
  await db.query(
    `INSERT INTO stock (producto_id, bodega_id, stock_minimo) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE stock_minimo = VALUES(stock_minimo)`,
    [productoId, bodegaId, stockMinimo]
  );
  const [filas] = await db.query("SELECT * FROM stock WHERE producto_id = ? AND bodega_id = ?", [productoId, bodegaId]);
  return formato(filas[0]);
}

// Bloquea la fila (producto, bodega) dentro de la transacción y la devuelve.
// El INSERT ... ON DUPLICATE KEY crea la fila si no existe y, si existe, toma de una vez el candado
// EXCLUSIVO sin cambiar datos. Antes se usaba INSERT IGNORE, que sobre una fila existente toma un
// candado COMPARTIDO: dos movimientos lo tenían a la vez, ninguno podía subirlo a exclusivo en el
// UPDATE y MySQL cortaba a uno con deadlock (1213).
async function bloquear(conexion, productoId, bodegaId) {
  await conexion.query(
    "INSERT INTO stock (producto_id, bodega_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE version = version",
    [productoId, bodegaId]
  );
  const [[fila]] = await conexion.query(
    "SELECT cantidad, stock_minimo, version FROM stock WHERE producto_id = ? AND bodega_id = ? FOR UPDATE",
    [productoId, bodegaId]
  );
  return fila;
}

// Suma (o resta, si cambio es negativo) unidades al saldo de una bodega.
// Se llama dentro de la transacción del movimiento.
// Bloqueo pesimista: la fila queda bloqueada hasta el commit, así que nadie más la cambia en medio.
async function aplicarCambio(conexion, productoId, bodegaId, cambio) {
  const fila = await bloquear(conexion, productoId, bodegaId);

  const saldo = fila.cantidad + cambio;
  if (saldo < 0) {
    throw new ErrorHttp(409, "STOCK_INSUFICIENTE", `La bodega ${bodegaId} solo tiene ${fila.cantidad} unidades`);
  }

  await conexion.query(
    "UPDATE stock SET cantidad = ?, version = version + 1 WHERE producto_id = ? AND bodega_id = ?",
    [saldo, productoId, bodegaId]
  );

  return { bodegaId, saldoAnterior: fila.cantidad, saldo, stockMinimo: fila.stock_minimo };
}

// Stock del producto en las demás bodegas activas, para buscar una con excedente (RF16)
async function enOtrasBodegas(productoId, bodegaId) {
  const [filas] = await db.query(
    `SELECT stock.* FROM stock JOIN bodegas ON bodegas.id = stock.bodega_id
     WHERE producto_id = ? AND bodega_id <> ? AND bodegas.activa = 1`,
    [productoId, bodegaId]
  );
  return filas.map(formato);
}

module.exports = { listarPorBodega, listarPorProducto, fijarMinimo, bloquear, aplicarCambio, enOtrasBodegas };
