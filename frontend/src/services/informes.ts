/**
 * Definición de los reportes de cada módulo.
 *
 * Cada función devuelve un DefinicionInforme: los campos de filtro que verá el usuario y la
 * función `generar`, que consulta el backend, aplica los filtros combinados y arma los
 * indicadores, gráficas y tablas. El motor (exportar.ts) los convierte en PDF o Excel.
 */
import api from "./api";
import type { Categoria, Cliente, Compra, Movimiento, Producto, Proveedor, StockBajo, Venta } from "./tipos";
import {
  fechaCorta,
  fechaHoraCorta,
  limpiarTexto,
  type DefinicionInforme,
  type GraficaInforme,
  type InformeDatos,
  type OpcionFiltro,
  type TablaInforme,
} from "./exportar";
import { aNumero, formatoMoneda, formatoNumero } from "./utilidades";

type Valores = Record<string, string>;

/* =========================================================
   AUXILIARES
========================================================= */

const dinero = (valor: number) => limpiarTexto(formatoMoneda(valor));
const numero = (valor: number) => formatoNumero(valor);
const porcentaje = (parte: number, total: number) => (total > 0 ? `${((parte / total) * 100).toFixed(1).replace(".", ",")} %` : "0 %");
const suma = (valores: number[]) => valores.reduce((acumulado, v) => acumulado + v, 0);

interface Grupo {
  etiqueta: string;
  cantidad: number;
  total: number;
}

function agrupar<T>(items: T[], clave: (item: T) => string, valor: (item: T) => number): Grupo[] {
  const mapa = new Map<string, Grupo>();
  items.forEach((item) => {
    const k = clave(item);
    const grupo = mapa.get(k) ?? { etiqueta: k, cantidad: 0, total: 0 };
    grupo.cantidad += 1;
    grupo.total += valor(item);
    mapa.set(k, grupo);
  });
  return [...mapa.values()];
}

const masGrandesPrimero = (a: Grupo, b: Grupo) => b.total - a.total;

/** Deja los `n` primeros y junta el resto en "Otros" (para gráficas de dona). */
function conOtros(grupos: Grupo[], n: number): Grupo[] {
  if (grupos.length <= n) return grupos;
  const resto = grupos.slice(n);
  return [...grupos.slice(0, n), { etiqueta: "Otros", cantidad: suma(resto.map((g) => g.cantidad)), total: suma(resto.map((g) => g.total)) }];
}

function periodo(desde: string, hasta: string): string {
  if (!desde && !hasta) return "Todo el historial";
  return `${desde ? fechaCorta(desde) : "el inicio"} al ${hasta ? fechaCorta(hasta) : "hoy"}`;
}

function textoOpcion(opciones: OpcionFiltro[], valor: string, vacio = "Todos"): string {
  if (!valor) return vacio;
  return opciones.find((o) => o.valor === valor)?.texto ?? valor;
}

function enRango(fechaIso: string, desde: string, hasta: string): boolean {
  const dia = fechaIso.slice(0, 10);
  return (!desde || dia >= desde) && (!hasta || dia <= hasta);
}

const ESTADOS_DOCUMENTO: OpcionFiltro[] = [
  { valor: "REGISTRADA", texto: "Registradas" },
  { valor: "ANULADA", texto: "Anuladas" },
];

const textoEstadoDocumento = (estado: string) => (estado === "REGISTRADA" ? "Registrada" : "Anulada");

function tablaResumen(titulo: string, primera: string, grupos: Grupo[], etiquetaCantidad: string, etiquetaTotal: string): TablaInforme {
  const total = suma(grupos.map((g) => g.total));
  return {
    titulo,
    columnas: [
      { titulo: primera },
      { titulo: etiquetaCantidad, formato: "numero" },
      { titulo: etiquetaTotal, formato: "moneda" },
      { titulo: "Participación" },
    ],
    filas: grupos.map((g) => [g.etiqueta, g.cantidad, g.total, porcentaje(g.total, total)]),
    totales: ["TOTAL", suma(grupos.map((g) => g.cantidad)), total, "100 %"],
  };
}

function graficaGrupos(titulo: string, grupos: Grupo[], tipo: GraficaInforme["tipo"], formato: "moneda" | "numero" = "moneda"): GraficaInforme {
  return { titulo, tipo, etiquetas: grupos.map((g) => g.etiqueta), valores: grupos.map((g) => g.total), formato };
}

/* =========================================================
   VENTAS
========================================================= */

interface ContextoVentas {
  clientes: Cliente[];
  productos: Producto[];
  vendedores: { id: number; nombre: string }[];
  nombreVendedor: (idUsuario: number) => string;
}

