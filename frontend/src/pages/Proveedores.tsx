import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Ban, Pencil, Plus, RefreshCw, RotateCcw, Search, Truck, FileBarChart } from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Proveedor } from "../services/tipos";
import { mensajeError } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useConfirmacion } from "../components/Confirmacion";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo } from "../components/Campos";
import { useFormulario, type Regla } from "../services/validacion";
import InformeModal from "../components/InformeModal";
import { informeProveedores } from "../services/informes";

type FiltroEstado = "ACTIVOS" | "INACTIVOS" | "TODOS";

type ProveedorFormulario = {
  nit: string;
  nombre: string;
  contacto: string;
  telefono: string;
  correo: string;
};

const formularioInicial: ProveedorFormulario = { nit: "", nombre: "", contacto: "", telefono: "", correo: "" };

function reglasProveedor(editando: boolean): Partial<Record<keyof ProveedorFormulario, Regla>> {
  return {
    // El NIT no se edita: solo se valida al crear.
    nit: editando ? undefined : { etiqueta: "NIT", tipo: "nit", requerido: true, maxLen: 17 },
    nombre: { etiqueta: "Nombre", tipo: "letras", requerido: true, minLen: 3, maxLen: 100 },
    contacto: { etiqueta: "Persona de contacto", tipo: "letras", minLen: 3, maxLen: 80 },
    telefono: { etiqueta: "Teléfono", tipo: "digitos", minLen: 7, maxLen: 15 },
    correo: { etiqueta: "Correo", tipo: "correo", maxLen: 100 },
  };
}

