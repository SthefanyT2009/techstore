/**
 * Motor de informes de TechStore.
 *
 * Recibe un informe ya calculado (indicadores, gráficas y tablas) y lo convierte en
 * un archivo PDF o Excel con diseño. Las gráficas se dibujan en un canvas y se
 * incrustan como imagen, así no hace falta ninguna librería de gráficos.
 *
 * Dependencias (se instalan con npm):  exceljs, jspdf, jspdf-autotable
 */
import { formatoMoneda, formatoNumero } from "./utilidades";

/* =========================================================
   TIPOS
========================================================= */

export type FormatoColumna = "texto" | "moneda" | "numero";
export type Celda = string | number | null;

export interface ColumnaInforme {
  titulo: string;
  formato?: FormatoColumna;
}

export interface TablaInforme {
  titulo: string;
  columnas: ColumnaInforme[];
  filas: Celda[][];
  /** Fila final opcional (por ejemplo "TOTAL"). Debe tener tantas celdas como columnas. */
  totales?: Celda[];
}

export interface GraficaInforme {
  titulo: string;
  tipo: "barras" | "horizontal" | "dona" | "linea";
  etiquetas: string[];
  valores: number[];
  formato?: "moneda" | "numero";
}

export interface IndicadorInforme {
  etiqueta: string;
  valor: string;
}

export interface InformeDatos {
  titulo: string;
  subtitulo?: string;
  modulo: string;
  /** Filtros que se aplicaron, en pares [nombre, valor], para dejar constancia en el archivo. */
  filtros: [string, string][];
  indicadores: IndicadorInforme[];
  graficas: GraficaInforme[];
  tablas: TablaInforme[];
}

export interface OpcionFiltro {
  valor: string;
  texto: string;
}

export type CampoFiltro =
  | { tipo: "fecha"; clave: string; etiqueta: string }
  | {
      tipo: "select";
      clave: string;
      etiqueta: string;
      opciones: OpcionFiltro[];
      /** Valor inicial. Si no se indica, queda "" (que significa "Todos"). */
      porDefecto?: string;
      textoTodos?: string;
      /** Si es true, el select no ofrece la opción "Todos" (por ejemplo "Agrupar por"). */
      sinTodos?: boolean;
    };

export interface DefinicionInforme {
  titulo: string;
  modulo: string;
  /** Nombre base del archivo, sin extensión ni fecha. */
  archivo: string;
  descripcion: string;
  campos: CampoFiltro[];
  generar: (valores: Record<string, string>) => Promise<InformeDatos>;
}

/* =========================================================
   FORMATOS Y UTILIDADES
========================================================= */

const PALETA = ["#2563eb", "#06b6d4", "#7c3aed", "#059669", "#d97706", "#dc2626", "#0ea5e9", "#db2777", "#65a30d", "#475569"];

const AZUL = "#2563eb";
const NOCHE = "#0a1020";

const compacto = new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 });

/** Quita espacios especiales que las fuentes básicas del PDF no dibujan bien. */
export function limpiarTexto(texto: string): string {
  return texto.replace(/[\u00a0\u202f]/g, " ");
}

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [anio, mes, dia] = iso.slice(0, 10).split("-");
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : iso;
}