export function informeVentas(ctx: ContextoVentas): DefinicionInforme {
  const opcClientes: OpcionFiltro[] = ctx.clientes.map((c) => ({ valor: String(c.id_cliente), texto: `${c.nombre} · ${c.documento}` }));
  const opcProductos: OpcionFiltro[] = ctx.productos.map((p) => ({ valor: String(p.id_producto), texto: `${p.codigo} · ${p.nombre}` }));
  const opcVendedores: OpcionFiltro[] = ctx.vendedores.map((v) => ({ valor: String(v.id), texto: v.nombre }));

  const opcAgrupar: OpcionFiltro[] = [
    { valor: "dia", texto: "Por día" },
    { valor: "cliente", texto: "Por cliente" },
    ...(opcVendedores.length > 0 ? [{ valor: "vendedor", texto: "Por vendedor" }] : []),
    { valor: "producto", texto: "Por producto" },
  ];

  const nombreCliente = (id: number) => ctx.clientes.find((c) => c.id_cliente === id)?.nombre ?? `Cliente #${id}`;
  const productoPorId = new Map(ctx.productos.map((p) => [p.id_producto, p]));
  const nombreProducto = (id: number) => productoPorId.get(id)?.nombre ?? `Producto #${id}`;

  return {
    titulo: "Reporte de ventas",
    modulo: "Ventas",
    archivo: "reporte_ventas",
    descripcion: "Combina fechas, estado, cliente, vendedor y producto, y elige cómo agrupar los resultados.",
    campos: [
      { tipo: "fecha", clave: "desde", etiqueta: "Desde" },
      { tipo: "fecha", clave: "hasta", etiqueta: "Hasta" },
      { tipo: "select", clave: "estado", etiqueta: "Estado de la venta", opciones: ESTADOS_DOCUMENTO, porDefecto: "REGISTRADA", textoTodos: "Todos los estados" },
      { tipo: "select", clave: "cliente", etiqueta: "Cliente", opciones: opcClientes, textoTodos: "Todos los clientes" },
      ...(opcVendedores.length > 0
        ? [{ tipo: "select" as const, clave: "vendedor", etiqueta: "Vendedor", opciones: opcVendedores, textoTodos: "Todos los vendedores" }]
        : []),
      { tipo: "select", clave: "producto", etiqueta: "Producto (ventas que lo incluyen)", opciones: opcProductos, textoTodos: "Todos los productos" },
      { tipo: "select", clave: "agrupar", etiqueta: "Agrupar resultados", opciones: opcAgrupar, porDefecto: "dia", sinTodos: true },
    ],

    async generar(v: Valores): Promise<InformeDatos> {
      const { data } = await api.get<Venta[]>("/ventas/", {
        params: { estado: v.estado || undefined, desde: v.desde || undefined, hasta: v.hasta || undefined },
      });

      const idProducto = v.producto ? Number(v.producto) : 0;
      const ventas = data.filter(
        (venta) =>
          (!v.cliente || venta.id_cliente === Number(v.cliente)) &&
          (!v.vendedor || venta.id_usuario === Number(v.vendedor)) &&
          (!idProducto || venta.detalles.some((d) => d.id_producto === idProducto))
      );

      const registradas = ventas.filter((venta) => venta.estado === "REGISTRADA");
      const totalVentas = suma(ventas.map((venta) => aNumero(venta.total)));
      const unidades = suma(ventas.flatMap((venta) => venta.detalles.map((d) => d.cantidad)));

      const detalles = ventas.flatMap((venta) => venta.detalles.filter((d) => !idProducto || d.id_producto === idProducto));
      const productosVendidos = [
        ...agrupar(detalles, (d) => nombreProducto(d.id_producto), (d) => aNumero(d.subtotal)).map((g) => ({
          ...g,
          unidades: suma(detalles.filter((d) => nombreProducto(d.id_producto) === g.etiqueta).map((d) => d.cantidad)),
        })),
      ].sort(masGrandesPrimero);

      /* ---- Agrupación elegida ---- */
      const modo = v.agrupar || "dia";
      let grupos: Grupo[];
      let etiquetaGrupo: string;
      let tablaGrupo: TablaInforme;

      if (modo === "producto") {
        etiquetaGrupo = "producto";
        grupos = productosVendidos.map(({ etiqueta, cantidad, total }) => ({ etiqueta, cantidad, total }));
        tablaGrupo = {
          titulo: "Resumen por producto",
          columnas: [{ titulo: "Producto" }, { titulo: "Unidades", formato: "numero" }, { titulo: "Ingresos (sin IVA)", formato: "moneda" }, { titulo: "Participación" }],
          filas: productosVendidos.map((p) => [p.etiqueta, p.unidades, p.total, porcentaje(p.total, suma(productosVendidos.map((x) => x.total)))]),
          totales: ["TOTAL", suma(productosVendidos.map((p) => p.unidades)), suma(productosVendidos.map((p) => p.total)), "100 %"],
        };
      } else {
        const claves = {
          dia: (venta: Venta) => venta.fecha.slice(0, 10),
          cliente: (venta: Venta) => nombreCliente(venta.id_cliente),
          vendedor: (venta: Venta) => ctx.nombreVendedor(venta.id_usuario),
        } as const;
        const clave = claves[modo as keyof typeof claves] ?? claves.dia;

        grupos = agrupar(ventas, clave, (venta) => aNumero(venta.total));
        etiquetaGrupo = modo === "cliente" ? "cliente" : modo === "vendedor" ? "vendedor" : "día";

        if (modo === "dia" || !(modo in claves)) {
          grupos.sort((a, b) => a.etiqueta.localeCompare(b.etiqueta));
          grupos = grupos.map((g) => ({ ...g, etiqueta: fechaCorta(g.etiqueta) }));
        } else {
          grupos.sort(masGrandesPrimero);
        }

        tablaGrupo = tablaResumen(`Resumen por ${etiquetaGrupo}`, etiquetaGrupo.charAt(0).toUpperCase() + etiquetaGrupo.slice(1), grupos, "N.º de ventas", "Total vendido");
      }

      /* ---- Gráficas ---- */
      const graficas: GraficaInforme[] = [];
      graficas.push(
        modo === "dia" || !(modo in { cliente: 1, vendedor: 1, producto: 1 })
          ? graficaGrupos("Total vendido por día", grupos, "barras")
          : graficaGrupos(`Total vendido por ${etiquetaGrupo} (principales)`, grupos.slice(0, 10), "horizontal")
      );

      if (modo !== "producto") {
        graficas.push(graficaGrupos("Productos que más ingresos generan", productosVendidos.slice(0, 8), "horizontal"));
      } else {
        const porCliente = agrupar(ventas, (venta) => nombreCliente(venta.id_cliente), (venta) => aNumero(venta.total)).sort(masGrandesPrimero);
        graficas.push(graficaGrupos("Clientes que más compran", porCliente.slice(0, 8), "horizontal"));
      }

      if (!v.estado) {
        graficas.push(graficaGrupos("Total por estado de la venta", agrupar(ventas, (venta) => textoEstadoDocumento(venta.estado), (venta) => aNumero(venta.total)), "dona"));
      } else if (modo !== "vendedor" && opcVendedores.length > 0) {
        graficas.push(
          graficaGrupos("Participación por vendedor", conOtros(agrupar(ventas, (venta) => ctx.nombreVendedor(venta.id_usuario), (venta) => aNumero(venta.total)).sort(masGrandesPrimero), 6), "dona")
        );
      }

      /* ---- Tablas ---- */
      const detalle: TablaInforme = {
        titulo: "Detalle de ventas",
        columnas: [
          { titulo: "N.º" },
          { titulo: "Fecha" },
          { titulo: "Cliente" },
          { titulo: "Vendedor" },
          { titulo: "Subtotal", formato: "moneda" },
          { titulo: "Descuento", formato: "moneda" },
          { titulo: "IVA", formato: "moneda" },
          { titulo: "Total", formato: "moneda" },
          { titulo: "Estado" },
        ],
        filas: ventas.map((venta) => [
          `#${venta.id_venta}`,
          fechaHoraCorta(venta.fecha),
          nombreCliente(venta.id_cliente),
          ctx.nombreVendedor(venta.id_usuario),
          aNumero(venta.subtotal),
          aNumero(venta.descuento),
          aNumero(venta.impuesto),
          aNumero(venta.total),
          textoEstadoDocumento(venta.estado),
        ]),
        totales: [
          "TOTAL",
          "",
          "",
          "",
          suma(ventas.map((venta) => aNumero(venta.subtotal))),
          suma(ventas.map((venta) => aNumero(venta.descuento))),
          suma(ventas.map((venta) => aNumero(venta.impuesto))),
          totalVentas,
          "",
        ],
      };

      const tablaProductos: TablaInforme = {
        titulo: "Productos vendidos",
        columnas: [{ titulo: "Código" }, { titulo: "Producto" }, { titulo: "Unidades", formato: "numero" }, { titulo: "Ingresos (sin IVA)", formato: "moneda" }],
        filas: productosVendidos.map((p) => {
          const producto = ctx.productos.find((x) => x.nombre === p.etiqueta);
          return [producto?.codigo ?? "—", p.etiqueta, p.unidades, p.total];
        }),
        totales: ["TOTAL", "", suma(productosVendidos.map((p) => p.unidades)), suma(productosVendidos.map((p) => p.total))],
      };

      return {
        titulo: "Reporte de ventas",
        subtitulo: `Periodo: ${periodo(v.desde ?? "", v.hasta ?? "")}`,
        modulo: "Ventas",
        filtros: [
          ["Periodo", periodo(v.desde ?? "", v.hasta ?? "")],
          ["Estado", textoOpcion(ESTADOS_DOCUMENTO, v.estado ?? "", "Todos")],
          ["Cliente", textoOpcion(opcClientes, v.cliente ?? "")],
          ...(opcVendedores.length > 0 ? ([["Vendedor", textoOpcion(opcVendedores, v.vendedor ?? "")]] as [string, string][]) : []),
          ["Producto", textoOpcion(opcProductos, v.producto ?? "")],
          ["Agrupado", textoOpcion(opcAgrupar, modo)],
        ],
        indicadores: [
          { etiqueta: "Ventas", valor: numero(ventas.length) },
          { etiqueta: "Total vendido", valor: dinero(totalVentas) },
          { etiqueta: "Subtotal", valor: dinero(suma(ventas.map((venta) => aNumero(venta.subtotal)))) },
          { etiqueta: "Descuentos", valor: dinero(suma(ventas.map((venta) => aNumero(venta.descuento)))) },
          { etiqueta: "IVA", valor: dinero(suma(ventas.map((venta) => aNumero(venta.impuesto)))) },
          { etiqueta: "Venta promedio", valor: dinero(registradas.length > 0 ? suma(registradas.map((venta) => aNumero(venta.total))) / registradas.length : 0) },
          { etiqueta: "Unidades vendidas", valor: numero(unidades) },
          { etiqueta: "Anuladas", valor: numero(ventas.length - registradas.length) },
        ],
        graficas,
        tablas: [tablaGrupo, tablaProductos, detalle],
      };
    },
  };
}

