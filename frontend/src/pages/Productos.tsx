import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Ban,
  Boxes,
  CircleDollarSign,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  TriangleAlert,
  FileBarChart,
} from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Categoria, Producto } from "../services/tipos";
import { aNumero, formatoMoneda, formatoNumero, mensajeError } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useConfirmacion } from "../components/Confirmacion";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo } from "../components/Campos";
import { useFormulario, type Regla } from "../services/validacion";
import InformeModal from "../components/InformeModal";
import { informeProductos } from "../services/informes";

type FiltroEstado = "ACTIVOS" | "INACTIVOS" | "TODOS";

type ProductoFormulario = {
  codigo: string;
  nombre: string;
  descripcion: string;
  precio_compra: string;
  precio_venta: string;
  stock: string;
  stock_minimo: string;
  id_categoria: string;
};

const formularioInicial: ProductoFormulario = {
  codigo: "",
  nombre: "",
  descripcion: "",
  precio_compra: "",
  precio_venta: "",
  stock: "0",
  stock_minimo: "0",
  id_categoria: "",
};

const PRECIO_MAXIMO = 99_999_999.99;

/** Para comparar: sin mayúsculas, sin espacios al inicio ni al final y sin espacios dobles. */
const claveTexto = (texto: string) => texto.trim().replace(/\s+/g, " ").toLowerCase();

/** Busca otro producto (activo o inhabilitado) con el mismo código o nombre. */
function buscarDuplicado(productos: Producto[], campo: "codigo" | "nombre", valor: string, idActual: number | null): Producto | undefined {
  const clave = claveTexto(valor);
  return productos.find((p) => p.id_producto !== idActual && claveTexto(p[campo]) === clave);
}

function reglasProducto(editando: boolean, productos: Producto[], idActual: number | null): Partial<Record<keyof ProductoFormulario, Regla>> {
  return {
    // El código y el stock inicial no se editan: solo se validan al crear.
    codigo: editando
      ? undefined
      : {
          etiqueta: "Código",
          tipo: "codigo",
          requerido: true,
          minLen: 3,
          maxLen: 20,
          validar: (valor) => {
            const existente = buscarDuplicado(productos, "codigo", valor, idActual);
            return existente ? `Ya existe un producto con ese código (${existente.nombre}${existente.estado === 0 ? ", inhabilitado" : ""})` : "";
          },
        },
    id_categoria: { etiqueta: "Categoría", tipo: "seleccion", requerido: true },
    nombre: {
      etiqueta: "Nombre",
      requerido: true,
      minLen: 3,
      maxLen: 100,
      validar: (valor) => {
        const existente = buscarDuplicado(productos, "nombre", valor, idActual);
        return existente ? `Ya existe un producto con ese nombre (código ${existente.codigo}${existente.estado === 0 ? ", inhabilitado" : ""})` : "";
      },
    },
    descripcion: { etiqueta: "Descripción", maxLen: 255 },
    precio_compra: { etiqueta: "Precio de compra", tipo: "decimal", requerido: true, min: 0.01, max: PRECIO_MAXIMO },
    precio_venta: {
      etiqueta: "Precio de venta",
      tipo: "decimal",
      requerido: true,
      min: 0.01,
      max: PRECIO_MAXIMO,
      validar: (valor, todos) =>
        Number(todos.precio_compra) > 0 && Number(valor) < Number(todos.precio_compra) ? "No puede ser menor que el precio de compra" : "",
    },
    stock: editando ? undefined : { etiqueta: "Stock inicial", tipo: "entero", requerido: true, min: 0, max: 1_000_000 },
    stock_minimo: { etiqueta: "Stock mínimo", tipo: "entero", requerido: true, min: 0, max: 100_000 },
  };
}

