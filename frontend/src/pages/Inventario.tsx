import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Plus,
  RefreshCw,
  Search,
  TriangleAlert,
  Warehouse,
  FileBarChart,
} from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Movimiento, Producto, StockBajo } from "../services/tipos";
import { formatoFechaHora, formatoNumero, mensajeError } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo } from "../components/Campos";
import { useFormulario } from "../services/validacion";
import InformeModal from "../components/InformeModal";
import { informeInventario } from "../services/informes";
import type { Tono } from "../components/Comunes";

type Pestana = "STOCK" | "MOVIMIENTOS";

const tonoMotivo: Record<string, Tono> = {
  COMPRA: "azul",
  VENTA: "verde",
  AJUSTE: "ambar",
  ANULACION_COMPRA: "rojo",
  ANULACION_VENTA: "rojo",
};

const textoMotivo: Record<string, string> = {
  COMPRA: "Compra",
  VENTA: "Venta",
  AJUSTE: "Ajuste",
  ANULACION_COMPRA: "Anulación de compra",
  ANULACION_VENTA: "Anulación de venta",
};

export default function Inventario() {
  // Stock bajo y movimientos: todos los roles. Ajustes: solo encargado.
  const perfil = usePerfil();
  const esAdmin = perfil?.rol === "ADMINISTRADOR";
  const veMovimientos = Boolean(perfil);
  const puedeAjustar = perfil?.rol === "ENCARGADO_INVENTARIO";

  const [pestana, setPestana] = useState<Pestana>("STOCK");
  const [stockBajo, setStockBajo] = useState<StockBajo[]>([]);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);

  const [filtroProducto, setFiltroProducto] = useState("");
  const [limite, setLimite] = useState("100");
  const [busqueda, setBusqueda] = useState("");

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [informeAbierto, setInformeAbierto] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);

  const cargar = useCallback(async (silencioso = false) => {
    if (!perfil) return;
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const [stock, movs, prods] = await Promise.allSettled([
        api.get<StockBajo[]>("/inventario/stock-bajo"),
        veMovimientos
          ? api.get<Movimiento[]>("/inventario/movimientos", {
              params: {
                id_producto: filtroProducto || undefined,
                limite: Number(limite),
              },
            })
          : Promise.reject(),
        api.get<Producto[]>("/productos/", { params: { solo_activos: false } }),
      ]);

      if (stock.status === "rejected") throw stock.reason;
      setStockBajo(stock.value.data);
      if (movs.status === "fulfilled") setMovimientos(movs.value.data);
      if (prods.status === "fulfilled") setProductos(prods.value.data);
    } catch (errorApi: unknown) {
      if (!silencioso) setError(mensajeError(errorApi));
    } finally {
      setCargando(false);
    }
  }, [perfil, veMovimientos, filtroProducto, limite]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Se actualiza solo cada 30 segundos y al volver a la pestaña.
  useAutoRefresco(() => void cargar(true));

  const productoPorId = useMemo(() => new Map(productos.map((p) => [p.id_producto, p])), [productos]);

  // Stock que quedó después de cada movimiento. Se parte del stock actual del producto y se
  // recorren sus movimientos del más nuevo al más viejo, deshaciendo cada uno para llegar al anterior.
  const stockTrasMovimiento = useMemo(() => {
    const resultado = new Map<number, number>();
    const corriente = new Map<number, number>();

    [...movimientos]
      .sort((a, b) => b.id_movimiento - a.id_movimiento)
      .forEach((m) => {
        const producto = productoPorId.get(m.id_producto);
        if (!producto) return;

        const despues = corriente.get(m.id_producto) ?? producto.stock;
        resultado.set(m.id_movimiento, despues);
        corriente.set(m.id_producto, m.tipo === "ENTRADA" ? despues - m.cantidad : despues + m.cantidad);
      });

    return resultado;
  }, [movimientos, productoPorId]);

  // Validación en vivo del ajuste: la cantidad no puede ser mayor al stock cuando es una salida.
  const f = useFormulario<{ producto: string; tipo: string; cantidad: string; observacion: string }>(
    { producto: "", tipo: "ENTRADA", cantidad: "1", observacion: "" },
    {
      producto: { etiqueta: "Producto", tipo: "seleccion", requerido: true },
      tipo: { etiqueta: "Tipo de ajuste", tipo: "seleccion", requerido: true },
      cantidad: {
        etiqueta: "Cantidad",
        tipo: "entero",
        requerido: true,
        min: 1,
        max: 1_000_000,
        validar: (valor, todos) => {
          const producto = productoPorId.get(Number(todos.producto));
          return todos.tipo === "SALIDA" && producto && Number(valor) > producto.stock ? `Solo hay ${producto.stock} unidades en stock` : "";
        },
      },
      observacion: { etiqueta: "Observación", requerido: true, minLen: 3, maxLen: 255 },
    }
  );

  const stockVisible = useMemo(() => {
    return stockBajo.filter((p) =>
      coincide(busqueda, [p.codigo, p.nombre, p.categoria, p.stock, p.stock_minimo, p.stock === 0 ? "Agotado" : "Por reponer"])
    );
  }, [stockBajo, busqueda]);

  const agotados = stockBajo.filter((p) => p.stock === 0).length;
  const activos = productos.filter((p) => p.estado === 1);
  const unidades = activos.reduce((suma, p) => suma + p.stock, 0);

  function abrirAjuste() {
    setError("");
    setMensaje("");
    setErrorModal("");
    f.reiniciar({ producto: "", tipo: "ENTRADA", cantidad: "1", observacion: "" });
    setModalAbierto(true);
  }

  const cerrarModal = useCallback(() => setModalAbierto(false), []);

  async function guardarAjuste(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorModal("");

    if (!f.validar()) return;

    const unidadesAjuste = Number(f.valores.cantidad);

    setGuardando(true);

    try {
      await api.post("/inventario/ajuste", {
        id_producto: Number(f.valores.producto),
        tipo: f.valores.tipo,
        cantidad: unidadesAjuste,
        observacion: f.valores.observacion.trim(),
      });
      setModalAbierto(false);
      setMensaje("Ajuste de inventario registrado exitosamente.");
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  const productoSeleccionado = productoPorId.get(Number(f.valores.producto));

  return (
    <div className="ts-pagina">
      <Encabezado seccion="Catálogo" titulo="Inventario" descripcion="Vigila el stock y revisa cada entrada y salida de mercancía.">
        {esAdmin && (
          <button type="button" className="ts-boton ts-boton-secundario" onClick={() => setInformeAbierto(true)}>
            <FileBarChart size={17} />
            Reportes
          </button>
        )}
        <button type="button" className="ts-boton ts-boton-secundario" onClick={() => void cargar()} disabled={cargando}>
          <RefreshCw size={17} className={cargando ? "ts-girando" : ""} />
          Actualizar
        </button>
        {puedeAjustar && (
          <button type="button" className="ts-boton ts-boton-primario" onClick={abrirAjuste}>
            <Plus size={18} />
            Ajuste de stock
          </button>
        )}
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Unidades en stock" valor={formatoNumero(unidades)} detalle={`${activos.length} productos activos`} Icono={Boxes} tono="azul" />
        <Indicador etiqueta="Stock bajo" valor={formatoNumero(stockBajo.length)} detalle="En o bajo el mínimo" Icono={TriangleAlert} tono={stockBajo.length ? "ambar" : "verde"} />
        <Indicador etiqueta="Agotados" valor={formatoNumero(agotados)} detalle="Sin unidades disponibles" Icono={Warehouse} tono={agotados ? "rojo" : "gris"} />
      </section>

      {veMovimientos && (
        <div className="ts-pestanas" role="tablist">
          <button type="button" role="tab" aria-selected={pestana === "STOCK"} className={pestana === "STOCK" ? "ts-pestana-activa" : ""} onClick={() => setPestana("STOCK")}>
            Stock bajo
          </button>
          <button type="button" role="tab" aria-selected={pestana === "MOVIMIENTOS"} className={pestana === "MOVIMIENTOS" ? "ts-pestana-activa" : ""} onClick={() => setPestana("MOVIMIENTOS")}>
            Movimientos
          </button>
        </div>
      )}

      {pestana === "STOCK" || !veMovimientos ? (
        <section className="ts-panel">
          <div className="ts-herramientas">
            <label className="ts-buscador">
              <Search size={17} />
              <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar en cualquier campo..." />
            </label>
          </div>

          {cargando ? (
            <Cargando texto="Cargando inventario" />
          ) : stockVisible.length === 0 ? (
            <Vacio Icono={Boxes} titulo="Sin productos con stock bajo" texto="Todos los productos están por encima de su stock mínimo." />
          ) : (
            <div className="ts-tabla-envoltura">
              <table className="ts-tabla">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Producto</th>
                    <th>Categoría</th>
                    <th className="ts-num">Stock</th>
                    <th className="ts-num">Mínimo</th>
                    <th>Situación</th>
                  </tr>
                </thead>
                <tbody>
                  {stockVisible.map((p) => (
                    <tr key={p.id_producto}>
                      <td className="ts-mono">{p.codigo}</td>
                      <td>
                        <strong>{p.nombre}</strong>
                      </td>
                      <td>{p.categoria}</td>
                      <td className="ts-num">{formatoNumero(p.stock)}</td>
                      <td className="ts-num">{formatoNumero(p.stock_minimo)}</td>
                      <td>
                        <Insignia tono={p.stock === 0 ? "rojo" : "ambar"}>{p.stock === 0 ? "Agotado" : "Por reponer"}</Insignia>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="ts-panel">
          <div className="ts-herramientas">
            <select className="ts-select" value={filtroProducto} onChange={(e) => setFiltroProducto(e.target.value)} aria-label="Filtrar por producto">
              <option value="">Todos los productos</option>
              {productos.map((p) => (
                <option key={p.id_producto} value={p.id_producto}>
                  {p.codigo} · {p.nombre}
                </option>
              ))}
            </select>

            <select className="ts-select" value={limite} onChange={(e) => setLimite(e.target.value)} aria-label="Cantidad de movimientos">
              <option value="50">Últimos 50</option>
              <option value="100">Últimos 100</option>
              <option value="200">Últimos 200</option>
              <option value="500">Últimos 500</option>
            </select>
          </div>

          {cargando ? (
            <Cargando texto="Cargando movimientos" />
          ) : movimientos.length === 0 ? (
            <Vacio Icono={Warehouse} titulo="Sin movimientos" texto="Aún no hay movimientos de inventario para este filtro." />
          ) : (
            <div className="ts-tabla-envoltura">
              <table className="ts-tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Producto</th>
                    <th>Tipo</th>
                    <th className="ts-num">Cantidad</th>
                    <th className="ts-num">Stock resultante</th>
                    <th>Motivo</th>
                    <th>Observación</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.map((m) => {
                    const stockTras = stockTrasMovimiento.get(m.id_movimiento);
                    return (
                      <tr key={m.id_movimiento}>
                        <td>{formatoFechaHora(m.fecha)}</td>
                        <td>{productoPorId.get(m.id_producto)?.nombre ?? `Producto #${m.id_producto}`}</td>
                        <td>
                          <span className={`ts-tipo-mov ${m.tipo === "ENTRADA" ? "ts-entrada" : "ts-salida"}`}>
                            {m.tipo === "ENTRADA" ? <ArrowDownToLine size={15} /> : <ArrowUpFromLine size={15} />}
                            {m.tipo === "ENTRADA" ? "Entrada" : "Salida"}
                          </span>
                        </td>
                        <td className="ts-num">{formatoNumero(m.cantidad)}</td>
                        <td className="ts-num">
                          <strong>{stockTras === undefined ? "—" : formatoNumero(stockTras)}</strong>
                        </td>
                        <td>
                          <Insignia tono={tonoMotivo[m.motivo] ?? "gris"}>
                            {textoMotivo[m.motivo] ?? m.motivo}
                            {m.id_compra ? ` #${m.id_compra}` : m.id_venta ? ` #${m.id_venta}` : ""}
                          </Insignia>
                        </td>
                        <td>{m.observacion || "—"}</td>
                        <td>
                          <Insignia tono={m.estado === "REGISTRADO" ? "verde" : "gris"}>{m.estado === "REGISTRADO" ? "Registrado" : "Anulado"}</Insignia>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {modalAbierto && (
        <Modal titulo="Ajuste de stock" subtitulo="Úsalo para daños, pérdidas o diferencias de conteo físico." alCerrar={cerrarModal}>
          <form onSubmit={guardarAjuste} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />

              <div className="ts-formulario">
                <Campo
                  etiqueta="Producto"
                  ancho
                  control="select"
                  textoVacio="Selecciona un producto..."
                  opciones={activos.map((p) => ({ valor: String(p.id_producto), texto: `${p.codigo} · ${p.nombre} (stock ${p.stock})` }))}
                  {...f.campo("producto")}
                />
                <Campo
                  etiqueta="Tipo de ajuste"
                  control="select"
                  textoVacio="Selecciona el tipo..."
                  opciones={[
                    { valor: "ENTRADA", texto: "Entrada (suma stock)" },
                    { valor: "SALIDA", texto: "Salida (resta stock)" },
                  ]}
                  {...f.campo("tipo")}
                />
                <Campo etiqueta="Cantidad" {...f.campo("cantidad")} />
                <Campo
                  etiqueta="Observación (obligatoria)"
                  ancho
                  control="textarea"
                  filas={3}
                  placeholder="Ej. Producto dañado en bodega"
                  {...f.campo("observacion")}
                />
              </div>

              {productoSeleccionado && (
                <p className="ts-nota">
                  Stock actual: <strong>{productoSeleccionado.stock}</strong> → quedaría en{" "}
                  <strong>
                    {Math.max(
                      f.valores.tipo === "ENTRADA"
                        ? productoSeleccionado.stock + (Number(f.valores.cantidad) || 0)
                        : productoSeleccionado.stock - (Number(f.valores.cantidad) || 0),
                      0
                    )}
                  </strong>
                </p>
              )}
            </div>

            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarModal}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Guardando..." : "Registrar ajuste"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {esAdmin && informeAbierto && (
        <InformeModal
          definicion={informeInventario({ productos, stockBajo, veMovimientos: Boolean(veMovimientos) })}
          alCerrar={() => setInformeAbierto(false)}
        />
      )}
    </div>
  );
}