/* =========================================================
   COMPRAS
========================================================= */

interface ContextoCompras {
  proveedores: Proveedor[];
  productos: Producto[];
  nombreUsuario: (idUsuario: number) => string;
}

export function informeCompras(ctx: ContextoCompras): DefinicionInforme {
  const opcProveedores: OpcionFiltro[] = ctx.proveedores.map((p) => ({ valor: String(p.id_proveedor), texto: `${p.nombre} · ${p.nit}` }));
  const opcProductos: OpcionFiltro[] = ctx.productos.map((p) => ({ valor: String(p.id_producto), texto: `${p.codigo} · ${p.nombre}` }));
  const opcAgrupar: OpcionFiltro[] = [
    { valor: "dia", texto: "Por día" },
    { valor: "proveedor", texto: "Por proveedor" },
    { valor: "producto", texto: "Por producto" },
  ];

  const nombreProveedor = (id: number) => ctx.proveedores.find((p) => p.id_proveedor === id)?.nombre ?? `Proveedor #${id}`;
  const productoPorId = new Map(ctx.productos.map((p) => [p.id_producto, p]));
  const nombreProducto = (id: number) => productoPorId.get(id)?.nombre ?? `Producto #${id}`;

  return {
    titulo: "Reporte de compras",
    modulo: "Compras",
    archivo: "reporte_compras",
    descripcion: "Filtra por fechas, estado, proveedor y producto, y agrupa por día, proveedor o producto.",
    campos: [
      { tipo: "fecha", clave: "desde", etiqueta: "Desde" },
      { tipo: "fecha", clave: "hasta", etiqueta: "Hasta" },
      { tipo: "select", clave: "estado", etiqueta: "Estado de la compra", opciones: ESTADOS_DOCUMENTO, porDefecto: "REGISTRADA", textoTodos: "Todos los estados" },
      { tipo: "select", clave: "proveedor", etiqueta: "Proveedor", opciones: opcProveedores, textoTodos: "Todos los proveedores" },
      { tipo: "select", clave: "producto", etiqueta: "Producto (compras que lo incluyen)", opciones: opcProductos, textoTodos: "Todos los productos" },
      { tipo: "select", clave: "agrupar", etiqueta: "Agrupar resultados", opciones: opcAgrupar, porDefecto: "dia", sinTodos: true },
    ],

    async generar(v: Valores): Promise<InformeDatos> {
      const { data } = await api.get<Compra[]>("/compras/", {
        params: { estado: v.estado || undefined, desde: v.desde || undefined, hasta: v.hasta || undefined },
      });

      const idProducto = v.producto ? Number(v.producto) : 0;
      const compras = data.filter(
        (compra) =>
          (!v.proveedor || compra.id_proveedor === Number(v.proveedor)) &&
          (!idProducto || compra.detalles.some((d) => d.id_producto === idProducto))
      );

      const registradas = compras.filter((compra) => compra.estado === "REGISTRADA");
      const total = suma(compras.map((compra) => aNumero(compra.total)));

      const detalles = compras.flatMap((compra) => compra.detalles.filter((d) => !idProducto || d.id_producto === idProducto));
      const unidades = suma(detalles.map((d) => d.cantidad));

      const productosComprados = agrupar(detalles, (d) => nombreProducto(d.id_producto), (d) => aNumero(d.subtotal))
        .map((g) => ({
          ...g,
          unidades: suma(detalles.filter((d) => nombreProducto(d.id_producto) === g.etiqueta).map((d) => d.cantidad)),
        }))
        .sort(masGrandesPrimero);

      const modo = v.agrupar || "dia";
      let grupos: Grupo[];
      let tablaGrupo: TablaInforme;
      let tituloGrafica: string;

      if (modo === "producto") {
        grupos = productosComprados.map(({ etiqueta, cantidad, total: t }) => ({ etiqueta, cantidad, total: t }));
        tituloGrafica = "Inversión por producto (principales)";
        tablaGrupo = {
          titulo: "Resumen por producto",
          columnas: [{ titulo: "Producto" }, { titulo: "Unidades", formato: "numero" }, { titulo: "Inversión", formato: "moneda" }, { titulo: "Participación" }],
          filas: productosComprados.map((p) => [p.etiqueta, p.unidades, p.total, porcentaje(p.total, suma(productosComprados.map((x) => x.total)))]),
          totales: ["TOTAL", suma(productosComprados.map((p) => p.unidades)), suma(productosComprados.map((p) => p.total)), "100 %"],
        };
      } else if (modo === "proveedor") {
        grupos = agrupar(compras, (compra) => nombreProveedor(compra.id_proveedor), (compra) => aNumero(compra.total)).sort(masGrandesPrimero);
        tituloGrafica = "Total comprado por proveedor (principales)";
        tablaGrupo = tablaResumen("Resumen por proveedor", "Proveedor", grupos, "N.º de compras", "Total comprado");
      } else {
        grupos = agrupar(compras, (compra) => compra.fecha.slice(0, 10), (compra) => aNumero(compra.total))
          .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta))
          .map((g) => ({ ...g, etiqueta: fechaCorta(g.etiqueta) }));
        tituloGrafica = "Total comprado por día";
        tablaGrupo = tablaResumen("Resumen por día", "Día", grupos, "N.º de compras", "Total comprado");
      }

      const graficas: GraficaInforme[] = [
        modo === "dia" ? graficaGrupos(tituloGrafica, grupos, "barras") : graficaGrupos(tituloGrafica, grupos.slice(0, 10), "horizontal"),
      ];

      if (modo !== "producto") {
        graficas.push(graficaGrupos("Productos con mayor inversión", productosComprados.slice(0, 8), "horizontal"));
      }

      if (modo !== "proveedor") {
        graficas.push(
          graficaGrupos("Participación por proveedor", conOtros(agrupar(compras, (compra) => nombreProveedor(compra.id_proveedor), (compra) => aNumero(compra.total)).sort(masGrandesPrimero), 6), "dona")
        );
      } else if (!v.estado) {
        graficas.push(graficaGrupos("Total por estado de la compra", agrupar(compras, (compra) => textoEstadoDocumento(compra.estado), (compra) => aNumero(compra.total)), "dona"));
      }

      const detalle: TablaInforme = {
        titulo: "Detalle de compras",
        columnas: [
          { titulo: "N.º" },
          { titulo: "Fecha" },
          { titulo: "Proveedor" },
          { titulo: "Registró" },
          { titulo: "Productos", formato: "numero" },
          { titulo: "Unidades", formato: "numero" },
          { titulo: "Total", formato: "moneda" },
          { titulo: "Estado" },
        ],
        filas: compras.map((compra) => [
          `#${compra.id_compra}`,
          fechaHoraCorta(compra.fecha),
          nombreProveedor(compra.id_proveedor),
          ctx.nombreUsuario(compra.id_usuario),
          compra.detalles.length,
          suma(compra.detalles.map((d) => d.cantidad)),
          aNumero(compra.total),
          textoEstadoDocumento(compra.estado),
        ]),
        totales: ["TOTAL", "", "", "", "", suma(compras.map((compra) => suma(compra.detalles.map((d) => d.cantidad)))), total, ""],
      };

      const tablaProductos: TablaInforme = {
        titulo: "Productos comprados",
        columnas: [{ titulo: "Código" }, { titulo: "Producto" }, { titulo: "Unidades", formato: "numero" }, { titulo: "Inversión", formato: "moneda" }],
        filas: productosComprados.map((p) => [ctx.productos.find((x) => x.nombre === p.etiqueta)?.codigo ?? "—", p.etiqueta, p.unidades, p.total]),
        totales: ["TOTAL", "", suma(productosComprados.map((p) => p.unidades)), suma(productosComprados.map((p) => p.total))],
      };

      return {
        titulo: "Reporte de compras",
        subtitulo: `Periodo: ${periodo(v.desde ?? "", v.hasta ?? "")}`,
        modulo: "Compras",
        filtros: [
          ["Periodo", periodo(v.desde ?? "", v.hasta ?? "")],
          ["Estado", textoOpcion(ESTADOS_DOCUMENTO, v.estado ?? "", "Todos")],
          ["Proveedor", textoOpcion(opcProveedores, v.proveedor ?? "")],
          ["Producto", textoOpcion(opcProductos, v.producto ?? "")],
          ["Agrupado", textoOpcion(opcAgrupar, modo)],
        ],
        indicadores: [
          { etiqueta: "Compras", valor: numero(compras.length) },
          { etiqueta: "Total comprado", valor: dinero(total) },
          { etiqueta: "Compra promedio", valor: dinero(registradas.length > 0 ? suma(registradas.map((compra) => aNumero(compra.total))) / registradas.length : 0) },
          { etiqueta: "Unidades compradas", valor: numero(unidades) },
          { etiqueta: "Proveedores", valor: numero(new Set(compras.map((compra) => compra.id_proveedor)).size) },
          { etiqueta: "Anuladas", valor: numero(compras.length - registradas.length) },
        ],
        graficas,
        tablas: [tablaGrupo, tablaProductos, detalle],
      };
    },
  };
}