export default function Proveedores() {
  // Administrador y encargado de inventario consultan; solo el administrador crea y edita.
  const perfil = usePerfil();
  const { confirmar, dialogo } = useConfirmacion();
  const esAdmin = perfil?.rol === "ADMINISTRADOR";

  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("ACTIVOS");

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [informeAbierto, setInformeAbierto] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editar, setEditar] = useState<Proveedor | null>(null);
  const f = useFormulario<ProveedorFormulario>(formularioInicial, reglasProveedor(Boolean(editar)));

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const { data } = await api.get<Proveedor[]>("/proveedores/", { params: { solo_activos: false } });
      setProveedores(data);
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

  const visibles = useMemo(() => {
    return proveedores.filter((proveedor) => {
      const coincideBusqueda = coincide(busqueda, [
        proveedor.nit,
        proveedor.nombre,
        proveedor.contacto,
        proveedor.telefono,
        proveedor.correo,
        proveedor.estado === 1 ? "Activo" : "Inhabilitado",
      ]);

      const coincideEstado =
        filtroEstado === "TODOS" ||
        (filtroEstado === "ACTIVOS" && proveedor.estado === 1) ||
        (filtroEstado === "INACTIVOS" && proveedor.estado === 0);

      return coincideBusqueda && coincideEstado;
    });
  }, [proveedores, busqueda, filtroEstado]);

  const activos = proveedores.filter((p) => p.estado === 1).length;

  function abrirNuevo() {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(null);
    f.reiniciar(formularioInicial);
    setModalAbierto(true);
  }

  function abrirEditar(proveedor: Proveedor) {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(proveedor);
    f.reiniciar({
      nit: proveedor.nit,
      nombre: proveedor.nombre,
      contacto: proveedor.contacto ?? "",
      telefono: proveedor.telefono ?? "",
      correo: proveedor.correo ?? "",
    });
    setModalAbierto(true);
  }

  const cerrarModal = useCallback(() => setModalAbierto(false), []);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorModal("");

    if (!f.validar()) return;

    const datos = {
      nombre: f.valores.nombre.trim(),
      contacto: f.valores.contacto.trim() || null,
      telefono: f.valores.telefono.trim() || null,
      correo: f.valores.correo.trim() || null,
    };

    setGuardando(true);

    try {
      if (editar) {
        await api.put(`/proveedores/${editar.id_proveedor}`, datos);
        setMensaje("Proveedor actualizado exitosamente.");
      } else {
        await api.post("/proveedores/", { nit: f.valores.nit.trim(), ...datos });
        setMensaje("Proveedor creado exitosamente.");
      }

      setModalAbierto(false);
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(proveedor: Proveedor) {
    setError("");
    setMensaje("");

    if (
      proveedor.estado === 1 &&
      !(await confirmar({
        titulo: "¿Inhabilitar proveedor?",
        mensaje: `${proveedor.nombre} dejará de estar disponible para nuevas compras.`,
        textoConfirmar: "Sí, inhabilitar",
      }))
    ) {
      return;
    }

    try {
      await api.put(`/proveedores/${proveedor.id_proveedor}`, { estado: proveedor.estado === 1 ? 0 : 1 });
      setMensaje(proveedor.estado === 1 ? "Proveedor inhabilitado exitosamente." : "Proveedor reactivado exitosamente.");
      await cargar();
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
    }
  }

  return (
    <div className="ts-pagina">
      <Encabezado seccion="Operación" titulo="Proveedores" descripcion="Empresas a las que le compras mercancía.">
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
            Nuevo proveedor
          </button>
        )}
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Proveedores" valor={proveedores.length} detalle="Registrados en total" Icono={Truck} tono="azul" />
        <Indicador etiqueta="Activos" valor={activos} detalle={`${proveedores.length - activos} inhabilitados`} Icono={Truck} tono="verde" />
      </section>

      <section className="ts-panel">
        <div className="ts-herramientas">
          <label className="ts-buscador">
            <Search size={17} />
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar en cualquier campo..." />
          </label>
          <select className="ts-select" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as FiltroEstado)} aria-label="Filtrar por estado">
            <option value="ACTIVOS">Activos</option>
            <option value="INACTIVOS">Inhabilitados</option>
            <option value="TODOS">Todos</option>
          </select>
        </div>

        {cargando ? (
          <Cargando texto="Cargando proveedores" />
        ) : visibles.length === 0 ? (
          <Vacio Icono={Truck} titulo="No hay proveedores para mostrar" texto="Cambia los filtros o registra un proveedor nuevo." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>NIT</th>
                  <th>Proveedor</th>
                  <th>Contacto</th>
                  <th>Teléfono</th>
                  <th>Correo</th>
                  <th>Estado</th>
                  {esAdmin && <th className="ts-num">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map((p) => (
                  <tr key={p.id_proveedor}>
                    <td className="ts-mono">{p.nit}</td>
                    <td>
                      <strong>{p.nombre}</strong>
                    </td>
                    <td>{p.contacto || "—"}</td>
                    <td>{p.telefono || "—"}</td>
                    <td>{p.correo || "—"}</td>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalAbierto && (
        <Modal
          titulo={editar ? "Editar proveedor" : "Nuevo proveedor"}
          subtitulo={editar ? "El NIT no se puede cambiar." : "Registra los datos del proveedor."}
          alCerrar={cerrarModal}
        >
          <form onSubmit={guardar} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />
              <div className="ts-formulario">
                <Campo etiqueta="NIT" deshabilitado={Boolean(editar)} placeholder="900123456-7" {...f.campo("nit")} />
                <Campo etiqueta="Teléfono (opcional)" {...f.campo("telefono")} />
                <Campo etiqueta="Nombre" ancho {...f.campo("nombre")} />
                <Campo etiqueta="Persona de contacto (opcional)" {...f.campo("contacto")} />
                <Campo etiqueta="Correo (opcional)" placeholder="nombre@dominio.com" {...f.campo("correo")} />
              </div>
            </div>
            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarModal}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Guardando..." : editar ? "Guardar cambios" : "Crear proveedor"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {esAdmin && informeAbierto && (
        <InformeModal
          definicion={informeProveedores({ proveedores })}
          alCerrar={() => setInformeAbierto(false)}
        />
      )}

      {dialogo}
    </div>
  );
}