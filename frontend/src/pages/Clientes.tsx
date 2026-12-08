import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Ban, Pencil, Plus, RefreshCw, RotateCcw, Search, Users, FileBarChart } from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Cliente } from "../services/tipos";
import { mensajeError } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useConfirmacion } from "../components/Confirmacion";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo } from "../components/Campos";
import { useFormulario, type Regla } from "../services/validacion";
import InformeModal from "../components/InformeModal";
import { informeClientes } from "../services/informes";

type FiltroEstado = "ACTIVOS" | "INACTIVOS" | "TODOS";

type ClienteFormulario = {
  documento: string;
  nombre: string;
  telefono: string;
  correo: string;
};

const formularioInicial: ClienteFormulario = { documento: "", nombre: "", telefono: "", correo: "" };

function reglasCliente(editando: boolean): Partial<Record<keyof ClienteFormulario, Regla>> {
  return {
    // El documento no se edita: solo se valida al crear.
    documento: editando ? undefined : { etiqueta: "Documento", tipo: "digitos", requerido: true, minLen: 5, maxLen: 15 },
    nombre: { etiqueta: "Nombre", tipo: "letras", requerido: true, minLen: 3, maxLen: 100 },
    telefono: { etiqueta: "Teléfono", tipo: "digitos", minLen: 7, maxLen: 15 },
    correo: { etiqueta: "Correo", tipo: "correo", maxLen: 100 },
  };
}

export default function Clientes() {
  // Administrador y vendedor consultan; solo el administrador crea y edita.
  const perfil = usePerfil();
  const { confirmar, dialogo } = useConfirmacion();
  const esAdmin = perfil?.rol === "ADMINISTRADOR";

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("ACTIVOS");

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [errorModal, setErrorModal] = useState("");
  const [informeAbierto, setInformeAbierto] = useState(false);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editar, setEditar] = useState<Cliente | null>(null);
  const f = useFormulario<ClienteFormulario>(formularioInicial, reglasCliente(Boolean(editar)));

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const { data } = await api.get<Cliente[]>("/clientes/", { params: { solo_activos: false } });
      setClientes(data);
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
    return clientes.filter((cliente) => {
      const coincideBusqueda = coincide(busqueda, [
        cliente.documento,
        cliente.nombre,
        cliente.telefono,
        cliente.correo,
        cliente.estado === 1 ? "Activo" : "Inhabilitado",
      ]);

      const coincideEstado =
        filtroEstado === "TODOS" ||
        (filtroEstado === "ACTIVOS" && cliente.estado === 1) ||
        (filtroEstado === "INACTIVOS" && cliente.estado === 0);

      return coincideBusqueda && coincideEstado;
    });
  }, [clientes, busqueda, filtroEstado]);

  const activos = clientes.filter((c) => c.estado === 1).length;

  function abrirNuevo() {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(null);
    f.reiniciar(formularioInicial);
    setModalAbierto(true);
  }

  function abrirEditar(cliente: Cliente) {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(cliente);
    f.reiniciar({
      documento: cliente.documento,
      nombre: cliente.nombre,
      telefono: cliente.telefono ?? "",
      correo: cliente.correo ?? "",
    });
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
        await api.put(`/clientes/${editar.id_cliente}`, {
          nombre: f.valores.nombre.trim(),
          telefono: f.valores.telefono.trim() || null,
          correo: f.valores.correo.trim() || null,
        });
        setMensaje("Cliente actualizado exitosamente.");
      } else {
        await api.post("/clientes/", {
          documento: f.valores.documento.trim(),
          nombre: f.valores.nombre.trim(),
          telefono: f.valores.telefono.trim() || null,
          correo: f.valores.correo.trim() || null,
        });
        setMensaje("Cliente creado exitosamente.");
      }

      setModalAbierto(false);
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(cliente: Cliente) {
    setError("");
    setMensaje("");

    if (
      cliente.estado === 1 &&
      !(await confirmar({
        titulo: "¿Inhabilitar cliente?",
        mensaje: `${cliente.nombre} dejará de estar disponible para nuevas ventas.`,
        textoConfirmar: "Sí, inhabilitar",
      }))
    ) {
      return;
    }

    try {
      await api.put(`/clientes/${cliente.id_cliente}`, { estado: cliente.estado === 1 ? 0 : 1 });
      setMensaje(cliente.estado === 1 ? "Cliente inhabilitado exitosamente." : "Cliente reactivado exitosamente.");
      await cargar();
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
    }
  }

  return (
    <div className="ts-pagina">
      <Encabezado seccion="Operación" titulo="Clientes" descripcion="Personas y empresas a las que les vendes.">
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
            Nuevo cliente
          </button>
        )}
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Clientes" valor={clientes.length} detalle="Registrados en total" Icono={Users} tono="azul" />
        <Indicador etiqueta="Activos" valor={activos} detalle={`${clientes.length - activos} inhabilitados`} Icono={Users} tono="verde" />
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
          <Cargando texto="Cargando clientes" />
        ) : visibles.length === 0 ? (
          <Vacio Icono={Users} titulo="No hay clientes para mostrar" texto="Cambia los filtros o registra un cliente nuevo." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>Documento</th>
                  <th>Nombre</th>
                  <th>Teléfono</th>
                  <th>Correo</th>
                  <th>Estado</th>
                  {esAdmin && <th className="ts-num">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map((c) => (
                  <tr key={c.id_cliente}>
                    <td className="ts-mono">{c.documento}</td>
                    <td>
                      <strong>{c.nombre}</strong>
                    </td>
                    <td>{c.telefono || "—"}</td>
                    <td>{c.correo || "—"}</td>
                    <td>
                      <Insignia tono={c.estado === 1 ? "verde" : "gris"}>{c.estado === 1 ? "Activo" : "Inhabilitado"}</Insignia>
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
        <Modal
          titulo={editar ? "Editar cliente" : "Nuevo cliente"}
          subtitulo={editar ? "El documento no se puede cambiar." : "Registra los datos del cliente."}
          alCerrar={cerrarModal}
        >
          <form onSubmit={guardar} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />
              <div className="ts-formulario">
                <Campo etiqueta="Documento" deshabilitado={Boolean(editar)} {...f.campo("documento")} />
                <Campo etiqueta="Teléfono (opcional)" {...f.campo("telefono")} />
                <Campo etiqueta="Nombre" ancho {...f.campo("nombre")} />
                <Campo etiqueta="Correo (opcional)" ancho placeholder="nombre@dominio.com" {...f.campo("correo")} />
              </div>
            </div>
            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarModal}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Guardando..." : editar ? "Guardar cambios" : "Crear cliente"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {esAdmin && informeAbierto && (
        <InformeModal
          definicion={informeClientes({ clientes, esAdmin: Boolean(esAdmin) })}
          alCerrar={() => setInformeAbierto(false)}
        />
      )}

      {dialogo}
    </div>
  );
}