/* =========================================================
   PRODUCTOS
========================================================= */

export function informeProductos(ctx: { productos: Producto[]; categorias: Categoria[] }): DefinicionInforme {
  const opcCategorias: OpcionFiltro[] = ctx.categorias.map((c) => ({ valor: String(c.id_categoria), texto: c.nombre }));
  const opcEstado: OpcionFiltro[] = [
    { valor: "ACTIVOS", texto: "Solo activos" },
    { valor: "INACTIVOS", texto: "Solo inhabilitados" },
  ];
  const opcStock: OpcionFiltro[] = [
    { valor: "BAJO", texto: "Stock bajo (en o bajo el mínimo)" },
    { valor: "AGOTADO", texto: "Agotados" },
    { valor: "DISPONIBLE", texto: "Con stock por encima del mínimo" },
  ];

  const categoriaPorId = new Map(ctx.categorias.map((c) => [c.id_categoria, c.nombre]));

  return {
    titulo: "Reporte de productos",
    modulo: "Productos",
    archivo: "reporte_productos",
    descripcion: "Inventario valorizado del catálogo: filtra por categoría, estado y nivel de stock.",
    campos: [
      { tipo: "select", clave: "categoria", etiqueta: "Categoría", opciones: opcCategorias, textoTodos: "Todas las categorías" },
      { tipo: "select", clave: "estado", etiqueta: "Estado", opciones: opcEstado, porDefecto: "ACTIVOS", textoTodos: "Activos e inhabilitados" },
      { tipo: "select", clave: "stock", etiqueta: "Nivel de stock", opciones: opcStock, textoTodos: "Todos los niveles" },
    ],

    async generar(v: Valores): Promise<InformeDatos> {
      const productos = ctx.productos.filter(
        (p) =>
          (!v.categoria || p.id_categoria === Number(v.categoria)) &&
          (!v.estado || (v.estado === "ACTIVOS" ? p.estado === 1 : p.estado === 0)) &&
          (!v.stock ||
            (v.stock === "BAJO" && p.stock <= p.stock_minimo) ||
            (v.stock === "AGOTADO" && p.stock === 0) ||
            (v.stock === "DISPONIBLE" && p.stock > p.stock_minimo))
      );

      const nombreCategoria = (id: number) => categoriaPorId.get(id) ?? `Categoría #${id}`;
      const valorCosto = (p: Producto) => p.stock * aNumero(p.precio_compra);
      const valorVenta = (p: Producto) => p.stock * aNumero(p.precio_venta);

      const totalCosto = suma(productos.map(valorCosto));
      const totalVenta = suma(productos.map(valorVenta));

      const porCategoria = [...new Set(productos.map((p) => p.id_categoria))].map((id) => {
        const lista = productos.filter((p) => p.id_categoria === id);
        return {
          nombre: nombreCategoria(id),
          productos: lista.length,
          unidades: suma(lista.map((p) => p.stock)),
          costo: suma(lista.map(valorCosto)),
          venta: suma(lista.map(valorVenta)),
        };
      }).sort((a, b) => b.costo - a.costo);

      const topValor = [...productos].sort((a, b) => valorCosto(b) - valorCosto(a)).slice(0, 10);

      return {
        titulo: "Reporte de productos",
        subtitulo: "Existencias y valor del inventario",
        modulo: "Productos",
        filtros: [
          ["Categoría", textoOpcion(opcCategorias, v.categoria ?? "", "Todas")],
          ["Estado", textoOpcion(opcEstado, v.estado ?? "", "Activos e inhabilitados")],
          ["Nivel de stock", textoOpcion(opcStock, v.stock ?? "", "Todos")],
        ],
        indicadores: [
          { etiqueta: "Productos", valor: numero(productos.length) },
          { etiqueta: "Unidades en stock", valor: numero(suma(productos.map((p) => p.stock))) },
          { etiqueta: "Valor a costo", valor: dinero(totalCosto) },
          { etiqueta: "Valor a precio de venta", valor: dinero(totalVenta) },
          { etiqueta: "Margen potencial", valor: dinero(totalVenta - totalCosto) },
          { etiqueta: "Con stock bajo", valor: numero(productos.filter((p) => p.stock <= p.stock_minimo).length) },
          { etiqueta: "Agotados", valor: numero(productos.filter((p) => p.stock === 0).length) },
        ],
        graficas: [
          { titulo: "Unidades en stock por categoría", tipo: "barras", etiquetas: porCategoria.map((c) => c.nombre), valores: porCategoria.map((c) => c.unidades), formato: "numero" },
          { titulo: "Valor del inventario por categoría", tipo: "dona", etiquetas: porCategoria.map((c) => c.nombre), valores: porCategoria.map((c) => c.costo), formato: "moneda" },
          { titulo: "Productos con mayor valor en inventario", tipo: "horizontal", etiquetas: topValor.map((p) => p.nombre), valores: topValor.map(valorCosto), formato: "moneda" },
        ],
        tablas: [
          {
            titulo: "Resumen por categoría",
            columnas: [{ titulo: "Categoría" }, { titulo: "Productos", formato: "numero" }, { titulo: "Unidades", formato: "numero" }, { titulo: "Valor a costo", formato: "moneda" }, { titulo: "Valor a venta", formato: "moneda" }],
            filas: porCategoria.map((c) => [c.nombre, c.productos, c.unidades, c.costo, c.venta]),
            totales: ["TOTAL", suma(porCategoria.map((c) => c.productos)), suma(porCategoria.map((c) => c.unidades)), totalCosto, totalVenta],
          },
          {
            titulo: "Detalle de productos",
            columnas: [
              { titulo: "Código" },
              { titulo: "Producto" },
              { titulo: "Categoría" },
              { titulo: "P. compra", formato: "moneda" },
              { titulo: "P. venta", formato: "moneda" },
              { titulo: "Stock", formato: "numero" },
              { titulo: "Mínimo", formato: "numero" },
              { titulo: "Valor a costo", formato: "moneda" },
              { titulo: "Estado" },
            ],
            filas: productos.map((p) => [p.codigo, p.nombre, nombreCategoria(p.id_categoria), aNumero(p.precio_compra), aNumero(p.precio_venta), p.stock, p.stock_minimo, valorCosto(p), p.estado === 1 ? "Activo" : "Inhabilitado"]),
            totales: ["TOTAL", "", "", "", "", suma(productos.map((p) => p.stock)), "", totalCosto, ""],
          },
        ],
      };
    },
  };
}

