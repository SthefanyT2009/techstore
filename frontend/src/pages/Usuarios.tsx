import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Ban, Pencil, Plus, RefreshCw, RotateCcw, Search, ShieldCheck, Users } from "lucide-react";
import api from "../services/api";
import { usePerfil } from "../services/autenticacion";
import type { Rol, Usuario } from "../services/tipos";
import { formatoFecha, iniciales, mensajeError, textoRol } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Modal, Vacio } from "../components/Comunes";
import { useConfirmacion } from "../components/Confirmacion";
import { useAutoRefresco } from "../services/autoRefresco";
import { coincide } from "../services/busqueda";
import { Campo } from "../components/Campos";
import { useFormulario, type Regla } from "../services/validacion";
import type { Tono } from "../components/Comunes";

type FiltroEstado = "ACTIVOS" | "INACTIVOS" | "TODOS";

type UsuarioFormulario = {
  nombres: string;
  apellidos: string;
  cedula: string;
  correo: string;
  usuario: string;
  password: string;
  rol: string;
  estado: string;
};

const formularioInicial: UsuarioFormulario = {
  nombres: "",
  apellidos: "",
  cedula: "",
  correo: "",
  usuario: "",
  password: "",
  rol: "VENDEDOR",
  estado: "1",
};

const tonoRol: Record<Rol, Tono> = {
  ADMINISTRADOR: "violeta",
  VENDEDOR: "azul",
  ENCARGADO_INVENTARIO: "cian",
};

const roles: Rol[] = ["ADMINISTRADOR", "VENDEDOR", "ENCARGADO_INVENTARIO"];

function reglasUsuario(editando: boolean): Partial<Record<keyof UsuarioFormulario, Regla>> {
  return {
    nombres: { etiqueta: "Nombres", tipo: "letras", requerido: true, minLen: 2, maxLen: 50 },
    apellidos: { etiqueta: "Apellidos", tipo: "letras", requerido: true, minLen: 2, maxLen: 50 },
    // La cédula y el usuario no se editan: solo se validan al crear.
    cedula: editando ? undefined : { etiqueta: "Cédula", tipo: "digitos", requerido: true, minLen: 5, maxLen: 15 },
    usuario: editando ? undefined : { etiqueta: "Usuario", tipo: "usuario", requerido: true, minLen: 3, maxLen: 30 },
    correo: { etiqueta: "Correo", tipo: "correo", requerido: true, maxLen: 100 },
    rol: { etiqueta: "Rol", tipo: "seleccion", requerido: true },
    // Al editar, la contraseña es opcional: si queda vacía se conserva la actual.
    password: { etiqueta: "Contraseña", tipo: "password", requerido: !editando, minLen: 8, maxLen: 64 },
  };
}

