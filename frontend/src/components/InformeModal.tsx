import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import { Aviso, Cargando, Modal } from "./Comunes";
import {
  descargarBlob,
  dibujarGrafica,
  generarExcel,
  generarPDF,
  type CampoFiltro,
  type DefinicionInforme,
  type InformeDatos,
} from "../services/exportar";
import { fechaISO, formatoNumero, haceDias, mensajeError } from "../services/utilidades";

interface Props {
  definicion: DefinicionInforme;
  alCerrar: () => void;
}

function valoresIniciales(campos: CampoFiltro[]): Record<string, string> {
  const valores: Record<string, string> = {};
  campos.forEach((campo) => {
    valores[campo.clave] = campo.tipo === "select" ? (campo.porDefecto ?? (campo.sinTodos ? (campo.opciones[0]?.valor ?? "") : "")) : "";
  });
  return valores;
}

/**
 * Ventana de reportes: el usuario elige los filtros (varios a la vez), ve una vista previa
 * con indicadores y gráficas, decide qué partes incluir y descarga el archivo en Excel o PDF.
 */
export default function InformeModal({ definicion, alCerrar }: Props) {
  const [valores, setValores] = useState<Record<string, string>>(() => valoresIniciales(definicion.campos));
  const [datos, setDatos] = useState<InformeDatos | null>(null);
  const [huellaVista, setHuellaVista] = useState("");
  const [generando, setGenerando] = useState(false);
  const [descargando, setDescargando] = useState<"" | "excel" | "pdf">("");
  const [error, setError] = useState("");

  // Lo que el usuario desmarca queda aquí; lo nuevo siempre entra marcado.
  const [excluidos, setExcluidos] = useState<Set<string>>(new Set());
  const [incluirIndicadores, setIncluirIndicadores] = useState(true);

  const tieneRango = definicion.campos.some((c) => c.clave === "desde") && definicion.campos.some((c) => c.clave === "hasta");

  function cambiar(clave: string, valor: string) {
    setValores((anterior) => ({ ...anterior, [clave]: valor }));
  }

  function rango(desde: string, hasta: string) {
    setValores((anterior) => ({ ...anterior, desde, hasta }));
  }

  function validar(): string {
    if (valores.desde && valores.hasta && valores.desde > valores.hasta) {
      return "La fecha inicial no puede ser mayor que la fecha final.";
    }
    return "";
  }

  async function calcular(): Promise<InformeDatos | null> {
    const problema = validar();
    if (problema) {
      setError(problema);
      return null;
    }

    setError("");
    const resultado = await definicion.generar(valores);
    setDatos(resultado);
    setHuellaVista(JSON.stringify(valores));
    return resultado;
  }

  async function actualizarVista() {
    setGenerando(true);
    try {
      await calcular();
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
    } finally {
      setGenerando(false);
    }
  }

  // Vista previa inicial al abrir la ventana.
  useEffect(() => {
    void actualizarVista();
    // eslint-disable-next-line
  }, []);

  const imagenes = useMemo(() => (datos ? datos.graficas.map((g) => ({ titulo: g.titulo, url: dibujarGrafica(g) })) : []), [datos]);

  function alternar(clave: string) {
    setExcluidos((anterior) => {
      const siguiente = new Set(anterior);
      if (siguiente.has(clave)) siguiente.delete(clave);
      else siguiente.add(clave);
      return siguiente;
    });
  }

  async function descargar(formato: "excel" | "pdf") {
    setDescargando(formato);
    setError("");

    try {
      // Si cambió algún filtro después de la vista previa, se recalcula antes de descargar.
      const vigente = datos && huellaVista === JSON.stringify(valores);
      const base = vigente ? datos : await calcular();
      if (!base) return;

      const contenido: InformeDatos = {
        ...base,
        indicadores: incluirIndicadores ? base.indicadores : [],
        graficas: base.graficas.filter((g) => !excluidos.has(`g:${g.titulo}`)),
        tablas: base.tablas.filter((t) => !excluidos.has(`t:${t.titulo}`)),
      };

      if (contenido.graficas.length === 0 && contenido.tablas.length === 0 && contenido.indicadores.length === 0) {
        setError("Selecciona al menos una sección para incluir en el archivo.");
        return;
      }

      const nombre = `${definicion.archivo}_${fechaISO()}`;

      if (formato === "excel") {
        descargarBlob(await generarExcel(contenido), `${nombre}.xlsx`);
      } else {
        descargarBlob(await generarPDF(contenido), `${nombre}.pdf`);
      }
    } catch (errorApi: unknown) {
      setError(mensajeError(errorApi));
    } finally {
      setDescargando("");
    }
  }

  const vistaDesactualizada = datos !== null && huellaVista !== JSON.stringify(valores);

  return (
    <Modal titulo={`Reportes de ${definicion.modulo}`} subtitulo={definicion.descripcion} ancho="amplio" alCerrar={alCerrar}>
      <div className="ts-modal-cuerpo">
        <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />

        <section className="ts-informe-bloque">
          <h3>1. Elige qué quieres reportar</h3>

          {tieneRango && (
            <div className="ts-chips ts-informe-atajos" role="group" aria-label="Atajos de fechas">
              <button type="button" className="ts-chip" onClick={() => rango(fechaISO(), fechaISO())}>
                Hoy
              </button>
              <button type="button" className="ts-chip" onClick={() => rango(haceDias(6), fechaISO())}>
                Últimos 7 días
              </button>
              <button type="button" className="ts-chip" onClick={() => rango(haceDias(29), fechaISO())}>
                Últimos 30 días
              </button>
              <button type="button" className="ts-chip" onClick={() => rango(`${fechaISO().slice(0, 8)}01`, fechaISO())}>
                Este mes
              </button>
              <button type="button" className="ts-chip" onClick={() => rango("", "")}>
                Todo el historial
              </button>
            </div>
          )}

          <div className="ts-formulario ts-informe-filtros">
            {definicion.campos.map((campo) =>
              campo.tipo === "fecha" ? (
                <label key={campo.clave} className="ts-campo">
                  <span>{campo.etiqueta}</span>
                  <input
                    type="date"
                    value={valores[campo.clave] ?? ""}
                    max={campo.clave === "desde" ? valores.hasta || undefined : undefined}
                    min={campo.clave === "hasta" ? valores.desde || undefined : undefined}
                    onChange={(e) => cambiar(campo.clave, e.target.value)}
                  />
                </label>
              ) : (
                <label key={campo.clave} className="ts-campo">
                  <span>{campo.etiqueta}</span>
                  <select value={valores[campo.clave] ?? ""} onChange={(e) => cambiar(campo.clave, e.target.value)}>
                    {!campo.sinTodos && <option value="">{campo.textoTodos ?? "Todos"}</option>}
                    {campo.opciones.map((opcion) => (
                      <option key={opcion.valor} value={opcion.valor}>
                        {opcion.texto}
                      </option>
                    ))}
                  </select>
                </label>
              )
            )}
          </div>

          <div className="ts-informe-actualizar">
            <button type="button" className="ts-boton ts-boton-secundario" onClick={() => void actualizarVista()} disabled={generando}>
              <RefreshCw size={16} className={generando ? "ts-girando" : ""} />
              Actualizar vista previa
            </button>
            {vistaDesactualizada && !generando && <span className="ts-informe-aviso">Cambiaste los filtros: actualiza la vista previa para verlos aplicados.</span>}
          </div>
        </section>

        <section className="ts-informe-bloque">
          <h3>2. Vista previa y contenido del archivo</h3>

          {generando && !datos ? (
            <Cargando texto="Preparando el informe" />
          ) : datos ? (
            <>
              {datos.indicadores.length > 0 && (
                <>
                  <label className="ts-informe-seleccion">
                    <input type="checkbox" checked={incluirIndicadores} onChange={(e) => setIncluirIndicadores(e.target.checked)} />
                    <strong>Incluir indicadores</strong>
                  </label>
                  <div className="ts-informe-kpis">
                    {datos.indicadores.map((indicador) => (
                      <div key={indicador.etiqueta} className={`ts-informe-kpi ${incluirIndicadores ? "" : "ts-informe-apagado"}`}>
                        <span>{indicador.etiqueta}</span>
                        <strong>{indicador.valor}</strong>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {datos.graficas.length > 0 && (
                <div className="ts-informe-graficas">
                  {datos.graficas.map((grafica, i) => {
                    const clave = `g:${grafica.titulo}`;
                    const incluida = !excluidos.has(clave);
                    return (
                      <figure key={clave} className={`ts-informe-grafica ${incluida ? "" : "ts-informe-apagado"}`}>
                        <label className="ts-informe-seleccion">
                          <input type="checkbox" checked={incluida} onChange={() => alternar(clave)} />
                          <strong>{grafica.titulo}</strong>
                        </label>
                        {imagenes[i] && <img src={imagenes[i].url} alt={grafica.titulo} />}
                      </figure>
                    );
                  })}
                </div>
              )}

              {datos.tablas.length > 0 && (
                <div className="ts-informe-tablas">
                  <strong className="ts-informe-subtitulo">Tablas de datos</strong>
                  {datos.tablas.map((tabla) => {
                    const clave = `t:${tabla.titulo}`;
                    return (
                      <label key={clave} className="ts-informe-seleccion ts-informe-tabla-fila">
                        <input type="checkbox" checked={!excluidos.has(clave)} onChange={() => alternar(clave)} />
                        <span>{tabla.titulo}</span>
                        <small>{formatoNumero(tabla.filas.length)} registros · {tabla.columnas.length} columnas</small>
                      </label>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <p className="ts-nota">No se pudo preparar la vista previa. Revisa los filtros y vuelve a intentarlo.</p>
          )}
        </section>
      </div>

      <footer className="ts-modal-pie">
        <button type="button" className="ts-boton ts-boton-secundario" onClick={alCerrar}>
          Cerrar
        </button>
        <button type="button" className="ts-boton ts-boton-excel" onClick={() => void descargar("excel")} disabled={descargando !== "" || generando}>
          <FileSpreadsheet size={17} />
          {descargando === "excel" ? "Generando Excel..." : "Descargar Excel"}
        </button>
        <button type="button" className="ts-boton ts-boton-pdf" onClick={() => void descargar("pdf")} disabled={descargando !== "" || generando}>
          <FileText size={17} />
          {descargando === "pdf" ? "Generando PDF..." : "Descargar PDF"}
        </button>
      </footer>
    </Modal>
  );
}