/* =========================================================
   CATEGORÍAS
========================================================= */

export function informeCategorias(ctx: { categorias: Categoria[]; productos: Producto[] }): DefinicionInforme {
  const opcEstado: OpcionFiltro[] = [
    { valor: "ACTIVAS", texto: "Solo activas" },
    { valor: "INACTIVAS", texto: "Solo inhabilitadas" },
  ];
  const opcContenido: OpcionFiltro[] = [
    { valor: "CON", texto: "Con productos activos" },
    { valor: "SIN", texto: "Sin productos" },
  ];

  return {
    titulo: "Reporte de categorías",
    modulo: "Categorías",
    archivo: "reporte_categorias",
    descripcion: "Cuántos productos y unidades tiene cada categoría. Filtra por estado y contenido.",
    campos: [
      { tipo: "select", clave: "estado", etiqueta: "Estado", opciones: opcEstado, textoTodos: "Activas e inhabilitadas" },
      { tipo: "select", clave: "contenido", etiqueta: "Contenido", opciones: opcContenido, textoTodos: "Con y sin productos" },
    ],

    async generar(v: Valores): Promise<InformeDatos> {
      const filas = ctx.categorias
        .map((c) => {
          const lista = ctx.productos.filter((p) => p.id_categoria === c.id_categoria);
          return { categoria: c, productos: lista.length, unidades: suma(lista.map((p) => p.stock)) };
        })
        .filter(
          (f) =>
            (!v.estado || (v.estado === "ACTIVAS" ? f.categoria.estado === 1 : f.categoria.estado === 0)) &&
            (!v.contenido || (v.contenido === "CON" ? f.productos > 0 : f.productos === 0))
        )
        .sort((a, b) => b.productos - a.productos);

      const activas = filas.filter((f) => f.categoria.estado === 1).length;

      return {
        titulo: "Reporte de categorías",
        subtitulo: "Productos activos y unidades por categoría",
        modulo: "Categorías",
        filtros: [
          ["Estado", textoOpcion(opcEstado, v.estado ?? "", "Activas e inhabilitadas")],
          ["Contenido", textoOpcion(opcContenido, v.contenido ?? "", "Con y sin productos")],
        ],
        indicadores: [
          { etiqueta: "Categorías", valor: numero(filas.length) },
          { etiqueta: "Activas", valor: numero(activas) },
          { etiqueta: "Inhabilitadas", valor: numero(filas.length - activas) },
          { etiqueta: "Sin productos", valor: numero(filas.filter((f) => f.productos === 0).length) },
          { etiqueta: "Productos activos", valor: numero(suma(filas.map((f) => f.productos))) },
          { etiqueta: "Unidades en stock", valor: numero(suma(filas.map((f) => f.unidades))) },
        ],
        graficas: [
          { titulo: "Productos activos por categoría", tipo: "horizontal", etiquetas: filas.slice(0, 10).map((f) => f.categoria.nombre), valores: filas.slice(0, 10).map((f) => f.productos), formato: "numero" },
          { titulo: "Unidades en stock por categoría", tipo: "barras", etiquetas: filas.map((f) => f.categoria.nombre), valores: filas.map((f) => f.unidades), formato: "numero" },
          { titulo: "Categorías por estado", tipo: "dona", etiquetas: ["Activas", "Inhabilitadas"], valores: [activas, filas.length - activas], formato: "numero" },
        ],
        tablas: [
          {
            titulo: "Detalle de categorías",
            columnas: [{ titulo: "Categoría" }, { titulo: "Descripción" }, { titulo: "Productos activos", formato: "numero" }, { titulo: "Unidades en stock", formato: "numero" }, { titulo: "Estado" }],
            filas: filas.map((f) => [f.categoria.nombre, f.categoria.descripcion ?? "", f.productos, f.unidades, f.categoria.estado === 1 ? "Activa" : "Inhabilitada"]),
            totales: ["TOTAL", "", suma(filas.map((f) => f.productos)), suma(filas.map((f) => f.unidades)), ""],
          },
        ],
      };
    },
  };
}