export default function Usuarios() {
  // Módulo exclusivo del administrador (el backend responde 403 a los demás roles).
  const perfil = usePerfil();
  const { confirmar, dialogo } = useConfirmacion();

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtroRol, setFiltroRol] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>("ACTIVOS");

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [errorModal, setErrorModal] = useState("");

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editar, setEditar] = useState<Usuario | null>(null);
  const f = useFormulario<UsuarioFormulario>(formularioInicial, reglasUsuario(Boolean(editar)));

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const { data } = await api.get<Usuario[]>("/usuarios/");
      setUsuarios(data);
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
    return usuarios.filter((u) => {
      const coincideBusqueda = coincide(busqueda, [
        u.nombres,
        u.apellidos,
        u.usuario,
        u.correo,
        u.cedula,
        textoRol(u.rol),
        u.estado === 1 ? "Activo" : "Inhabilitado",
        formatoFecha(u.fecha_creacion),
      ]);
      const coincideRol = !filtroRol || u.rol === filtroRol;
      const coincideEstado =
        filtroEstado === "TODOS" ||
        (filtroEstado === "ACTIVOS" && u.estado === 1) ||
        (filtroEstado === "INACTIVOS" && u.estado === 0);

      return coincideBusqueda && coincideRol && coincideEstado;
    });
  }, [usuarios, busqueda, filtroRol, filtroEstado]);

  const activos = usuarios.filter((u) => u.estado === 1).length;
  const contar = (rol: Rol) => usuarios.filter((u) => u.rol === rol && u.estado === 1).length;

  function abrirNuevo() {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(null);
    f.reiniciar(formularioInicial);
    setModalAbierto(true);
  }

  function abrirEditar(usuario: Usuario) {
    setError("");
    setMensaje("");
    setErrorModal("");
    setEditar(usuario);
    f.reiniciar({
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      cedula: usuario.cedula,
      correo: usuario.correo,
      usuario: usuario.usuario,
      password: "",
      rol: usuario.rol,
      estado: String(usuario.estado),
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
        await api.put(`/usuarios/${editar.id_usuario}`, {
          nombres: f.valores.nombres.trim(),
          apellidos: f.valores.apellidos.trim(),
          correo: f.valores.correo.trim(),
          rol: f.valores.rol,
          estado: Number(f.valores.estado),
          // Solo se envía si el administrador escribió una contraseña nueva.
          ...(f.valores.password ? { password: f.valores.password } : {}),
        });
        setMensaje("Usuario actualizado exitosamente.");
      } else {
        await api.post("/usuarios/", {
          nombres: f.valores.nombres.trim(),
          apellidos: f.valores.apellidos.trim(),
          cedula: f.valores.cedula.trim(),
          correo: f.valores.correo.trim(),
          usuario: f.valores.usuario.trim(),
          password: f.valores.password,
          rol: f.valores.rol,
        });
        setMensaje("Usuario creado exitosamente.");
      }

      setModalAbierto(false);
      await cargar();
    } catch (errorApi: unknown) {
      setErrorModal(mensajeError(errorApi));
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(usuario: Usuario) {
    setError("");
    setMensaje("");

    if (
      usuario.estado === 1 &&
      !(await confirmar({
        titulo: "¿Inhabilitar usuario?",
        mensaje: `${usuario.nombres} ${usuario.apellidos} ya no podrá iniciar sesión.`,
        textoConfirmar: "Sí, inhabilitar",
      }))
    ) {
      return;
    }

    try {
      await api.put(`/usuarios/${usuario.id_usuario}`, { estado: usuario.estado === 1 ? 0 : 1 });
      setMensaje(usuario.estado === 1 ? "Usuario inhabilitado exitosamente." : "Usuario reactivado exitosamente.");
      await cargar();
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
    }
  }

  return (
    <div className="ts-pagina">
      <Encabezado seccion="Administración" titulo="Usuarios" descripcion="Crea cuentas y define qué puede hacer cada persona según su rol.">
        <button type="button" className="ts-boton ts-boton-secundario" onClick={() => void cargar()} disabled={cargando}>
          <RefreshCw size={17} className={cargando ? "ts-girando" : ""} />
          Actualizar
        </button>
        <button type="button" className="ts-boton ts-boton-primario" onClick={abrirNuevo}>
          <Plus size={18} />
          Nuevo usuario
        </button>
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />
      <Aviso tipo="exito" texto={mensaje} alCerrar={() => setMensaje("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Usuarios activos" valor={activos} detalle={`${usuarios.length - activos} inhabilitados`} Icono={Users} tono="azul" />
        <Indicador etiqueta="Administradores" valor={contar("ADMINISTRADOR")} detalle="Acceso total" Icono={ShieldCheck} tono="violeta" />
        <Indicador etiqueta="Vendedores" valor={contar("VENDEDOR")} detalle="Registran ventas" Icono={Users} tono="verde" />
        <Indicador etiqueta="Encargados de inventario" valor={contar("ENCARGADO_INVENTARIO")} detalle="Registran compras" Icono={Users} tono="cian" />
      </section>

      <section className="ts-panel">
        <div className="ts-herramientas">
          <label className="ts-buscador">
            <Search size={17} />
            <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar en cualquier campo..." />
          </label>

          <select className="ts-select" value={filtroRol} onChange={(e) => setFiltroRol(e.target.value)} aria-label="Filtrar por rol">
            <option value="">Todos los roles</option>
            {roles.map((rol) => (
              <option key={rol} value={rol}>
                {textoRol(rol)}
              </option>
            ))}
          </select>

          <select className="ts-select" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as FiltroEstado)} aria-label="Filtrar por estado">
            <option value="ACTIVOS">Activos</option>
            <option value="INACTIVOS">Inhabilitados</option>
            <option value="TODOS">Todos</option>
          </select>
        </div>

        {cargando ? (
          <Cargando texto="Cargando usuarios" />
        ) : visibles.length === 0 ? (
          <Vacio Icono={Users} titulo="No hay usuarios para mostrar" texto="Cambia los filtros o crea un usuario nuevo." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>Persona</th>
                  <th>Usuario</th>
                  <th>Cédula</th>
                  <th>Rol</th>
                  <th>Creado</th>
                  <th>Estado</th>
                  <th className="ts-num">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((u) => {
                  const esYo = perfil?.id_usuario === u.id_usuario;
                  return (
                    <tr key={u.id_usuario}>
                      <td>
                        <div className="ts-persona">
                          <span className="ts-avatar">{iniciales(`${u.nombres} ${u.apellidos}`)}</span>
                          <div className="ts-celda-principal">
                            <strong>
                              {u.nombres} {u.apellidos}
                              {esYo && " (tú)"}
                            </strong>
                            <span>{u.correo}</span>
                          </div>
                        </div>
                      </td>
                      <td className="ts-mono">{u.usuario}</td>
                      <td className="ts-mono">{u.cedula}</td>
                      <td>
                        <Insignia tono={tonoRol[u.rol]}>{textoRol(u.rol)}</Insignia>
                      </td>
                      <td>{formatoFecha(u.fecha_creacion)}</td>
                      <td>
                        <Insignia tono={u.estado === 1 ? "verde" : "gris"}>{u.estado === 1 ? "Activo" : "Inhabilitado"}</Insignia>
                      </td>
                      <td className="ts-num">
                        <div className="ts-acciones-fila">
                          <button type="button" className="ts-boton-icono" onClick={() => abrirEditar(u)} title="Editar" aria-label={`Editar a ${u.nombres}`}>
                            <Pencil size={17} />
                          </button>
                          <button
                            type="button"
                            className={`ts-boton-icono ${u.estado === 1 ? "ts-boton-icono-peligro" : ""}`}
                            onClick={() => void cambiarEstado(u)}
                            disabled={esYo}
                            title={esYo ? "No puedes inhabilitar tu propia cuenta" : u.estado === 1 ? "Inhabilitar" : "Reactivar"}
                            aria-label={u.estado === 1 ? `Inhabilitar a ${u.nombres}` : `Reactivar a ${u.nombres}`}
                          >
                            {u.estado === 1 ? <Ban size={17} /> : <RotateCcw size={17} />}
                          </button>
                        </div>
                      </td>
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
          titulo={editar ? "Editar usuario" : "Nuevo usuario"}
          subtitulo={editar ? "La cédula y el nombre de usuario no se pueden cambiar." : "La persona usará el usuario y la contraseña para iniciar sesión."}
          alCerrar={cerrarModal}
        >
          <form onSubmit={guardar} noValidate>
            <div className="ts-modal-cuerpo">
              <Aviso tipo="error" texto={errorModal} alCerrar={() => setErrorModal("")} />

              <div className="ts-formulario">
                <Campo etiqueta="Nombres" {...f.campo("nombres")} />
                <Campo etiqueta="Apellidos" {...f.campo("apellidos")} />
                <Campo etiqueta="Cédula" deshabilitado={Boolean(editar)} {...f.campo("cedula")} />
                <Campo etiqueta="Usuario" deshabilitado={Boolean(editar)} {...f.campo("usuario")} />
                <Campo etiqueta="Correo" ancho placeholder="nombre@dominio.com" {...f.campo("correo")} />
                <Campo
                  etiqueta="Rol"
                  control="select"
                  textoVacio="Selecciona un rol..."
                  opciones={roles.map((rol) => ({ valor: rol, texto: textoRol(rol) }))}
                  {...f.campo("rol")}
                />
                <Campo
                  etiqueta={editar ? "Nueva contraseña (opcional)" : "Contraseña"}
                  autoComplete="new-password"
                  placeholder={editar ? "Déjala vacía para conservarla" : "Mínimo 8 caracteres"}
                  {...f.campo("password")}
                />
              </div>
            </div>
            <footer className="ts-modal-pie">
              <button type="button" className="ts-boton ts-boton-secundario" onClick={cerrarModal}>
                Cancelar
              </button>
              <button type="submit" className="ts-boton ts-boton-primario" disabled={guardando}>
                {guardando ? "Guardando..." : editar ? "Guardar cambios" : "Crear usuario"}
              </button>
            </footer>
          </form>
        </Modal>
      )}

      {dialogo}
    </div>
  );
}