export default function Productos() {
  // Cualquier usuario consulta; solo el administrador crea, edita e inhabilita.
  const perfil = usePerfil();
  const { confirmar, dialogo } = useConfirmacion();
  const esAdmin = perfil?.rol === "ADMINISTRADOR";

  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("ACTIVOS");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [soloStockBajo, setSoloStockBajo] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [informeAbierto, setInformeAbierto] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editar, setEditar] = useState<Producto | null>(null);
  const f = useFormulario<ProductoFormulario>(formularioInicial, reglasProducto(Boolean(editar), productos, editar?.id_producto ?? null));

  // El precio de venta se sugiere con 100 % de ganancia sobre el costo (el doble), pero se puede cambiar.
  const [ventaManual, setVentaManual] = useState(false);
  const compraNumero = Number(f.valores.precio_compra) || 0;
  const ventaNumero = Number(f.valores.precio_venta) || 0;
  const precioSugerido = compraNumero > 0 ? String(Math.round(compraNumero * 200) / 100) : "";
  const gananciaActual = compraNumero > 0 && ventaNumero > 0 ? Math.round(((ventaNumero - compraNumero) / compraNumero) * 1000) / 10 : null;
  const precioDistinto = ventaManual && precioSugerido !== "" && f.valores.precio_venta !== precioSugerido;

  useEffect(() => {
    if (ventaManual) return;
    if (f.valores.precio_venta !== precioSugerido) f.fijar("precio_venta", precioSugerido);
    // eslint-disable-next-line
  }, [precioSugerido, ventaManual]);

  function usarPrecioSugerido() {
    setVentaManual(false);
    f.fijar("precio_venta", precioSugerido);
  }

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const [prods, cats] = await Promise.all([
        api.get<Producto[]>("/productos/", { params: { solo_activos: false } }),
        api.get<Categoria[]>("/categorias/", { params: { solo_activas: false } }),
      ]);
      setProductos(prods.data);
      setCategorias(cats.data);
    } catch (errorApi: unknown) {
      if (!silencioso) setError(mensajeError(errorApi));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Se actualiza solo cada 30 segundos y al volver a la pestaña.
  useAutoRefresco(() => void cargar(true));

  const nombreCategoria = useMemo(() => {
    const mapa = new Map<number, string>();
    categorias.forEach((c) => mapa.set(c.id_categoria, c.nombre));
    return mapa;
  }, [categorias]);

  const resumen = useMemo(() => {
    const activos = productos.filter((p) => p.estado === 1);
    return {
      activos: activos.length,
      inactivos: productos.length - activos.length,
      unidades: activos.reduce((suma, p) => suma + p.stock, 0),
      stockBajo: activos.filter((p) => p.stock <= p.stock_minimo).length,
      valor: activos.reduce((suma, p) => suma + p.stock * aNumero(p.precio_compra), 0),
    };
  }, [productos]);

  const visibles = useMemo(() => {
    return productos.filter((p) => {
      const coincideBusqueda = coincide(busqueda, [
        p.codigo,
        p.nombre,
        p.descripcion,
        nombreCategoria.get(p.id_categoria),
        p.precio_compra,
        p.precio_venta,
        p.stock,
        p.stock_minimo,
        p.estado === 1 ? "Activo" : "Inhabilitado",
      ]);

      const coincideEstado =
        filtroEstado === "TODOS" ||
        (filtroEstado === "ACTIVOS" && p.estado === 1) ||
        (filtroEstado === "INACTIVOS" && p.estado === 0);

      const coincideCategoria = !filtroCategoria || p.id_categoria === Number(filtroCategoria);
      const coincideStock = !soloStockBajo || p.stock <= p.stock_minimo;

      return coincideBusqueda && coincideEstado && coincideCategoria && coincideStock;
    });
  }, [productos, busqueda, filtroEstado, filtroCategoria, soloStockBajo, nombreCategoria]);

  function abrirNuevo() {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(null);
    f.reiniciar(formularioInicial);
    setVentaManual(false);
    setModalAbierto(true);
  }

  function abrirEditar(producto: Producto) {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(producto);
    setVentaManual(true);
    f.reiniciar({
      codigo: producto.codigo,
      nombre: producto.nombre,
      descripcion: producto.descripcion ?? "",
      precio_compra: String(aNumero(producto.precio_compra)),
      precio_venta: String(aNumero(producto.precio_venta)),
      stock: String(producto.stock),
      stock_minimo: String(producto.stock_minimo),
      id_categoria: String(producto.id_categoria),
    });
    setModalAbierto(true);
  }

  const cerrarModal = useCallback(() => setModalAbierto(false), []);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorModal("");

    if (!f.validar()) return;

    const precioCompra = Number(f.valores.precio_compra);
    const precioVenta = Number(f.valores.precio_venta);
    const stockMinimo = Number(f.valores.stock_minimo);
    const stock = Number(f.valores.stock);

    setGuardando(true);

    try {
      if (editar) {
        await api.put(`/productos/${editar.id_producto}`, {
          nombre: f.valores.nombre.trim(),
          descripcion: f.valores.descripcion.trim(),
          precio_compra: precioCompra,
          precio_venta: precioVenta,
          stock_minimo: stockMinimo,
          id_categoria: Number(f.valores.id_categoria),
        });
        setMensaje("Producto actualizado exitosamente.");
      } else {
        await api.post("/productos/", {
          codigo: f.valores.codigo.trim(),
          nombre: f.valores.nombre.trim(),
          descripcion: f.valores.descripcion.trim() || null,
          precio_compra: precioCompra,
          precio_venta: precioVenta,
          stock,
          stock_minimo: stockMinimo,
          id_categoria: Number(f.valores.id_categoria),
        });
        setMensaje("Producto creado exitosamente.");
      }

      setModalAbierto(false);
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(producto: Producto) {
    setError("");
    setMensaje("");

    const inhabilitar = producto.estado === 1;
    if (
      inhabilitar &&
      !(await confirmar({
        titulo: "¿Inhabilitar producto?",
        mensaje: `"${producto.nombre}" no se elimina: solo deja de estar disponible.`,
        textoConfirmar: "Sí, inhabilitar",
      }))
    ) {
      return;
    }

    try {
      if (inhabilitar) {
        await api.delete(`/productos/${producto.id_producto}`);
        setMensaje("Producto inhabilitado exitosamente.");
      } else {
        await api.put(`/productos/${producto.id_producto}`, { estado: 1 });
        setMensaje("Producto reactivado exitosamente.");
      }
      await cargar();
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
    }
  }

  const categoriasActivas = categorias.filter((c) => c.estado === 1 || c.id_categoria === editar?.id_categoria);

  return (
    <div className="ts-pagina">
      <Encabezado
        seccion="Catálogo"
        titulo="Productos"
        descripcion="Consulta el catálogo, sus precios y las existencias disponibles."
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
        {esAdmin && (
          <button type="button" className="ts-boton ts-boton-primario" onClick={abrirNuevo}>
            <Plus size={18} />
            Nuevo producto
          </button>
        )}
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Productos activos" valor={formatoNumero(resumen.activos)} detalle={`${resumen.inactivos} inhabilitados`} Icono={Package} tono="azul" />
        <Indicador etiqueta="Unidades en stock" valor={formatoNumero(resumen.unidades)} detalle="Solo productos activos" Icono={Boxes} tono="cian" />
        <Indicador etiqueta="Stock bajo" valor={formatoNumero(resumen.stockBajo)} detalle="En o bajo el mínimo" Icono={TriangleAlert} tono={resumen.stockBajo ? "ambar" : "verde"} />
        <Indicador etiqueta="Valor a costo" valor={formatoMoneda(resumen.valor)} detalle="Stock × precio de compra" Icono={CircleDollarSign} tono="violeta" />
      </section>

      <section className="ts-panel">
        <div className="ts-herramientas">
          <label className="ts-buscador">
            <Search size={17} />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar en cualquier campo..."
            />
          </label>

          <select className="ts-select" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as FiltroEstado)} aria-label="Filtrar por estado">
            <option value="ACTIVOS">Activos</option>
            <option value="INACTIVOS">Inhabilitados</option>
            <option value="TODOS">Todos</option>
          </select>

          <select className="ts-select" value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} aria-label="Filtrar por categoría">
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c.id_categoria} value={c.id_categoria}>
                {c.nombre}
              </option>
            ))}
          </select>

          <label className="ts-check">
            <input type="checkbox" checked={soloStockBajo} onChange={(e) => setSoloStockBajo(e.target.checked)} />
            Solo stock bajo
          </label>
        </div>

        {cargando ? (
          <Cargando texto="Cargando productos" />
        ) : visibles.length === 0 ? (
          <Vacio Icono={Package} titulo="No hay productos para mostrar" texto="Cambia los filtros o crea un producto nuevo." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th className="ts-num">P. compra</th>
                  <th className="ts-num">P. venta</th>
                  <th className="ts-num">Stock</th>
                  <th>Estado</th>
                  {esAdmin && <th className="ts-num">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => {
                  const bajo = p.stock <= p.stock_minimo;
                  return (
                    <tr key={p.id_producto}>
                      <td className="ts-mono">{p.codigo}</td>
                      <td>
                        <div className="ts-celda-principal">
                          <strong>{p.nombre}</strong>
                          {p.descripcion && <span>{p.descripcion}</span>}
                        </div>
                      </td>
                      <td>{nombreCategoria.get(p.id_categoria) ?? "—"}</td>
                      <td className="ts-num">{formatoMoneda(p.precio_compra)}</td>
                      <td className="ts-num">{formatoMoneda(p.precio_venta)}</td>
                      <td className="ts-num">
                        <Insignia tono={p.stock === 0 ? "rojo" : bajo ? "ambar" : "verde"}>
                          {formatoNumero(p.stock)} / mín. {p.stock_minimo}
                        </Insignia>
                      </td>
                      <td>
                        <Insignia tono={p.estado === 1 ? "verde" : "gris"}>{p.estado === 1 ? "Activo" : "Inhabilitado"}</Insignia>
                      </td>
                      {esAdmin && (
                        <td className="ts-num">
                          <div className="ts-acciones-fila">
                            <button type="button" className="ts-boton-icono" onClick={() => abrirEditar(p)} title="Editar" aria-label={`Editar ${p.nombre}`}>
                              <Pencil size={17} />
                            </button>
                            <button
                              type="button"
                              className={`ts-boton-icono ${p.estado === 1 ? "ts-boton-icono-peligro" : ""}`}
                              onClick={() => void cambiarEstado(p)}
                              title={p.estado === 1 ? "Inhabilitar" : "Reactivar"}
                              aria-label={p.estado === 1 ? `Inhabilitar ${p.nombre}` : `Reactivar ${p.nombre}`}
                            >
                              {p.estado === 1 ? <Ban size={17} /> : <RotateCcw size={17} />}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalAbierto && (
        <Modal
          titulo={editar ? "Editar producto" : "Nuevo producto"}
          subtitulo={editar ? "El código y el stock no se editan aquí: el stock cambia con compras, ventas y ajustes." : "Completa los datos del producto."}
          alCerrar={cerrarModal}
        >
          <form onSubmit={guardar} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />

              <div className="ts-formulario">
                <Campo etiqueta="Código" {...f.campo("codigo")} deshabilitado={Boolean(editar)} placeholder="Ej. LAP-001" />
                <Campo
                  etiqueta="Categoría"
                  control="select"
                  opciones={categoriasActivas.map((c) => ({ valor: String(c.id_categoria), texto: c.nombre }))}
                  {...f.campo("id_categoria")}
                />
                <Campo etiqueta="Nombre" ancho placeholder="Nombre del producto" {...f.campo("nombre")} />
                <Campo etiqueta="Descripción (opcional)" ancho control="textarea" filas={2} {...f.campo("descripcion")} />
                <Campo etiqueta="Precio de compra" placeholder="0" {...f.campo("precio_compra")} />
                <Campo
                  etiqueta="Precio de venta"
                  placeholder="0"
                  {...f.campo("precio_venta")}
                  alCambiar={(valor) => {
                    setVentaManual(true);
                    f.cambiar("precio_venta", valor);
                  }}
                />
                <div className={`ts-campo-ancho ts-aviso-precio ${precioDistinto ? "ts-aviso-precio-alerta" : ""}`}>
                  <span>
                    {compraNumero === 0
                      ? "Escribe el precio de compra: el precio de venta se calcula solo, con una ganancia del 100 %."
                      : !ventaManual
                        ? "Precio sugerido con una ganancia del 100 % sobre el costo. Puedes cambiarlo escribiendo otro valor."
                        : precioDistinto
                          ? `Este precio no sigue la ganancia sugerida del 100 %. Ganancia actual: ${String(gananciaActual ?? 0).replace(".", ",")} % (sugerido: ${formatoMoneda(Number(precioSugerido))}).`
                          : `Ganancia sobre el costo: ${String(gananciaActual ?? 0).replace(".", ",")} %.`}
                  </span>
                  {precioDistinto && (
                    <button type="button" onClick={usarPrecioSugerido}>
                      Usar el 100 %
                    </button>
                  )}
                </div>
                <Campo etiqueta="Stock inicial" deshabilitado={Boolean(editar)} {...f.campo("stock")} />
                <Campo etiqueta="Stock mínimo" {...f.campo("stock_minimo")} />
              </div>
            </div>

            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarModal}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Guardando..." : editar ? "Guardar cambios" : "Crear producto"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {esAdmin && informeAbierto && (
        <InformeModal
          definicion={informeProductos({ productos, categorias })}
          alCerrar={() => setInformeAbierto(false)}
        />
      )}

      {dialogo}
    </div>
  );
}