/* =========================================================
   CLIENTES
========================================================= */

export function informeClientes(ctx: { clientes: Cliente[]; esAdmin: boolean }): DefinicionInforme {
  const opcEstado: OpcionFiltro[] = [
    { valor: "ACTIVOS", texto: "Solo activos" },
    { valor: "INACTIVOS", texto: "Solo inhabilitados" },
  ];
  const opcActividad: OpcionFiltro[] = [
    { valor: "CON", texto: "Con compras en el periodo" },
    { valor: "SIN", texto: "Sin compras en el periodo" },
  ];

  return {
    titulo: "Reporte de clientes",
    modulo: "Clientes",
    archivo: "reporte_clientes",
    descripcion: "Quiénes compran y cuánto. Define el periodo, el estado y si tuvieron compras o no.",
    campos: [
      { tipo: "fecha", clave: "desde", etiqueta: "Compras desde" },
      { tipo: "fecha", clave: "hasta", etiqueta: "Compras hasta" },
      { tipo: "select", clave: "estado", etiqueta: "Estado del cliente", opciones: opcEstado, textoTodos: "Activos e inhabilitados" },
      { tipo: "select", clave: "actividad", etiqueta: "Actividad", opciones: opcActividad, textoTodos: "Con y sin compras" },
    ],

    async generar(v: Valores): Promise<InformeDatos> {
      const { data } = await api.get<Venta[]>("/ventas/", {
        params: { estado: "REGISTRADA", desde: v.desde || undefined, hasta: v.hasta || undefined },
      });

      const filas = ctx.clientes
        .map((cliente) => {
          const ventas = data.filter((venta) => venta.id_cliente === cliente.id_cliente);
          const ultima = ventas.map((venta) => venta.fecha).sort().pop();
          return { cliente, compras: ventas.length, total: suma(ventas.map((venta) => aNumero(venta.total))), ultima: ultima ?? "" };
        })
        .filter(
          (f) =>
            (!v.estado || (v.estado === "ACTIVOS" ? f.cliente.estado === 1 : f.cliente.estado === 0)) &&
            (!v.actividad || (v.actividad === "CON" ? f.compras > 0 : f.compras === 0))
        )
        .sort((a, b) => b.total - a.total);

      const activos = filas.filter((f) => f.cliente.estado === 1).length;
      const conCompras = filas.filter((f) => f.compras > 0).length;
      const top = filas.filter((f) => f.total > 0).slice(0, 10);

      return {
        titulo: "Reporte de clientes",
        subtitulo: `Compras del periodo: ${periodo(v.desde ?? "", v.hasta ?? "")}`,
        modulo: "Clientes",
        filtros: [
          ["Periodo de compras", periodo(v.desde ?? "", v.hasta ?? "")],
          ["Estado", textoOpcion(opcEstado, v.estado ?? "", "Activos e inhabilitados")],
          ["Actividad", textoOpcion(opcActividad, v.actividad ?? "", "Con y sin compras")],
          ["Alcance de ventas", ctx.esAdmin ? "Todas las ventas" : "Solo mis ventas"],
        ],
        indicadores: [
          { etiqueta: "Clientes", valor: numero(filas.length) },
          { etiqueta: "Activos", valor: numero(activos) },
          { etiqueta: "Con compras", valor: numero(conCompras) },
          { etiqueta: "Sin compras", valor: numero(filas.length - conCompras) },
          { etiqueta: "Total vendido", valor: dinero(suma(filas.map((f) => f.total))) },
        ],
        graficas: [
          { titulo: "Clientes que más compran", tipo: "horizontal", etiquetas: top.map((f) => f.cliente.nombre), valores: top.map((f) => f.total), formato: "moneda" },
          { titulo: "Clientes con y sin compras", tipo: "dona", etiquetas: ["Con compras", "Sin compras"], valores: [conCompras, filas.length - conCompras], formato: "numero" },
          { titulo: "Clientes por estado", tipo: "dona", etiquetas: ["Activos", "Inhabilitados"], valores: [activos, filas.length - activos], formato: "numero" },
        ],
        tablas: [
          {
            titulo: "Detalle de clientes",
            columnas: [
              { titulo: "Documento" },
              { titulo: "Cliente" },
              { titulo: "Teléfono" },
              { titulo: "Correo" },
              { titulo: "Estado" },
              { titulo: "N.º de compras", formato: "numero" },
              { titulo: "Total comprado", formato: "moneda" },
              { titulo: "Última compra" },
            ],
            filas: filas.map((f) => [f.cliente.documento, f.cliente.nombre, f.cliente.telefono ?? "", f.cliente.correo ?? "", f.cliente.estado === 1 ? "Activo" : "Inhabilitado", f.compras, f.total, f.ultima ? fechaCorta(f.ultima) : "—"]),
            totales: ["TOTAL", "", "", "", "", suma(filas.map((f) => f.compras)), suma(filas.map((f) => f.total)), ""],
          },
        ],
      };
    },
  };
}

/* =========================================================
   PROVEEDORES
========================================================= */

