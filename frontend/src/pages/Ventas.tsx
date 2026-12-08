import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Ban,
  CircleDollarSign,
  Eye,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  FileBarChart,
} from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Cliente, Producto, Usuario, Venta } from "../services/tipos";
import {
  IVA_PORCENTAJE,
  aNumero,
  formatoFechaHora,
  formatoMoneda,
  formatoNumero,
  mensajeError,
} from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useConfirmacion } from "../components/Confirmacion";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo, EntradaNumero } from "../components/Campos";
import { useFormulario, validarValor, type Regla } from "../services/validacion";
import InformeModal from "../components/InformeModal";
import { informeVentas } from "../services/informes";

type FiltroEstado = "" | "REGISTRADA" | "ANULADA";

interface LineaVenta {
  id_producto: number;
  cantidad: string;
}

export default function Ventas() {
  // Administrador y vendedor consultan (el vendedor solo ve las suyas). Registra: vendedor. Anula: administrador.
  const perfil = usePerfil();
  const { confirmar, dialogo } = useConfirmacion();
  const esAdmin = perfil?.rol === "ADMINISTRADOR";
  const esVendedor = perfil?.rol === "VENDEDOR";

  const [ventas, setVentas] = useState<Venta[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);

  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [busqueda, setBusqueda] = useState("");

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [informeAbierto, setInformeAbierto] = useState(false);

  const [detalle, setDetalle] = useState<Venta | null>(null);
  const [nuevaAbierta, setNuevaAbierta] = useState(false);
  const [lineas, setLineas] = useState<LineaVenta[]>([]);
  const [buscarProducto, setBuscarProducto] = useState("");

  const cargar = useCallback(async (silencioso = false) => {
    if (!perfil) return;
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const [vts, prods, clis, usrs] = await Promise.allSettled([
        api.get<Venta[]>("/ventas/", {
          params: {
            estado: filtroEstado || undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
          },
        }),
        api.get<Producto[]>("/productos/", { params: { solo_activos: false } }),
        api.get<Cliente[]>("/clientes/", { params: { solo_activos: false } }),
        perfil.rol === "ADMINISTRADOR" ? api.get<Usuario[]>("/usuarios/") : Promise.reject(),
      ]);

      if (vts.status === "rejected") throw vts.reason;
      setVentas(vts.value.data);
      if (prods.status === "fulfilled") setProductos(prods.value.data);
      if (clis.status === "fulfilled") setClientes(clis.value.data);
      if (usrs.status === "fulfilled") setUsuarios(usrs.value.data);
    } catch (errorApi: unknown) {
      if (!silencioso) setError(mensajeError(errorApi));
    } finally {
      setCargando(false);
    }
  }, [perfil, filtroEstado, desde, hasta]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Se actualiza solo cada 30 segundos y al volver a la pestaña.
  useAutoRefresco(() => void cargar(true));

  const productoPorId = useMemo(() => new Map(productos.map((p) => [p.id_producto, p])), [productos]);
  const clientePorId = useMemo(() => new Map(clientes.map((c) => [c.id_cliente, c])), [clientes]);

  function nombreVendedor(idUsuario: number): string {
    if (perfil && perfil.id_usuario === idUsuario) return `${perfil.nombres} ${perfil.apellidos}`;
    const usuario = usuarios.find((u) => u.id_usuario === idUsuario);
    return usuario ? `${usuario.nombres} ${usuario.apellidos}` : `Usuario #${idUsuario}`;
  }

  function nombreCliente(id: number): string {
    return clientePorId.get(id)?.nombre ?? `Cliente #${id}`;
  }

  const visibles = useMemo(() => {
    return ventas.filter((v) =>
      coincide(busqueda, [
        v.id_venta,
        `#${v.id_venta}`,
        formatoFechaHora(v.fecha),
        nombreCliente(v.id_cliente),
        clientePorId.get(v.id_cliente)?.documento,
        nombreVendedor(v.id_usuario),
        aNumero(v.total),
        v.estado === "REGISTRADA" ? "Registrada" : "Anulada",
        ...v.detalles.map((d) => productoPorId.get(d.id_producto)?.nombre),
      ])
    );
  }, [ventas, busqueda, clientePorId, productoPorId, usuarios, perfil]);

  const resumen = useMemo(() => {
    const registradas = ventas.filter((v) => v.estado === "REGISTRADA");
    return {
      registradas: registradas.length,
      anuladas: ventas.length - registradas.length,
      total: registradas.reduce((suma, v) => suma + aNumero(v.total), 0),
    };
  }, [ventas]);

  /* ---------- Nueva venta ---------- */

  function abrirNueva() {
    setError("");
    setMensaje("");
    setErrorModal("");
    f.reiniciar({ cliente: "", descuento: "0" });
    setLineas([]);
    setBuscarProducto("");
    setNuevaAbierta(true);
  }

  const cerrarNueva = useCallback(() => setNuevaAbierta(false), []);
  const cerrarDetalle = useCallback(() => setDetalle(null), []);

  const sugerencias = useMemo(() => {
    return productos
      .filter(
        (p) =>
          p.estado === 1 &&
          p.stock > 0 &&
          !lineas.some((l) => l.id_producto === p.id_producto) &&
          coincide(buscarProducto, [p.codigo, p.nombre, p.descripcion, p.precio_venta, p.stock])
      )
      .slice(0, 6);
  }, [productos, buscarProducto, lineas]);

  function agregarProducto(producto: Producto) {
    setLineas((anteriores) => [...anteriores, { id_producto: producto.id_producto, cantidad: "1" }]);
    setBuscarProducto("");
  }

  function cambiarCantidad(idProducto: number, cantidad: string) {
    setLineas((anteriores) => anteriores.map((l) => (l.id_producto === idProducto ? { ...l, cantidad } : l)));
  }

  function quitarLinea(idProducto: number) {
    setLineas((anteriores) => anteriores.filter((l) => l.id_producto !== idProducto));
  }

  const subtotalLineas = useMemo(
    () =>
      lineas.reduce((suma, l) => {
        const producto = productoPorId.get(l.id_producto);
        return suma + (producto ? aNumero(producto.precio_venta) * (Number(l.cantidad) || 0) : 0);
      }, 0),
    [lineas, productoPorId]
  );

  // Validación en vivo del cliente y del descuento (el descuento nunca supera el subtotal).
  const f = useFormulario<{ cliente: string; descuento: string }>(
    { cliente: "", descuento: "0" },
    {
      cliente: { etiqueta: "Cliente", tipo: "seleccion", requerido: true },
      descuento: {
        etiqueta: "Descuento",
        tipo: "decimal",
        min: 0,
        max: subtotalLineas > 0 ? subtotalLineas : 99_999_999.99,
        validar: (valor) => (subtotalLineas === 0 && Number(valor) > 0 ? "Agrega productos antes de aplicar un descuento" : ""),
      },
    }
  );

  // La cantidad de cada línea va de 1 hasta el stock disponible.
  const reglaCantidad = (producto?: Producto): Regla => ({
    etiqueta: "Cantidad",
    tipo: "entero",
    requerido: true,
    min: 1,
    max: Math.max(producto?.stock ?? 1, 1),
  });
  const errorLinea = (linea: LineaVenta) => validarValor(linea.cantidad, reglaCantidad(productoPorId.get(linea.id_producto)));

  // Líneas que dejarían el producto en o bajo su stock mínimo (solo cantidades válidas).
  const lineasBajoMinimo = useMemo(() => {
    return lineas.flatMap((l) => {
      const producto = productoPorId.get(l.id_producto);
      const cantidad = Number(l.cantidad) || 0;
      if (!producto || cantidad < 1 || cantidad > producto.stock) return [];

      const quedaria = producto.stock - cantidad;
      return quedaria <= producto.stock_minimo ? [{ producto, cantidad, quedaria }] : [];
    });
  }, [lineas, productoPorId]);

  // Vista previa: el backend recalcula todo con sus propios precios y el IVA vigente.
  const calculo = useMemo(() => {
    const descuentoNumero = Number(f.valores.descuento) || 0;
    const base = Math.max(subtotalLineas - descuentoNumero, 0);
    const impuesto = Math.round(base * IVA_PORCENTAJE) / 100;
    return { subtotal: subtotalLineas, descuento: descuentoNumero, impuesto, total: base + impuesto };
  }, [subtotalLineas, f.valores.descuento]);

  async function registrarVenta(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorModal("");

    const formularioValido = f.validar();
    if (lineas.length === 0) return setErrorModal("Agrega al menos un producto a la venta.");
    if (lineas.some((l) => errorLinea(l))) return setErrorModal("Corrige las cantidades marcadas en rojo.");
    if (!formularioValido) return;

    // Alerta de stock mínimo: si la venta deja productos en o bajo su mínimo, se pide confirmación.
    if (lineasBajoMinimo.length > 0) {
      const detalleAlerta = lineasBajoMinimo
        .map(({ producto, quedaria }) =>
          quedaria === 0
            ? `${producto.nombre}: se agotaría (mínimo ${producto.stock_minimo})`
            : `${producto.nombre}: quedarían ${quedaria} (mínimo ${producto.stock_minimo})`
        )
        .join(". ");

      const acepto = await confirmar({
        titulo: "Esta venta deja productos con stock bajo",
        mensaje: `${detalleAlerta}. ¿Quieres registrarla de todas formas?`,
        textoConfirmar: "Sí, registrar venta",
      });
      if (!acepto) return;
    }

    setGuardando(true);

    try {
      const { data } = await api.post<Venta>("/ventas/", {
        id_cliente: Number(f.valores.cliente),
        descuento: calculo.descuento,
        items: lineas.map((l) => ({ id_producto: l.id_producto, cantidad: Number(l.cantidad) })),
      });
      setNuevaAbierta(false);
      setMensaje(`Venta #${data.id_venta} registrada por ${formatoMoneda(data.total)}.`);
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  async function anular(venta: Venta) {
    const acepto = await confirmar({
      titulo: `¿Anular la venta #${venta.id_venta}?`,
      mensaje: "Se devolverá el stock de sus productos.",
      textoConfirmar: "Sí, anular",
    });
    if (!acepto) return;

    setError("");
    setMensaje("");

    try {
      await api.post(`/ventas/${venta.id_venta}/anular`);
      setDetalle(null);
      setMensaje(`Venta #${venta.id_venta} anulada. El stock fue devuelto.`);
      await cargar();
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
      setDetalle(null);
    }
  }

  const clientesActivos = clientes.filter((c) => c.estado === 1);

  return (
    <div className="ts-pagina">
      <Encabezado
        seccion="Operación"
        titulo="Ventas"
        descripcion={esVendedor ? "Registra ventas y consulta las que has hecho." : "Consulta las ventas registradas y anula las que sea necesario."}
      >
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
        {esVendedor && (
          <button type="button" className="ts-boton ts-boton-primario" onClick={abrirNueva}>
            <Plus size={18} />
            Nueva venta
          </button>
        )}
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Ventas registradas" valor={formatoNumero(resumen.registradas)} detalle="En el filtro actual" Icono={ShoppingCart} tono="azul" />
        <Indicador etiqueta="Total vendido" valor={formatoMoneda(resumen.total)} detalle="Sin contar anuladas" Icono={CircleDollarSign} tono="verde" />
        <Indicador etiqueta="Anuladas" valor={formatoNumero(resumen.anuladas)} detalle="Con stock devuelto" Icono={Ban} tono={resumen.anuladas ? "rojo" : "gris"} />
      </section>

      <section className="ts-panel">
        <div className="ts-herramientas">
          <label className="ts-buscador">
            <Search size={17} />
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar en cualquier campo..." />
          </label>

          <select className="ts-select" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as FiltroEstado)} aria-label="Filtrar por estado">
            <option value="">Todos los estados</option>
            <option value="REGISTRADA">Registradas</option>
            <option value="ANULADA">Anuladas</option>
          </select>

          <label className="ts-fecha">
            <span>Desde</span>
            <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label className="ts-fecha">
            <span>Hasta</span>
            <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
          </label>
        </div>

        {cargando ? (
          <Cargando texto="Cargando ventas" />
        ) : visibles.length === 0 ? (
          <Vacio Icono={Receipt} titulo="No hay ventas para mostrar" texto="Cambia los filtros o registra una venta nueva." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  {!esVendedor && <th>Vendedor</th>}
                  <th className="ts-num">Total</th>
                  <th>Estado</th>
                  <th className="ts-num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((v) => (
                  <tr key={v.id_venta}>
                    <td className="ts-mono">#{v.id_venta}</td>
                    <td>{formatoFechaHora(v.fecha)}</td>
                    <td>{nombreCliente(v.id_cliente)}</td>
                    {!esVendedor && <td>{nombreVendedor(v.id_usuario)}</td>}
                    <td className="ts-num">
                      <strong>{formatoMoneda(v.total)}</strong>
                    </td>
                    <td>
                      <Insignia tono={v.estado === "REGISTRADA" ? "verde" : "rojo"}>{v.estado === "REGISTRADA" ? "Registrada" : "Anulada"}</Insignia>
                    </td>
                    <td className="ts-num">
                      <div className="ts-acciones-fila">
                        <button type="button" className="ts-boton-icono" onClick={() => setDetalle(v)} title="Ver detalle" aria-label={`Ver venta ${v.id_venta}`}>
                          <Eye size={17} />
                        </button>
                        {esAdmin && v.estado === "REGISTRADA" && (
                          <button type="button" className="ts-boton-icono ts-boton-icono-peligro" onClick={() => void anular(v)} title="Anular" aria-label={`Anular venta ${v.id_venta}`}>
                            <Ban size={17} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {detalle && (
        <Modal titulo={`Venta #${detalle.id_venta}`} subtitulo={formatoFechaHora(detalle.fecha)} ancho="amplio" alCerrar={cerrarDetalle}>
          <div className="ts-modal-cuerpo">
            <dl className="ts-datos">
              <div>
                <dt>Cliente</dt>
                <dd>{nombreCliente(detalle.id_cliente)}</dd>
              </div>
              <div>
                <dt>Vendedor</dt>
                <dd>{nombreVendedor(detalle.id_usuario)}</dd>
              </div>
              <div>
                <dt>Estado</dt>
                <dd>
                  <Insignia tono={detalle.estado === "REGISTRADA" ? "verde" : "rojo"}>{detalle.estado === "REGISTRADA" ? "Registrada" : "Anulada"}</Insignia>
                </dd>
              </div>
            </dl>

            <div className="ts-tabla-envoltura">
              <table className="ts-tabla">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="ts-num">Cantidad</th>
                    <th className="ts-num">Precio unit.</th>
                    <th className="ts-num">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {detalle.detalles.map((d) => (
                    <tr key={d.id_producto}>
                      <td>{productoPorId.get(d.id_producto)?.nombre ?? `Producto #${d.id_producto}`}</td>
                      <td className="ts-num">{formatoNumero(d.cantidad)}</td>
                      <td className="ts-num">{formatoMoneda(d.precio_unitario)}</td>
                      <td className="ts-num">{formatoMoneda(d.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="ts-totales">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatoMoneda(detalle.subtotal)}</dd>
              </div>
              <div>
                <dt>Descuento</dt>
                <dd>− {formatoMoneda(detalle.descuento)}</dd>
              </div>
              <div>
                <dt>IVA ({IVA_PORCENTAJE}%)</dt>
                <dd>{formatoMoneda(detalle.impuesto)}</dd>
              </div>
              <div className="ts-total-final">
                <dt>Total</dt>
                <dd>{formatoMoneda(detalle.total)}</dd>
              </div>
            </dl>
          </div>

          <footer className="ts-modal-pie">
            {esAdmin && detalle.estado === "REGISTRADA" && (
              <button type="button" className="ts-boton ts-boton-peligro" onClick={() => void anular(detalle)}>
                <Ban size={17} />
                Anular venta
              </button>
            )}
            <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarDetalle}>
              Cerrar
            </button>
          </footer>
        </Modal>
      )}

      {nuevaAbierta && (
        <Modal titulo="Nueva venta" subtitulo="Los precios, el IVA y el total los calcula el servidor al guardar." ancho="amplio" alCerrar={cerrarNueva}>
          <form onSubmit={registrarVenta} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />

              <div className="ts-formulario">
                <Campo
                  etiqueta="Cliente"
                  ancho
                  control="select"
                  textoVacio="Selecciona un cliente..."
                  opciones={clientesActivos.map((c) => ({ valor: String(c.id_cliente), texto: `${c.nombre} · ${c.documento}` }))}
                  {...f.campo("cliente")}
                />

                <div className="ts-campo ts-campo-ancho">
                  <span>Agregar producto</span>
                  <label className="ts-buscador">
                    <Search size={17} />
                    <input type="search" value={buscarProducto} onChange={(e) => setBuscarProducto(e.target.value)} placeholder="Busca por código, nombre o descripción" />
                  </label>
                  {sugerencias.length > 0 && (
                    <ul className="ts-sugerencias">
                      {sugerencias.map((p) => (
                        <li key={p.id_producto}>
                          <button type="button" onClick={() => agregarProducto(p)}>
                            <span>
                              <strong>{p.nombre}</strong>
                              <small>
                                {p.codigo} · stock {p.stock}
                              </small>
                            </span>
                            <span>{formatoMoneda(p.precio_venta)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {lineas.length === 0 ? (
                <p className="ts-nota">Aún no hay productos en la venta.</p>
              ) : (
                <div className="ts-tabla-envoltura">
                  <table className="ts-tabla">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th className="ts-num">Precio</th>
                        <th className="ts-num">Cantidad</th>
                        <th className="ts-num">Subtotal</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {lineas.map((l) => {
                        const p = productoPorId.get(l.id_producto);
                        const alerta = lineasBajoMinimo.find((x) => x.producto.id_producto === l.id_producto);
                        return (
                          <tr key={l.id_producto}>
                            <td>
                              <div className="ts-celda-principal">
                                <strong>{p?.nombre}</strong>
                                <span>Disponible: {p?.stock}</span>
                                {alerta && (
                                  <Insignia tono="ambar">
                                    {alerta.quedaria === 0
                                      ? `Se agotaría (mínimo ${alerta.producto.stock_minimo})`
                                      : `Quedarían ${alerta.quedaria}, mínimo ${alerta.producto.stock_minimo}`}
                                  </Insignia>
                                )}
                              </div>
                            </td>
                            <td className="ts-num">{formatoMoneda(p?.precio_venta)}</td>
                            <td className="ts-num">
                              <EntradaNumero
                                valor={l.cantidad}
                                regla={reglaCantidad(p)}
                                error={errorLinea(l)}
                                etiquetaAria={`Cantidad de ${p?.nombre}`}
                                alCambiar={(valor) => cambiarCantidad(l.id_producto, valor)}
                              />
                            </td>
                            <td className="ts-num">{formatoMoneda(aNumero(p?.precio_venta) * (Number(l.cantidad) || 0))}</td>
                            <td className="ts-num">
                              <button type="button" className="ts-boton-icono ts-boton-icono-peligro" onClick={() => quitarLinea(l.id_producto)} aria-label={`Quitar ${p?.nombre}`}>
                                <Trash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="ts-formulario">
                <Campo etiqueta="Descuento (COP)" {...f.campo("descuento")} />
              </div>

              <dl className="ts-totales">
                <div>
                  <dt>Subtotal</dt>
                  <dd>{formatoMoneda(calculo.subtotal)}</dd>
                </div>
                <div>
                  <dt>Descuento</dt>
                  <dd>− {formatoMoneda(calculo.descuento)}</dd>
                </div>
                <div>
                  <dt>IVA ({IVA_PORCENTAJE}%)</dt>
                  <dd>{formatoMoneda(calculo.impuesto)}</dd>
                </div>
                <div className="ts-total-final">
                  <dt>Total estimado</dt>
                  <dd>{formatoMoneda(calculo.total)}</dd>
                </div>
              </dl>
            </div>

            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarNueva}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Registrando..." : "Registrar venta"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {esAdmin && informeAbierto && (
        <InformeModal
          definicion={informeVentas({
            clientes,
            productos,
            vendedores: usuarios
              .filter((u) => u.rol === "VENDEDOR")
              .map((u) => ({ id: u.id_usuario, nombre: `${u.nombres} ${u.apellidos}` })),
            nombreVendedor,
          })}
          alCerrar={() => setInformeAbierto(false)}
        />
      )}

      {dialogo}
    </div>
  );
}