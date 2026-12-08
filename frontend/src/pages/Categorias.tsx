import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Ban, Pencil, Plus, RefreshCw, RotateCcw, Search, Tags, FileBarChart } from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Categoria, Producto } from "../services/tipos";
import { formatoNumero, mensajeError } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useConfirmacion } from "../components/Confirmacion";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo } from "../components/Campos";
import { useFormulario, type Regla } from "../services/validacion";
import InformeModal from "../components/InformeModal";
import { informeCategorias } from "../services/informes";

type CategoriaFormulario = { nombre: string; descripcion: string };

const formularioInicial: CategoriaFormulario = { nombre: "", descripcion: "" };

const reglasCategoria: Partial<Record<keyof CategoriaFormulario, Regla>> = {
  nombre: { etiqueta: "Nombre", tipo: "letras", requerido: true, minLen: 3, maxLen: 50 },
  descripcion: { etiqueta: "Descripción", maxLen: 255 },
};

export default function Categorias() {
  // Cualquier usuario consulta; solo el administrador crea y edita.
  const perfil = usePerfil();
  const { confirmar, dialogo } = useConfirmacion();
  const esAdmin = perfil?.rol === "ADMINISTRADOR";

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [busqueda, setBusqueda] = useState("");

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [informeAbierto, setInformeAbierto] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editar, setEditar] = useState<Categoria | null>(null);
  const f = useFormulario<CategoriaFormulario>(formularioInicial, reglasCategoria);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const [cats, prods] = await Promise.all([
        api.get<Categoria[]>("/categorias/", { params: { solo_activas: false } }),
        api.get<Producto[]>("/productos/"),
      ]);
      setCategorias(cats.data);
      setProductos(prods.data);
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

  const productosPorCategoria = useMemo(() => {
    const mapa = new Map<number, number>();
    productos.forEach((p) => mapa.set(p.id_categoria, (mapa.get(p.id_categoria) ?? 0) + 1));
    return mapa;
  }, [productos]);

  const visibles = useMemo(() => {
    return categorias.filter((c) =>
      coincide(busqueda, [c.nombre, c.descripcion, productosPorCategoria.get(c.id_categoria) ?? 0, c.estado === 1 ? "Activa" : "Inhabilitada"])
    );
  }, [categorias, busqueda, productosPorCategoria]);

  const activas = categorias.filter((c) => c.estado === 1).length;

  function abrirNueva() {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(null);
    f.reiniciar(formularioInicial);
    setModalAbierto(true);
  }

  function abrirEditar(categoria: Categoria) {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(categoria);
    f.reiniciar({ nombre: categoria.nombre, descripcion: categoria.descripcion ?? "" });
    setModalAbierto(true);
  }

  const cerrarModal = useCallback(() => setModalAbierto(false), []);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorModal("");

    if (!f.validar()) return;

    setGuardando(true);

    try {
      if (editar) {
        await api.put(`/categorias/${editar.id_categoria}`, {
          nombre: f.valores.nombre.trim(),
          descripcion: f.valores.descripcion.trim(),
        });
        setMensaje("Categoría actualizada exitosamente.");
      } else {
        await api.post("/categorias/", {
          nombre: f.valores.nombre.trim(),
          descripcion: f.valores.descripcion.trim() || null,
        });
        setMensaje("Categoría creada exitosamente.");
      }

      setModalAbierto(false);
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(categoria: Categoria) {
    setError("");
    setMensaje("");

    if (
      categoria.estado === 1 &&
      !(await confirmar({
        titulo: "¿Inhabilitar categoría?",
        mensaje: `"${categoria.nombre}" dejará de estar disponible para nuevos productos.`,
        textoConfirmar: "Sí, inhabilitar",
      }))
    ) {
      return;
    }

    try {
      await api.put(`/categorias/${categoria.id_categoria}`, { estado: categoria.estado === 1 ? 0 : 1 });
      setMensaje(categoria.estado === 1 ? "Categoría inhabilitada exitosamente." : "Categoría reactivada exitosamente.");
      await cargar();
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
    }
  }

  return (
    <div className="ts-pagina">
      <Encabezado seccion="Catálogo" titulo="Categorías" descripcion="Agrupa los productos para encontrarlos y organizarlos mejor.">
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
          <button type="button" className="ts-boton ts-boton-primario" onClick={abrirNueva}>
            <Plus size={18} />
            Nueva categoría
          </button>
        )}
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Categorías" valor={formatoNumero(categorias.length)} detalle="Registradas en total" Icono={Tags} tono="azul" />
        <Indicador etiqueta="Activas" valor={formatoNumero(activas)} detalle={`${categorias.length - activas} inhabilitadas`} Icono={Tags} tono="verde" />
      </section>

      <section className="ts-panel">
        <div className="ts-herramientas">
          <label className="ts-buscador">
            <Search size={17} />
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar en cualquier campo..." />
          </label>
        </div>

        {cargando ? (
          <Cargando texto="Cargando categorías" />
        ) : visibles.length === 0 ? (
          <Vacio Icono={Tags} titulo="No hay categorías para mostrar" texto="Crea una categoría para empezar a clasificar productos." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Descripción</th>
                  <th className="ts-num">Productos activos</th>
                  <th>Estado</th>
                  {esAdmin && <th className="ts-num">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map((c) => (
                  <tr key={c.id_categoria}>
                    <td>
                      <strong>{c.nombre}</strong>
                    </td>
                    <td>{c.descripcion || "—"}</td>
                    <td className="ts-num">{formatoNumero(productosPorCategoria.get(c.id_categoria) ?? 0)}</td>
                    <td>
                      <Insignia tono={c.estado === 1 ? "verde" : "gris"}>{c.estado === 1 ? "Activa" : "Inhabilitada"}</Insignia>
                    </td>
                    {esAdmin && (
                      <td className="ts-num">
                        <div className="ts-acciones-fila">
                          <button type="button" className="ts-boton-icono" onClick={() => abrirEditar(c)} title="Editar" aria-label={`Editar ${c.nombre}`}>
                            <Pencil size={17} />
                          </button>
                          <button
                            type="button"
                            className={`ts-boton-icono ${c.estado === 1 ? "ts-boton-icono-peligro" : ""}`}
                            onClick={() => void cambiarEstado(c)}
                            title={c.estado === 1 ? "Inhabilitar" : "Reactivar"}
                            aria-label={c.estado === 1 ? `Inhabilitar ${c.nombre}` : `Reactivar ${c.nombre}`}
                          >
                            {c.estado === 1 ? <Ban size={17} /> : <RotateCcw size={17} />}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalAbierto && (
        <Modal titulo={editar ? "Editar categoría" : "Nueva categoría"} alCerrar={cerrarModal}>
          <form onSubmit={guardar} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />
              <div className="ts-formulario">
                <Campo etiqueta="Nombre" ancho autoFocus {...f.campo("nombre")} />
                <Campo etiqueta="Descripción (opcional)" ancho control="textarea" filas={3} {...f.campo("descripcion")} />
              </div>
            </div>
            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarModal}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Guardando..." : editar ? "Guardar cambios" : "Crear categoría"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {esAdmin && informeAbierto && (
        <InformeModal
          definicion={informeCategorias({ categorias, productos })}
          alCerrar={() => setInformeAbierto(false)}
        />
      )}

      {dialogo}
    </div>
  );
}