export function informeProveedores(ctx: { proveedores: Proveedor[] }): DefinicionInforme {
  const opcEstado: OpcionFiltro[] = [
    { valor: "ACTIVOS", texto: "Solo activos" },
    { valor: "INACTIVOS", texto: "Solo inhabilitados" },
  ];
  const opcActividad: OpcionFiltro[] = [
    { valor: "CON", texto: "Con compras en el periodo" },
    { valor: "SIN", texto: "Sin compras en el periodo" },
  ];

  return {
    titulo: "Reporte de proveedores",
    modulo: "Proveedores",
    archivo: "reporte_proveedores",
    descripcion: "A quién le compras y cuánto. Define el periodo, el estado y si hubo compras o no.",
    campos: [
      { tipo: "fecha", clave: "desde", etiqueta: "Compras desde" },
      { tipo: "fecha", clave: "hasta", etiqueta: "Compras hasta" },
      { tipo: "select", clave: "estado", etiqueta: "Estado del proveedor", opciones: opcEstado, textoTodos: "Activos e inhabilitados" },
      { tipo: "select", clave: "actividad", etiqueta: "Actividad", opciones: opcActividad, textoTodos: "Con y sin compras" },
    ],

    async generar(v: Valores): Promise<InformeDatos> {
      const { data } = await api.get<Compra[]>("/compras/", {
        params: { estado: "REGISTRADA", desde: v.desde || undefined, hasta: v.hasta || undefined },
      });

      const filas = ctx.proveedores
        .map((proveedor) => {
          const compras = data.filter((compra) => compra.id_proveedor === proveedor.id_proveedor);
          const ultima = compras.map((compra) => compra.fecha).sort().pop();
          return { proveedor, compras: compras.length, total: suma(compras.map((compra) => aNumero(compra.total))), ultima: ultima ?? "" };
        })
        .filter(
          (f) =>
            (!v.estado || (v.estado === "ACTIVOS" ? f.proveedor.estado === 1 : f.proveedor.estado === 0)) &&
            (!v.actividad || (v.actividad === "CON" ? f.compras > 0 : f.compras === 0))
        )
        .sort((a, b) => b.total - a.total);

      const activos = filas.filter((f) => f.proveedor.estado === 1).length;
      const conCompras = filas.filter((f) => f.compras > 0).length;
      const conActividad = filas.filter((f) => f.total > 0);

      return {
        titulo: "Reporte de proveedores",
        subtitulo: `Compras del periodo: ${periodo(v.desde ?? "", v.hasta ?? "")}`,
        modulo: "Proveedores",
        filtros: [
          ["Periodo de compras", periodo(v.desde ?? "", v.hasta ?? "")],
          ["Estado", textoOpcion(opcEstado, v.estado ?? "", "Activos e inhabilitados")],
          ["Actividad", textoOpcion(opcActividad, v.actividad ?? "", "Con y sin compras")],
        ],
        indicadores: [
          { etiqueta: "Proveedores", valor: numero(filas.length) },
          { etiqueta: "Activos", valor: numero(activos) },
          { etiqueta: "Con compras", valor: numero(conCompras) },
          { etiqueta: "Sin compras", valor: numero(filas.length - conCompras) },
          { etiqueta: "Total comprado", valor: dinero(suma(filas.map((f) => f.total))) },
        ],
        graficas: [
          { titulo: "Total comprado por proveedor", tipo: "horizontal", etiquetas: conActividad.slice(0, 10).map((f) => f.proveedor.nombre), valores: conActividad.slice(0, 10).map((f) => f.total), formato: "moneda" },
          { titulo: "Participación en las compras", tipo: "dona", etiquetas: conOtros(conActividad.map((f) => ({ etiqueta: f.proveedor.nombre, cantidad: f.compras, total: f.total })), 6).map((g) => g.etiqueta), valores: conOtros(conActividad.map((f) => ({ etiqueta: f.proveedor.nombre, cantidad: f.compras, total: f.total })), 6).map((g) => g.total), formato: "moneda" },
          { titulo: "Número de compras por proveedor", tipo: "barras", etiquetas: conActividad.slice(0, 10).map((f) => f.proveedor.nombre), valores: conActividad.slice(0, 10).map((f) => f.compras), formato: "numero" },
        ],
        tablas: [
          {
            titulo: "Detalle de proveedores",
            columnas: [
              { titulo: "NIT" },
              { titulo: "Proveedor" },
              { titulo: "Contacto" },
              { titulo: "Teléfono" },
              { titulo: "Correo" },
              { titulo: "Estado" },
              { titulo: "N.º de compras", formato: "numero" },
              { titulo: "Total comprado", formato: "moneda" },
              { titulo: "Última compra" },
            ],
            filas: filas.map((f) => [f.proveedor.nit, f.proveedor.nombre, f.proveedor.contacto ?? "", f.proveedor.telefono ?? "", f.proveedor.correo ?? "", f.proveedor.estado === 1 ? "Activo" : "Inhabilitado", f.compras, f.total, f.ultima ? fechaCorta(f.ultima) : "—"]),
            totales: ["TOTAL", "", "", "", "", "", suma(filas.map((f) => f.compras)), suma(filas.map((f) => f.total)), ""],
          },
        ],
      };
    },
  };
}

/* =========================================================
   INVENTARIO
========================================================= */

interface ContextoInventario {
  productos: Producto[];
  stockBajo: StockBajo[];
  veMovimientos: boolean;
}

const MOTIVOS: OpcionFiltro[] = [
  { valor: "COMPRA", texto: "Compra" },
  { valor: "VENTA", texto: "Venta" },
  { valor: "AJUSTE", texto: "Ajuste" },
  { valor: "ANULACION_COMPRA", texto: "Anulación de compra" },
  { valor: "ANULACION_VENTA", texto: "Anulación de venta" },
];