export function fechaHoraCorta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;

  const dos = (n: number) => String(n).padStart(2, "0");
  return `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
}

function textoCelda(valor: Celda, formato: FormatoColumna = "texto"): string {
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number") {
    if (formato === "moneda") return limpiarTexto(formatoMoneda(valor));
    if (formato === "numero") return formatoNumero(valor);
  }
  return String(valor);
}

function formatoValorGrafica(valor: number, formato?: "moneda" | "numero"): string {
  return limpiarTexto(formato === "moneda" ? formatoMoneda(valor) : formatoNumero(valor));
}

function etiquetaEje(valor: number, formato?: "moneda" | "numero"): string {
  const texto = compacto.format(valor);
  return formato === "moneda" ? `$${texto}` : texto;
}

function recortar(texto: string, maximo: number): string {
  return texto.length > maximo ? `${texto.slice(0, maximo - 1)}…` : texto;
}

function hexARgb(hex: string): [number, number, number] {
  const limpio = hex.replace("#", "");
  return [parseInt(limpio.slice(0, 2), 16), parseInt(limpio.slice(2, 4), 16), parseInt(limpio.slice(4, 6), 16)];
}

export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* =========================================================
   GRÁFICAS (canvas → imagen PNG)
========================================================= */

const ANCHO_GRAFICA = 760;
const ALTO_GRAFICA = 380;
const FUENTE = "'Segoe UI', Roboto, Arial, sans-serif";

export function dibujarGrafica(grafica: GraficaInforme): string {
  const escala = 2;
  const ancho = ANCHO_GRAFICA;
  const alto = ALTO_GRAFICA;

  const lienzo = document.createElement("canvas");
  lienzo.width = ancho * escala;
  lienzo.height = alto * escala;

  const c = lienzo.getContext("2d");
  if (!c) return "";

  c.scale(escala, escala);
  c.fillStyle = "#ffffff";
  c.fillRect(0, 0, ancho, alto);

  const hayDatos = grafica.valores.length > 0 && grafica.valores.some((v) => v > 0);

  if (!hayDatos) {
    c.fillStyle = "#94a3b8";
    c.font = `500 16px ${FUENTE}`;
    c.textAlign = "center";
    c.fillText("Sin datos para graficar", ancho / 2, alto / 2);
    return lienzo.toDataURL("image/png");
  }

  switch (grafica.tipo) {
    case "horizontal":
      dibujarHorizontal(c, grafica, ancho, alto);
      break;
    case "dona":
      dibujarDona(c, grafica, ancho, alto);
      break;
    case "linea":
      dibujarVertical(c, grafica, ancho, alto, true);
      break;
    default:
      dibujarVertical(c, grafica, ancho, alto, false);
  }

  return lienzo.toDataURL("image/png");
}

function dibujarVertical(c: CanvasRenderingContext2D, g: GraficaInforme, ancho: number, alto: number, linea: boolean) {
  const izquierda = 72;
  const derecha = 20;
  const arriba = 20;
  const abajo = g.etiquetas.length > 8 ? 78 : 52;
  const areaAncho = ancho - izquierda - derecha;
  const areaAlto = alto - arriba - abajo;

  const maximo = Math.max(...g.valores, 1);

  c.font = `400 12px ${FUENTE}`;
  c.textAlign = "right";
  c.fillStyle = "#64748b";
  c.strokeStyle = "#e2e8f2";
  c.lineWidth = 1;

  for (let i = 0; i <= 4; i++) {
    const y = arriba + areaAlto - (i / 4) * areaAlto;
    c.beginPath();
    c.moveTo(izquierda, y);
    c.lineTo(ancho - derecha, y);
    c.stroke();
    c.fillText(etiquetaEje((maximo * i) / 4, g.formato), izquierda - 10, y + 4);
  }

  const paso = areaAncho / g.valores.length;
  const anchoBarra = Math.min(48, paso * 0.62);
  const cadaCuanto = Math.ceil(g.valores.length / 14);
  const puntos: [number, number][] = [];

  g.valores.forEach((valor, i) => {
    const altura = (valor / maximo) * areaAlto;
    const x = izquierda + i * paso + (paso - anchoBarra) / 2;
    const y = arriba + areaAlto - altura;

    if (linea) {
      puntos.push([izquierda + i * paso + paso / 2, y]);
    } else {
      const degradado = c.createLinearGradient(0, y, 0, y + altura);
      degradado.addColorStop(0, "#06b6d4");
      degradado.addColorStop(1, AZUL);
      c.fillStyle = degradado;
      c.beginPath();
      c.roundRect(x, y, anchoBarra, Math.max(altura, 1), [5, 5, 0, 0]);
      c.fill();
    }

    if (i % cadaCuanto === 0) {
      c.save();
      c.fillStyle = "#475569";
      c.font = `400 11px ${FUENTE}`;
      const etiqueta = recortar(g.etiquetas[i] ?? "", g.etiquetas.length > 8 ? 14 : 12);
      const centro = izquierda + i * paso + paso / 2;

      if (g.etiquetas.length > 8) {
        c.translate(centro, arriba + areaAlto + 12);
        c.rotate(-Math.PI / 4);
        c.textAlign = "right";
        c.fillText(etiqueta, 0, 0);
      } else {
        c.textAlign = "center";
        c.fillText(etiqueta, centro, arriba + areaAlto + 20);
      }
      c.restore();
    }
  });

  if (linea && puntos.length > 0) {
    const base = arriba + areaAlto;

    c.beginPath();
    c.moveTo(puntos[0][0], base);
    puntos.forEach(([x, y]) => c.lineTo(x, y));
    c.lineTo(puntos[puntos.length - 1][0], base);
    c.closePath();
    const relleno = c.createLinearGradient(0, arriba, 0, base);
    relleno.addColorStop(0, "rgba(37, 99, 235, 0.28)");
    relleno.addColorStop(1, "rgba(37, 99, 235, 0.02)");
    c.fillStyle = relleno;
    c.fill();

    c.beginPath();
    puntos.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
    c.strokeStyle = AZUL;
    c.lineWidth = 2.5;
    c.stroke();

    puntos.forEach(([x, y]) => {
      c.beginPath();
      c.arc(x, y, 3.5, 0, Math.PI * 2);
      c.fillStyle = "#ffffff";
      c.fill();
      c.strokeStyle = AZUL;
      c.lineWidth = 2;
      c.stroke();
    });
  }
}

function dibujarHorizontal(c: CanvasRenderingContext2D, g: GraficaInforme, ancho: number, alto: number) {
  const izquierda = 190;
  const derecha = 110;
  const arriba = 12;
  const abajo = 12;
  const cantidad = g.valores.length;
  const areaAlto = alto - arriba - abajo;
  const paso = areaAlto / cantidad;
  const grosor = Math.min(26, paso * 0.58);
  const maximo = Math.max(...g.valores, 1);
  const areaAncho = ancho - izquierda - derecha;

  g.valores.forEach((valor, i) => {
    const y = arriba + i * paso + (paso - grosor) / 2;
    const largo = Math.max((valor / maximo) * areaAncho, 2);

    c.fillStyle = "#e9eef6";
    c.beginPath();
    c.roundRect(izquierda, y, areaAncho, grosor, 6);
    c.fill();

    const degradado = c.createLinearGradient(izquierda, 0, izquierda + largo, 0);
    degradado.addColorStop(0, AZUL);
    degradado.addColorStop(1, "#06b6d4");
    c.fillStyle = degradado;
    c.beginPath();
    c.roundRect(izquierda, y, largo, grosor, 6);
    c.fill();

    c.textAlign = "right";
    c.fillStyle = "#334155";
    c.font = `500 12.5px ${FUENTE}`;
    c.fillText(recortar(g.etiquetas[i] ?? "", 28), izquierda - 10, y + grosor / 2 + 4.5);

    c.textAlign = "left";
    c.fillStyle = "#0b1220";
    c.font = `600 12px ${FUENTE}`;
    c.fillText(formatoValorGrafica(valor, g.formato), izquierda + areaAncho + 10, y + grosor / 2 + 4.5);
  });
}

function dibujarDona(c: CanvasRenderingContext2D, g: GraficaInforme, ancho: number, alto: number) {
  const total = g.valores.reduce((suma, v) => suma + v, 0) || 1;
  const centroX = 190;
  const centroY = alto / 2;
  const radio = 140;
  const interior = 82;

  let angulo = -Math.PI / 2;

  g.valores.forEach((valor, i) => {
    const barrido = (valor / total) * Math.PI * 2;
    c.beginPath();
    c.arc(centroX, centroY, radio, angulo, angulo + barrido);
    c.arc(centroX, centroY, interior, angulo + barrido, angulo, true);
    c.closePath();
    c.fillStyle = PALETA[i % PALETA.length];
    c.fill();
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2;
    c.stroke();
    angulo += barrido;
  });

  c.textAlign = "center";
  c.fillStyle = "#0b1220";
  c.font = `700 22px ${FUENTE}`;
  c.fillText(g.formato === "moneda" ? etiquetaEje(total, "moneda") : formatoNumero(total), centroX, centroY + 4);
  c.fillStyle = "#64748b";
  c.font = `400 12px ${FUENTE}`;
  c.fillText("total", centroX, centroY + 24);

  const maxLeyenda = 9;
  const paso = Math.min(34, (alto - 40) / Math.min(g.valores.length, maxLeyenda));
  const inicioY = alto / 2 - (Math.min(g.valores.length, maxLeyenda) * paso) / 2;

  g.valores.slice(0, maxLeyenda).forEach((valor, i) => {
    const y = inicioY + i * paso + paso / 2;
    c.fillStyle = PALETA[i % PALETA.length];
    c.beginPath();
    c.roundRect(370, y - 7, 14, 14, 4);
    c.fill();

    c.textAlign = "left";
    c.fillStyle = "#334155";
    c.font = `500 13px ${FUENTE}`;
    c.fillText(recortar(g.etiquetas[i] ?? "", 24), 394, y + 4.5);

    c.textAlign = "right";
    c.fillStyle = "#0b1220";
    c.font = `600 13px ${FUENTE}`;
    c.fillText(`${Math.round((valor / total) * 100)} %`, ancho - 24, y + 4.5);
  });
}

/* =========================================================
   PDF
========================================================= */

export async function generarPDF(datos: InformeDatos): Promise<Blob> {
  const [{ jsPDF }, autoTabla] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTabla.default;

  const maxColumnas = Math.max(0, ...datos.tablas.map((t) => t.columnas.length));
  const horizontal = maxColumnas > 7;

  const doc = new jsPDF({ orientation: horizontal ? "landscape" : "portrait", unit: "mm", format: "a4" });
  const anchoPagina = doc.internal.pageSize.getWidth();
  const altoPagina = doc.internal.pageSize.getHeight();
  const margen = 14;
  const util = anchoPagina - margen * 2;
  const limiteInferior = altoPagina - 18;

  const [nr, ng, nb] = hexARgb(NOCHE);
  const [ar, ag, ab] = hexARgb(AZUL);

  /* ---- Encabezado ---- */
  doc.setFillColor(nr, ng, nb);
  doc.rect(0, 0, anchoPagina, 32, "F");
  doc.setFillColor(6, 182, 212);
  doc.rect(0, 32, anchoPagina, 1.4, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("TechStore", margen, 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(103, 232, 249);
  doc.text(`Reporte de ${datos.modulo}`, margen, 22);

  doc.setTextColor(180, 194, 220);
  doc.text(`Generado: ${fechaHoraCorta(new Date().toISOString())}`, anchoPagina - margen, 15, { align: "right" });

  let y = 44;

  doc.setTextColor(11, 18, 32);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  doc.text(limpiarTexto(datos.titulo), margen, y);
  y += 6.5;

  if (datos.subtitulo) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(limpiarTexto(datos.subtitulo), margen, y);
    y += 6;
  }
  y += 2;

  const asegurar = (altura: number) => {
    if (y + altura > limiteInferior) {
      doc.addPage();
      y = 18;
    }
  };

  /* ---- Filtros aplicados ---- */
  if (datos.filtros.length > 0) {
    const columnas = 2;
    const filas = Math.ceil(datos.filtros.length / columnas);
    const altoCaja = 10 + filas * 5.4;

    asegurar(altoCaja + 4);
    doc.setFillColor(243, 246, 252);
    doc.setDrawColor(226, 232, 242);
    doc.roundedRect(margen, y, util, altoCaja, 2.5, 2.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(ar, ag, ab);
    doc.text("FILTROS APLICADOS", margen + 4, y + 5.5);

    datos.filtros.forEach(([nombre, valor], i) => {
      const columna = i % columnas;
      const fila = Math.floor(i / columnas);
      const x = margen + 4 + columna * (util / columnas);
      const yy = y + 11 + fila * 5.4;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`${limpiarTexto(nombre)}:`, x, yy);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(11, 18, 32);
      const desplazamiento = doc.getTextWidth(`${limpiarTexto(nombre)}: `) + 0.5;
      doc.text(recortar(limpiarTexto(valor), 46), x + desplazamiento, yy);
    });

    y += altoCaja + 7;
  }

  /* ---- Indicadores ---- */
  if (datos.indicadores.length > 0) {
    const porFila = horizontal ? 5 : 4;
    const hueco = 3.5;
    const anchoTarjeta = (util - hueco * (porFila - 1)) / porFila;
    const altoTarjeta = 19;

    datos.indicadores.forEach((indicador, i) => {
      const columna = i % porFila;
      if (columna === 0) asegurar(altoTarjeta + hueco);

      const x = margen + columna * (anchoTarjeta + hueco);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(213, 222, 238);
      doc.roundedRect(x, y, anchoTarjeta, altoTarjeta, 2.5, 2.5, "FD");
      doc.setFillColor(ar, ag, ab);
      doc.roundedRect(x, y, 1.6, altoTarjeta, 0.8, 0.8, "F");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(recortar(limpiarTexto(indicador.etiqueta), 28), x + 4.5, y + 6);

      const valor = limpiarTexto(indicador.valor);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(valor.length > 16 ? 9.5 : valor.length > 12 ? 11 : 13);
      doc.setTextColor(11, 18, 32);
      doc.text(valor, x + 4.5, y + 14.5);

      if (columna === porFila - 1 || i === datos.indicadores.length - 1) y += altoTarjeta + hueco;
    });

    y += 4;
  }

  /* ---- Gráficas ---- */
  if (datos.graficas.length > 0) {
    const porFila = horizontal ? 3 : 2;
    const hueco = 5;
    const anchoGrafica = (util - hueco * (porFila - 1)) / porFila;
    const altoGrafica = (anchoGrafica * ALTO_GRAFICA) / ANCHO_GRAFICA;
    const altoBloque = altoGrafica + 14;

    datos.graficas.forEach((grafica, i) => {
      const columna = i % porFila;
      if (columna === 0) asegurar(altoBloque);

      const x = margen + columna * (anchoGrafica + hueco);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(11, 18, 32);
      doc.text(recortar(limpiarTexto(grafica.titulo), 52), x, y + 3);

      doc.setDrawColor(226, 232, 242);
      doc.roundedRect(x, y + 5, anchoGrafica, altoGrafica, 2, 2, "S");
      doc.addImage(dibujarGrafica(grafica), "PNG", x + 0.5, y + 5.5, anchoGrafica - 1, altoGrafica - 1);

      if (columna === porFila - 1 || i === datos.graficas.length - 1) y += altoBloque;
    });

    y += 2;
  }

  /* ---- Tablas ---- */
  datos.tablas.forEach((tabla) => {
    asegurar(34);

    doc.setFillColor(ar, ag, ab);
    doc.roundedRect(margen, y - 4, 1.8, 6, 0.8, 0.8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(11, 18, 32);
    doc.text(limpiarTexto(tabla.titulo), margen + 4.5, y);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${formatoNumero(tabla.filas.length)} registros`, anchoPagina - margen, y, { align: "right" });

    const alineacion = (col: ColumnaInforme) => (col.formato === "moneda" || col.formato === "numero" ? "right" : "left");

    const estilosColumnas: Record<string, { halign: "left" | "right" }> = {};
    tabla.columnas.forEach((col, i) => {
      estilosColumnas[String(i)] = { halign: alineacion(col) };
    });

    autoTable(doc, {
      startY: y + 3.5,
      head: [tabla.columnas.map((col) => limpiarTexto(col.titulo))],
      body:
        tabla.filas.length > 0
          ? tabla.filas.map((fila) => fila.map((valor, i) => limpiarTexto(textoCelda(valor, tabla.columnas[i]?.formato))))
          : [[{ content: "Sin registros para los filtros seleccionados", colSpan: tabla.columnas.length, styles: { halign: "center", textColor: [100, 116, 139] } }]],
      foot: tabla.totales
        ? [tabla.totales.map((valor, i) => limpiarTexto(textoCelda(valor, tabla.columnas[i]?.formato)))]
        : undefined,
      showFoot: "lastPage",
      theme: "striped",
      margin: { left: margen, right: margen, bottom: 20 },
      styles: { font: "helvetica", fontSize: 8, cellPadding: 2.2, textColor: [51, 65, 85], lineColor: [226, 232, 242] },
      headStyles: { fillColor: [ar, ag, ab], textColor: [255, 255, 255], fontStyle: "bold", fontSize: 8 },
      footStyles: { fillColor: [10, 16, 32], textColor: [255, 255, 255], fontStyle: "bold" },
      alternateRowStyles: { fillColor: [243, 246, 252] },
      columnStyles: estilosColumnas,
    });

    const ultimo = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    y = (ultimo?.finalY ?? y + 10) + 10;
  });

  /* ---- Pie de página en todas las hojas ---- */
  const total = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= total; pagina++) {
    doc.setPage(pagina);
    doc.setDrawColor(226, 232, 242);
    doc.line(margen, altoPagina - 12, anchoPagina - margen, altoPagina - 12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`TechStore · ${limpiarTexto(datos.modulo)}`, margen, altoPagina - 7);
    doc.text(`Página ${pagina} de ${total}`, anchoPagina - margen, altoPagina - 7, { align: "right" });
  }

  return doc.output("blob");
}

