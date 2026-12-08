import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, CircleAlert, RefreshCw, ScrollText, ShieldCheck } from "lucide-react";
import api from "../services/api";
import type { RegistroAuditoria, Usuario } from "../services/tipos";
import { formatoFechaHora, mensajeError } from "../services/utilidades";
import { Aviso, Cargando, Encabezado, Indicador, Insignia, Vacio } from "../components/Comunes";
import { useAutoRefresco } from "../services/autoRefresco";
import type { Tono } from "../components/Comunes";

// Módulos y acciones que registra el backend (services/*.py).
const MODULOS = ["AUTH", "USUARIOS", "CATEGORIAS", "PRODUCTOS", "CLIENTES", "PROVEEDORES", "VENTAS", "COMPRAS", "INVENTARIO"];
const ACCIONES = ["LOGIN", "LOGIN_FALLIDO", "CREAR", "ACTUALIZAR", "INHABILITAR", "ANULAR", "AJUSTE"];

const tonoAccion: Record<string, Tono> = {
  LOGIN: "verde",
  LOGIN_FALLIDO: "rojo",
  CREAR: "azul",
  ACTUALIZAR: "cian",
  INHABILITAR: "ambar",
  ANULAR: "rojo",
  AJUSTE: "violeta",
};

function textoAccion(accion: string): string {
  return accion
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^./, (letra) => letra.toUpperCase());
}

export default function Auditoria() {
  // Solo el administrador consulta la auditoría.
  const [registros, setRegistros] = useState<RegistroAuditoria[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);

  const [filtroUsuario, setFiltroUsuario] = useState("");
  const [filtroModulo, setFiltroModulo] = useState("");
  const [filtroAccion, setFiltroAccion] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [limite, setLimite] = useState("100");

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      const [auditoria, usrs] = await Promise.allSettled([
        api.get<RegistroAuditoria[]>("/auditoria/", {
          params: {
            id_usuario: filtroUsuario || undefined,
            modulo: filtroModulo || undefined,
            accion: filtroAccion || undefined,
            desde: desde || undefined,
            hasta: hasta || undefined,
            limite: Number(limite),
          },
        }),
        api.get<Usuario[]>("/usuarios/"),
      ]);

      if (auditoria.status === "rejected") throw auditoria.reason;
      setRegistros(auditoria.value.data);
      if (usrs.status === "fulfilled") setUsuarios(usrs.value.data);
    } catch (errorApi: unknown) {
      if (!silencioso) setError(mensajeError(errorApi));
    } finally {
      setCargando(false);
    }
  }, [filtroUsuario, filtroModulo, filtroAccion, desde, hasta, limite]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Se actualiza solo cada 30 segundos y al volver a la pestaña.
  useAutoRefresco(() => void cargar(true));

  const resumen = useMemo(
    () => ({
      total: registros.length,
      fallidos: registros.filter((r) => r.accion === "LOGIN_FALLIDO").length,
      anulaciones: registros.filter((r) => r.accion === "ANULAR").length,
    }),
    [registros]
  );

  function limpiarFiltros() {
    setFiltroUsuario("");
    setFiltroModulo("");
    setFiltroAccion("");
    setDesde("");
    setHasta("");
    setLimite("100");
  }

  return (
    <div className="ts-pagina">
      <Encabezado seccion="Administración" titulo="Auditoría" descripcion="Quién hizo qué y cuándo: inicios de sesión, cambios, ventas, compras y anulaciones.">
        <button type="button" className="ts-boton ts-boton-secundario" onClick={() => void cargar()} disabled={cargando}>
          <RefreshCw size={17} className={cargando ? "ts-girando" : ""} />
          Actualizar
        </button>
      </Encabezado>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />

      <section className="ts-indicadores">
        <Indicador etiqueta="Registros" valor={resumen.total} detalle="Con los filtros actuales" Icono={ScrollText} tono="azul" />
        <Indicador etiqueta="Inicios fallidos" valor={resumen.fallidos} detalle="Intentos con usuario inactivo" Icono={CircleAlert} tono={resumen.fallidos ? "rojo" : "verde"} />
        <Indicador etiqueta="Anulaciones" valor={resumen.anulaciones} detalle="Ventas y compras anuladas" Icono={Activity} tono={resumen.anulaciones ? "ambar" : "gris"} />
      </section>

      <section className="ts-panel">
        <div className="ts-herramientas">
          <select className="ts-select" value={filtroUsuario} onChange={(e) => setFiltroUsuario(e.target.value)} aria-label="Filtrar por usuario">
            <option value="">Todos los usuarios</option>
            {usuarios.map((u) => (
              <option key={u.id_usuario} value={u.id_usuario}>
                {u.usuario} · {u.nombres} {u.apellidos}
              </option>
            ))}
          </select>

          <select className="ts-select" value={filtroModulo} onChange={(e) => setFiltroModulo(e.target.value)} aria-label="Filtrar por módulo">
            <option value="">Todos los módulos</option>
            {MODULOS.map((m) => (
              <option key={m} value={m}>
                {textoAccion(m)}
              </option>
            ))}
          </select>

          <select className="ts-select" value={filtroAccion} onChange={(e) => setFiltroAccion(e.target.value)} aria-label="Filtrar por acción">
            <option value="">Todas las acciones</option>
            {ACCIONES.map((a) => (
              <option key={a} value={a}>
                {textoAccion(a)}
              </option>
            ))}
          </select>

          <label className="ts-fecha">
            <span>Desde</span>
            <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label className="ts-fecha">
            <span>Hasta</span>
            <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
          </label>

          <select className="ts-select" value={limite} onChange={(e) => setLimite(e.target.value)} aria-label="Cantidad de registros">
            <option value="50">Últimos 50</option>
            <option value="100">Últimos 100</option>
            <option value="250">Últimos 250</option>
            <option value="500">Últimos 500</option>
          </select>

          <button type="button" className="ts-boton ts-boton-secundario" onClick={limpiarFiltros}>
            Limpiar filtros
          </button>
        </div>

        {cargando ? (
          <Cargando texto="Cargando auditoría" />
        ) : registros.length === 0 ? (
          <Vacio Icono={ShieldCheck} titulo="Sin registros" texto="No hay actividad que coincida con los filtros seleccionados." />
        ) : (
          <div className="ts-tabla-envoltura">
            <table className="ts-tabla">
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Usuario</th>
                  <th>Módulo</th>
                  <th>Acción</th>
                  <th>Descripción</th>
                </tr>
              </thead>
              <tbody>
                {registros.map((r) => (
                  <tr key={r.id_auditoria}>
                    <td>{formatoFechaHora(r.fecha_hora)}</td>
                    <td className="ts-mono">{r.usuario ?? "—"}</td>
                    <td>{textoAccion(r.modulo)}</td>
                    <td>
                      <Insignia tono={tonoAccion[r.accion] ?? "gris"}>{textoAccion(r.accion)}</Insignia>
                    </td>
                    <td>{r.descripcion || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}