export function informeInventario(ctx: ContextoInventario): DefinicionInforme {
  const categorias = [...new Set(ctx.stockBajo.map((s) => s.categoria))].sort();
  const opcCategorias: OpcionFiltro[] = categorias.map((c) => ({ valor: c, texto: c }));
  const opcProductos: OpcionFiltro[] = ctx.productos.map((p) => ({ valor: String(p.id_producto), texto: `${p.codigo} · ${p.nombre}` }));
  const opcSituacion: OpcionFiltro[] = [
    { valor: "AGOTADO", texto: "Agotados" },
    { valor: "REPONER", texto: "Por reponer (aún con unidades)" },
  ];
  const opcTipo: OpcionFiltro[] = [
    { valor: "ENTRADA", texto: "Entradas" },
    { valor: "SALIDA", texto: "Salidas" },
  ];

  const nombreProducto = (id: number) => ctx.productos.find((p) => p.id_producto === id)?.nombre ?? `Producto #${id}`;

  return {
    titulo: "Reporte de inventario",
    modulo: "Inventario",
    archivo: "reporte_inventario",
    descripcion: ctx.veMovimientos ? "Alertas de stock y movimientos de mercancía, con filtros combinados." : "Alertas de stock bajo por categoría y situación.",
    campos: [
      { tipo: "select", clave: "situacion", etiqueta: "Situación del stock", opciones: opcSituacion, textoTodos: "Agotados y por reponer" },
      { tipo: "select", clave: "categoria", etiqueta: "Categoría", opciones: opcCategorias, textoTodos: "Todas las categorías" },
      { tipo: "select", clave: "producto", etiqueta: "Producto", opciones: opcProductos, textoTodos: "Todos los productos" },
      ...(ctx.veMovimientos
        ? [
            { tipo: "fecha" as const, clave: "desde", etiqueta: "Movimientos desde" },
            { tipo: "fecha" as const, clave: "hasta", etiqueta: "Movimientos hasta" },
            { tipo: "select" as const, clave: "tipo", etiqueta: "Tipo de movimiento", opciones: opcTipo, textoTodos: "Entradas y salidas" },
            { tipo: "select" as const, clave: "motivo", etiqueta: "Motivo", opciones: MOTIVOS, textoTodos: "Todos los motivos" },
          ]
        : []),
    ],

    async generar(v: Valores): Promise<InformeDatos> {
      const { data: stockTodo } = await api.get<StockBajo[]>("/inventario/stock-bajo");

      const stock = stockTodo.filter(
        (s) =>
          (!v.categoria || s.categoria === v.categoria) &&
          (!v.producto || s.id_producto === Number(v.producto)) &&
          (!v.situacion || (v.situacion === "AGOTADO" ? s.stock === 0 : s.stock > 0))
      );

      let movimientos: Movimiento[] = [];
      if (ctx.veMovimientos) {
        const { data } = await api.get<Movimiento[]>("/inventario/movimientos", { params: { limite: 500 } });
        movimientos = data.filter(
          (m) =>
            enRango(m.fecha, v.desde ?? "", v.hasta ?? "") &&
            (!v.tipo || m.tipo === v.tipo) &&
            (!v.motivo || m.motivo === v.motivo) &&
            (!v.producto || m.id_producto === Number(v.producto))
        );
      }

      const faltante = (s: StockBajo) => Math.max(s.stock_minimo - s.stock, 0);
      const entradas = suma(movimientos.filter((m) => m.tipo === "ENTRADA").map((m) => m.cantidad));
      const salidas = suma(movimientos.filter((m) => m.tipo === "SALIDA").map((m) => m.cantidad));
      const masFaltantes = [...stock].sort((a, b) => faltante(b) - faltante(a)).slice(0, 10);

      const porMotivo = agrupar(movimientos, (m) => MOTIVOS.find((x) => x.valor === m.motivo)?.texto ?? m.motivo, () => 1).sort(masGrandesPrimero);
      const porDia = agrupar(movimientos, (m) => m.fecha.slice(0, 10), (m) => m.cantidad).sort((a, b) => a.etiqueta.localeCompare(b.etiqueta));

      const graficas: GraficaInforme[] = [
        { titulo: "Productos con mayor faltante de stock", tipo: "horizontal", etiquetas: masFaltantes.map((s) => s.nombre), valores: masFaltantes.map(faltante), formato: "numero" },
      ];

      if (movimientos.length > 0) {
        graficas.push({ titulo: "Movimientos por motivo", tipo: "dona", etiquetas: porMotivo.map((g) => g.etiqueta), valores: porMotivo.map((g) => g.total), formato: "numero" });
        graficas.push({ titulo: "Unidades movidas por día", tipo: "barras", etiquetas: porDia.map((g) => fechaCorta(g.etiqueta)), valores: porDia.map((g) => g.total), formato: "numero" });
      }

      const tablas: TablaInforme[] = [
        {
          titulo: "Productos con stock bajo",
          columnas: [{ titulo: "Código" }, { titulo: "Producto" }, { titulo: "Categoría" }, { titulo: "Stock", formato: "numero" }, { titulo: "Mínimo", formato: "numero" }, { titulo: "Faltante", formato: "numero" }, { titulo: "Situación" }],
          filas: stock.map((s) => [s.codigo, s.nombre, s.categoria, s.stock, s.stock_minimo, faltante(s), s.stock === 0 ? "Agotado" : "Por reponer"]),
          totales: ["TOTAL", "", "", suma(stock.map((s) => s.stock)), suma(stock.map((s) => s.stock_minimo)), suma(stock.map(faltante)), ""],
        },
      ];

      if (ctx.veMovimientos) {
        tablas.push({
          titulo: "Movimientos de inventario",
          columnas: [{ titulo: "Fecha" }, { titulo: "Producto" }, { titulo: "Tipo" }, { titulo: "Cantidad", formato: "numero" }, { titulo: "Motivo" }, { titulo: "Observación" }, { titulo: "Estado" }],
          filas: movimientos.map((m) => [
            fechaHoraCorta(m.fecha),
            nombreProducto(m.id_producto),
            m.tipo === "ENTRADA" ? "Entrada" : "Salida",
            m.cantidad,
            MOTIVOS.find((x) => x.valor === m.motivo)?.texto ?? m.motivo,
            m.observacion ?? "",
            m.estado === "REGISTRADO" ? "Registrado" : "Anulado",
          ]),
        });
      }

      return {
        titulo: "Reporte de inventario",
        subtitulo: "Alertas de stock y movimientos de mercancía",
        modulo: "Inventario",
        filtros: [
          ["Situación", textoOpcion(opcSituacion, v.situacion ?? "", "Agotados y por reponer")],
          ["Categoría", textoOpcion(opcCategorias, v.categoria ?? "", "Todas")],
          ["Producto", textoOpcion(opcProductos, v.producto ?? "")],
          ...(ctx.veMovimientos
            ? ([
                ["Periodo de movimientos", periodo(v.desde ?? "", v.hasta ?? "")],
                ["Tipo", textoOpcion(opcTipo, v.tipo ?? "", "Entradas y salidas")],
                ["Motivo", textoOpcion(MOTIVOS, v.motivo ?? "", "Todos")],
                ["Cobertura", "Hasta los últimos 500 movimientos registrados"],
              ] as [string, string][])
            : []),
        ],
        indicadores: [
          { etiqueta: "Productos con stock bajo", valor: numero(stock.length) },
          { etiqueta: "Agotados", valor: numero(stock.filter((s) => s.stock === 0).length) },
          { etiqueta: "Unidades faltantes", valor: numero(suma(stock.map(faltante))) },
          ...(ctx.veMovimientos
            ? [
                { etiqueta: "Movimientos", valor: numero(movimientos.length) },
                { etiqueta: "Unidades que entraron", valor: numero(entradas) },
                { etiqueta: "Unidades que salieron", valor: numero(salidas) },
              ]
            : []),
        ],
        graficas,
        tablas,
      };
    },
  };
}