/* =========================================================
   EXCEL
========================================================= */

const FORMATO_MONEDA = '"$"#,##0';
const FORMATO_NUMERO = "#,##0";

function nombreHoja(texto: string, usados: Set<string>): string {
  const base = texto.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 28) || "Hoja";
  let nombre = base;
  let contador = 2;

  while (usados.has(nombre.toLowerCase())) {
    nombre = `${base.slice(0, 25)} ${contador++}`;
  }
  usados.add(nombre.toLowerCase());
  return nombre;
}

export async function generarExcel(datos: InformeDatos): Promise<Blob> {
  const ExcelJS = (await import("exceljs")).default;

  const libro = new ExcelJS.Workbook();
  libro.creator = "TechStore";
  libro.created = new Date();

  const usados = new Set<string>();
  const borde = { style: "thin" as const, color: { argb: "FFE2E8F2" } };

  /* ---------- Hoja de resumen ---------- */
  const resumen = libro.addWorksheet(nombreHoja("Resumen", usados), { views: [{ showGridLines: false }] });
  const COLUMNAS = 12;
  for (let i = 1; i <= COLUMNAS; i++) resumen.getColumn(i).width = 15;

  const banda = (hoja: typeof resumen, fila: number, texto: string, columnas: number) => {
    hoja.mergeCells(fila, 1, fila, columnas);
    const celda = hoja.getCell(fila, 1);
    celda.value = texto;
    celda.font = { name: "Calibri", size: 20, bold: true, color: { argb: "FFFFFFFF" } };
    celda.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A1020" } };
    hoja.getRow(fila).height = 38;
  };

  banda(resumen, 1, "TechStore", COLUMNAS);

  resumen.mergeCells(2, 1, 2, COLUMNAS);
  const lineaCian = resumen.getCell(2, 1);
  lineaCian.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF06B6D4" } };
  resumen.getRow(2).height = 4;

  resumen.mergeCells(3, 1, 3, COLUMNAS);
  const titulo = resumen.getCell(3, 1);
  titulo.value = datos.titulo;
  titulo.font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF0B1220" } };
  titulo.alignment = { vertical: "middle", indent: 1 };
  resumen.getRow(3).height = 30;

  resumen.mergeCells(4, 1, 4, COLUMNAS);
  const subtitulo = resumen.getCell(4, 1);
  subtitulo.value = `${datos.subtitulo ? `${datos.subtitulo}  ·  ` : ""}Generado el ${fechaHoraCorta(new Date().toISOString())}`;
  subtitulo.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
  subtitulo.alignment = { indent: 1 };

  let fila = 6;

  /* Filtros */
  if (datos.filtros.length > 0) {
    resumen.mergeCells(fila, 1, fila, COLUMNAS);
    const cabeza = resumen.getCell(fila, 1);
    cabeza.value = "FILTROS APLICADOS";
    cabeza.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF2563EB" } };
    cabeza.alignment = { indent: 1 };
    fila++;

    datos.filtros.forEach(([nombre, valor]) => {
      resumen.mergeCells(fila, 1, fila, 3);
      resumen.mergeCells(fila, 4, fila, COLUMNAS);

      const etiqueta = resumen.getCell(fila, 1);
      etiqueta.value = nombre;
      etiqueta.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF475569" } };
      etiqueta.alignment = { indent: 1 };
      etiqueta.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F6FC" } };

      const contenido = resumen.getCell(fila, 4);
      contenido.value = valor;
      contenido.font = { name: "Calibri", size: 10, color: { argb: "FF0B1220" } };
      contenido.alignment = { indent: 1 };
      contenido.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F6FC" } };
      fila++;
    });
    fila += 1;
  }

  /* Indicadores: bloques de 3 columnas, 4 por fila */
  if (datos.indicadores.length > 0) {
    datos.indicadores.forEach((indicador, i) => {
      const posicion = i % 4;
      if (posicion === 0 && i > 0) fila += 3;

      const col = 1 + posicion * 3;

      resumen.mergeCells(fila, col, fila, col + 2);
      resumen.mergeCells(fila + 1, col, fila + 1, col + 2);

      const etiqueta = resumen.getCell(fila, col);
      etiqueta.value = indicador.etiqueta;
      etiqueta.font = { name: "Calibri", size: 9, color: { argb: "FF64748B" } };
      etiqueta.alignment = { vertical: "middle", indent: 1 };
      etiqueta.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF1FF" } };

      const valor = resumen.getCell(fila + 1, col);
      valor.value = indicador.valor;
      valor.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FF1D4ED8" } };
      valor.alignment = { vertical: "middle", indent: 1 };
      valor.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF1FF" } };

      resumen.getRow(fila).height = 18;
      resumen.getRow(fila + 1).height = 28;
    });
    fila += 4;
  }

  /* Gráficas: dos por fila, como imagen */
  if (datos.graficas.length > 0) {
    const anchoImg = 470;
    const altoImg = Math.round((anchoImg * ALTO_GRAFICA) / ANCHO_GRAFICA);
    const filasImg = Math.ceil(altoImg / 20) + 1;

    for (let i = 0; i < datos.graficas.length; i++) {
      const grafica = datos.graficas[i];
      const columna = i % 2;
      if (columna === 0 && i > 0) fila += filasImg + 2;

      const colInicio = columna === 0 ? 0 : 6;

      const celdaTitulo = resumen.getCell(fila, colInicio + 1);
      celdaTitulo.value = grafica.titulo;
      celdaTitulo.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF0B1220" } };

      const idImagen = libro.addImage({ base64: dibujarGrafica(grafica), extension: "png" });
      resumen.addImage(idImagen, {
        tl: { col: colInicio + 0.05, row: fila },
        ext: { width: anchoImg, height: altoImg },
      });
    }
    fila += filasImg + 2;
  }

  /* ---------- Una hoja por tabla ---------- */
  datos.tablas.forEach((tabla) => {
    const hoja = libro.addWorksheet(nombreHoja(tabla.titulo, usados), {
      views: [{ state: "frozen", ySplit: 4, showGridLines: false }],
    });

    const totalColumnas = Math.max(tabla.columnas.length, 4);

    hoja.mergeCells(1, 1, 1, totalColumnas);
    const cabecera = hoja.getCell(1, 1);
    cabecera.value = `TechStore  ·  ${tabla.titulo}`;
    cabecera.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
    cabecera.alignment = { vertical: "middle", indent: 1 };
    cabecera.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A1020" } };
    hoja.getRow(1).height = 32;

    hoja.mergeCells(2, 1, 2, totalColumnas);
    const detalle = hoja.getCell(2, 1);
    detalle.value = `${datos.titulo}  ·  ${formatoNumero(tabla.filas.length)} registros`;
    detalle.font = { name: "Calibri", size: 10, color: { argb: "FF64748B" } };
    detalle.alignment = { indent: 1 };

    const filaEncabezado = 4;
    tabla.columnas.forEach((col, i) => {
      const celda = hoja.getCell(filaEncabezado, i + 1);
      celda.value = col.titulo;
      celda.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
      celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } };
      celda.alignment = {
        vertical: "middle",
        horizontal: col.formato === "moneda" || col.formato === "numero" ? "right" : "left",
        wrapText: true,
      };
      celda.border = { top: borde, bottom: borde, left: borde, right: borde };
    });
    hoja.getRow(filaEncabezado).height = 24;

    const anchos = tabla.columnas.map((col) => col.titulo.length + 4);

    tabla.filas.forEach((datosFila, indice) => {
      const numeroFila = filaEncabezado + 1 + indice;

      datosFila.forEach((valor, i) => {
        const col = tabla.columnas[i];
        const celda = hoja.getCell(numeroFila, i + 1);
        celda.value = valor === null ? "" : valor;
        celda.font = { name: "Calibri", size: 10, color: { argb: "FF334155" } };
        celda.border = { top: borde, bottom: borde, left: borde, right: borde };

        if (indice % 2 === 1) {
          celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F6FC" } };
        }

        if (typeof valor === "number") {
          celda.alignment = { horizontal: "right" };
          if (col?.formato === "moneda") celda.numFmt = FORMATO_MONEDA;
          else celda.numFmt = FORMATO_NUMERO;
        }

        const largo = String(textoCelda(valor, col?.formato)).length + 3;
        if (largo > anchos[i]) anchos[i] = largo;
      });
    });

    if (tabla.totales) {
      const numeroFila = filaEncabezado + 1 + tabla.filas.length;
      tabla.totales.forEach((valor, i) => {
        const col = tabla.columnas[i];
        const celda = hoja.getCell(numeroFila, i + 1);
        celda.value = valor === null ? "" : valor;
        celda.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
        celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A1020" } };
        celda.border = { top: borde, bottom: borde, left: borde, right: borde };

        if (typeof valor === "number") {
          celda.alignment = { horizontal: "right" };
          celda.numFmt = col?.formato === "moneda" ? FORMATO_MONEDA : FORMATO_NUMERO;
        }
      });
    }

    tabla.columnas.forEach((_, i) => {
      hoja.getColumn(i + 1).width = Math.min(Math.max(anchos[i], 11), 46);
    });

    if (tabla.filas.length > 0) {
      hoja.autoFilter = {
        from: { row: filaEncabezado, column: 1 },
        to: { row: filaEncabezado + tabla.filas.length, column: tabla.columnas.length },
      };
    }
  });

  const buffer = await libro.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}