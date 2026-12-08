import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Ban,
  CircleDollarSign,
  ClipboardList,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  FileBarChart,
} from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Compra, Producto, Proveedor, Usuario } from "../services/tipos";
import { aNumero, formatoFechaHora, formatoMoneda, formatoNumero, mensajeError } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useConfirmacion } from "../components/Confirmacion";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo, EntradaNumero } from "../components/Campos";
import { useFormulario, validarValor, type Regla } from "../services/validacion";
import InformeModal from "../components/InformeModal";
import { informeCompras } from "../services/informes";

type FiltroEstado = "" | "REGISTRADA" | "ANULADA";

interface LineaCompra {
  id_producto: number;
  cantidad: string;
  costo: string;
}

export default function Compras() {
  // Administrador y encargado consultan. Registra: encargado de inventario. Anula: administrador.
  const perfil = usePerfil();
  const { confirmar, dialogo } = useConfirmacion();
  const esAdmin = perfil?.rol === "ADMINISTRADOR";
  const esEncargado = perfil?.rol === "ENCARGADO_INVENTARIO";

  const [compras, setCompras] = useState<Compra[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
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

  const [detalle, setDetalle] = useState<Compra | null>(null);
  const [nuevaAbierta, setNuevaAbierta] = useState(false);
  const f = useFormulario<{ proveedor: string }>(
    { proveedor: "" },
    { proveedor: { etiqueta: "Proveedor", tipo: "seleccion", requerido: true } }
  );
  const [lineas, setLineas] = useState<LineaCompra[]>([]);
  const [buscarProducto, setBuscarProducto] = useState("");

  const cargar = useCallback(async (silencioso = false) => {
    if (!perfil) return;
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const [cmps, prods, provs, usrs] = await Promise.allSettled([
        api.get<Compra[]>("/compras/", {
          params: {
            estado: filtroEstado || undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
          },
        }),
        api.get<Producto[]>("/productos/", { params: { solo_activos: false } }),
        api.get<Proveedor[]>("/proveedores/", { params: { solo_activos: false } }),
        perfil.rol === "ADMINISTRADOR" ? api.get<Usuario[]>("/usuarios/") : Promise.reject(),
      ]);

      if (cmps.status === "rejected") throw cmps.reason;
      setCompras(cmps.value.data);
      if (prods.status === "fulfilled") setProductos(prods.value.data);
      if (provs.status === "fulfilled") setProveedores(provs.value.data);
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
  const proveedorPorId = useMemo(() => new Map(proveedores.map((p) => [p.id_proveedor, p])), [proveedores]);

  function nombreProveedor(id: number): string {
    return proveedorPorId.get(id)?.nombre ?? `Proveedor #${id}`;
  }

  function nombreUsuario(idUsuario: number): string {
    if (perfil && perfil.id_usuario === idUsuario) return `${perfil.nombres} ${perfil.apellidos}`;
    const usuario = usuarios.find((u) => u.id_usuario === idUsuario);
    return usuario ? `${usuario.nombres} ${usuario.apellidos}` : `Usuario #${idUsuario}`;
  }

  const visibles = useMemo(() => {
    return compras.filter((c) =>
      coincide(busqueda, [
        c.id_compra,
        `#${c.id_compra}`,
        formatoFechaHora(c.fecha),
        nombreProveedor(c.id_proveedor),
        proveedorPorId.get(c.id_proveedor)?.nit,
        nombreUsuario(c.id_usuario),
        aNumero(c.total),
        c.estado === "REGISTRADA" ? "Registrada" : "Anulada",
        ...c.detalles.map((d) => productoPorId.get(d.id_producto)?.nombre),
      ])
    );
  }, [compras, busqueda, proveedorPorId, productoPorId, usuarios, perfil]);

  const resumen = useMemo(() => {
    const registradas = compras.filter((c) => c.estado === "REGISTRADA");
    return {
      registradas: registradas.length,
      anuladas: compras.length - registradas.length,
      total: registradas.reduce((suma, c) => suma + aNumero(c.total), 0),
    };
  }, [compras]);

  /* ---------- Nueva compra ---------- */

  function abrirNueva() {
    setError("");
    setMensaje("");
    setErrorModal("");
    f.reiniciar({ proveedor: "" });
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
          !lineas.some((l) => l.id_producto === p.id_producto) &&
          coincide(buscarProducto, [p.codigo, p.nombre, p.descripcion, p.precio_compra, p.stock])
      )
      .slice(0, 6);
  }, [productos, buscarProducto, lineas]);

  function agregarProducto(producto: Producto) {
    setLineas((anteriores) => [
      ...anteriores,
      { id_producto: producto.id_producto, cantidad: "1", costo: String(aNumero(producto.precio_compra)) },
    ]);
    setBuscarProducto("");
  }

  function cambiarLinea(idProducto: number, campo: "cantidad" | "costo", valor: string) {
    setLineas((anteriores) => anteriores.map((l) => (l.id_producto === idProducto ? { ...l, [campo]: valor } : l)));
  }

  function quitarLinea(idProducto: number) {
    setLineas((anteriores) => anteriores.filter((l) => l.id_producto !== idProducto));
  }

  const totalNueva = useMemo(
    () => lineas.reduce((suma, l) => suma + (Number(l.cantidad) || 0) * (Number(l.costo) || 0), 0),
    [lineas]
  );

  // Cantidad de 1 a 100.000 y costo de 0,01 a 99.999.999,99 por cada línea de la compra.
  const reglaCantidad: Regla = { etiqueta: "Cantidad", tipo: "entero", requerido: true, min: 1, max: 100_000 };
  const reglaCosto: Regla = { etiqueta: "Costo", tipo: "decimal", requerido: true, min: 0.01, max: 99_999_999.99 };
  const errorCantidad = (linea: LineaCompra) => validarValor(linea.cantidad, reglaCantidad);
  const errorCosto = (linea: LineaCompra) => validarValor(linea.costo, reglaCosto);

  async function registrarCompra(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorModal("");

    const formularioValido = f.validar();
    if (lineas.length === 0) return setErrorModal("Agrega al menos un producto a la compra.");
    if (lineas.some((l) => errorCantidad(l) || errorCosto(l))) return setErrorModal("Corrige los valores marcados en rojo.");
    if (!formularioValido) return;

    setGuardando(true);

    try {
      const { data } = await api.post<Compra>("/compras/", {
        id_proveedor: Number(f.valores.proveedor),
        items: lineas.map((l) => ({
          id_producto: l.id_producto,
          cantidad: Number(l.cantidad),
          costo_unitario: Number(l.costo),
        })),
      });
      setNuevaAbierta(false);
      setMensaje(`Compra #${data.id_compra} registrada por ${formatoMoneda(data.total)}. El stock fue actualizado.`);
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  async function anular(compra: Compra) {
    const acepto = await confirmar({
      titulo: `¿Anular la compra #${compra.id_compra}?`,
      mensaje: "Se restará el stock de sus productos.",
      textoConfirmar: "Sí, anular",
    });
    if (!acepto) return;

    setError("");
    setMensaje("");

    try {
      await api.post(`/compras/${compra.id_compra}/anular`);
      setDetalle(null);
      setMensaje(`Compra #${compra.id_compra} anulada. El stock fue descontado.`);
      await cargar();
    } catch (errorApi: unknown) {
      // Si parte de la mercancía ya se vendió, el backend rechaza la anulación y lo explica.
      setError(mensajeError(errorApi));
      setDetalle(null);
    }
  }

  const proveedoresActivos = proveedores.filter((p) => p.estado === 1);

  return (
    <div className="ts-pagina">
      <Encabezado
        seccion="Operación"
        titulo="Compras"
        descripcion={esEncargado ? "Registra la mercancía que entra y consulta tus compras." : "Consulta las compras a proveedores y anula las que sea necesario."}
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
        {esEncargado && (
          <button type="button" className="ts-boton ts-boton-primario" onClick={abrirNueva}>
            <Plus size={18} />
            Nueva compra
          </button>
        )}
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Compras registradas" valor={formatoNumero(resumen.registradas)} detalle="En el filtro actual" Icono={ClipboardList} tono="azul" />
        <Indicador etiqueta="Total comprado" valor={formatoMoneda(resumen.total)} detalle="Sin contar anuladas" Icono={CircleDollarSign} tono="cian" />
        <Indicador etiqueta="Anuladas" valor={formatoNumero(resumen.anuladas)} detalle="Con stock descontado" Icono={Ban} tono={resumen.anuladas ? "rojo" : "gris"} />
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
          <Cargando texto="Cargando compras" />
        ) : visibles.length === 0 ? (
          <Vacio Icono={ClipboardList} titulo="No hay compras para mostrar" texto="Cambia los filtros o registra una compra nueva." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th>Registró</th>
                  <th className="ts-num">Total</th>
                  <th>Estado</th>
                  <th className="ts-num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((c) => (
                  <tr key={c.id_compra}>
                    <td className="ts-mono">#{c.id_compra}</td>
                    <td>{formatoFechaHora(c.fecha)}</td>
                    <td>{nombreProveedor(c.id_proveedor)}</td>
                    <td>{nombreUsuario(c.id_usuario)}</td>
                    <td className="ts-num">
                      <strong>{formatoMoneda(c.total)}</strong>
                    </td>
                    <td>
                      <Insignia tono={c.estado === "REGISTRADA" ? "verde" : "rojo"}>{c.estado === "REGISTRADA" ? "Registrada" : "Anulada"}</Insignia>
                    </td>
                    <td className="ts-num">
                      <div className="ts-acciones-fila">
                        <button type="button" className="ts-boton-icono" onClick={() => setDetalle(c)} title="Ver detalle" aria-label={`Ver compra ${c.id_compra}`}>
                          <Eye size={17} />
                        </button>
                        {esAdmin && c.estado === "REGISTRADA" && (
                          <button type="button" className="ts-boton-icono ts-boton-icono-peligro" onClick={() => void anular(c)} title="Anular" aria-label={`Anular compra ${c.id_compra}`}>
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
        <Modal titulo={`Compra #${detalle.id_compra}`} subtitulo={formatoFechaHora(detalle.fecha)} ancho="amplio" alCerrar={cerrarDetalle}>
          <div className="ts-modal-cuerpo">
            <dl className="ts-datos">
              <div>
                <dt>Proveedor</dt>
                <dd>{nombreProveedor(detalle.id_proveedor)}</dd>
              </div>
              <div>
                <dt>Registró</dt>
                <dd>{nombreUsuario(detalle.id_usuario)}</dd>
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
                    <th className="ts-num">Costo unit.</th>
                    <th className="ts-num">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {detalle.detalles.map((d) => (
                    <tr key={d.id_producto}>
                      <td>{productoPorId.get(d.id_producto)?.nombre ?? `Producto #${d.id_producto}`}</td>
                      <td className="ts-num">{formatoNumero(d.cantidad)}</td>
                      <td className="ts-num">{formatoMoneda(d.costo_unitario)}</td>
                      <td className="ts-num">{formatoMoneda(d.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="ts-totales">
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
                Anular compra
              </button>
            )}
            <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarDetalle}>
              Cerrar
            </button>
          </footer>
        </Modal>
      )}

      {nuevaAbierta && (
        <Modal titulo="Nueva compra" subtitulo="Al guardar, el stock de cada producto aumenta automáticamente." ancho="amplio" alCerrar={cerrarNueva}>
          <form onSubmit={registrarCompra} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />

              <div className="ts-formulario">
                <Campo
                  etiqueta="Proveedor"
                  ancho
                  control="select"
                  textoVacio="Selecciona un proveedor..."
                  opciones={proveedoresActivos.map((p) => ({ valor: String(p.id_proveedor), texto: `${p.nombre} · ${p.nit}` }))}
                  {...f.campo("proveedor")}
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
                            <span>{formatoMoneda(p.precio_compra)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {lineas.length === 0 ? (
                <p className="ts-nota">Aún no hay productos en la compra.</p>
              ) : (
                <div className="ts-tabla-envoltura">
                  <table className="ts-tabla">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th className="ts-num">Costo unit.</th>
                        <th className="ts-num">Cantidad</th>
                        <th className="ts-num">Subtotal</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {lineas.map((l) => {
                        const p = productoPorId.get(l.id_producto);
                        return (
                          <tr key={l.id_producto}>
                            <td>
                              <div className="ts-celda-principal">
                                <strong>{p?.nombre}</strong>
                                <span>Stock actual: {p?.stock}</span>
                              </div>
                            </td>
                            <td className="ts-num">
                              <EntradaNumero
                                valor={l.costo}
                                regla={reglaCosto}
                                error={errorCosto(l)}
                                etiquetaAria={`Costo de ${p?.nombre}`}
                                alCambiar={(valor) => cambiarLinea(l.id_producto, "costo", valor)}
                              />
                            </td>
                            <td className="ts-num">
                              <EntradaNumero
                                valor={l.cantidad}
                                regla={reglaCantidad}
                                error={errorCantidad(l)}
                                etiquetaAria={`Cantidad de ${p?.nombre}`}
                                alCambiar={(valor) => cambiarLinea(l.id_producto, "cantidad", valor)}
                              />
                            </td>
                            <td className="ts-num">{formatoMoneda((Number(l.cantidad) || 0) * (Number(l.costo) || 0))}</td>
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

              <dl className="ts-totales">
                <div className="ts-total-final">
                  <dt>Total de la compra</dt>
                  <dd>{formatoMoneda(totalNueva)}</dd>
                </div>
              </dl>
            </div>

            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarNueva}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Registrando..." : "Registrar compra"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {esAdmin && informeAbierto && (
        <InformeModal
          definicion={informeCompras({ proveedores, productos, nombreUsuario })}
          alCerrar={() => setInformeAbierto(false)}
        />
      )}

      {dialogo}
    </div>
  );
}