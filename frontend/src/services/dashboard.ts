import api from "./api";
import { fechaISO } from "./utilidades";
import type {
  Compra,
  Producto,
  ResumenInventario,
  StockBajo,
  Venta,
  VentasPorDia,
} from "./tipos";

export interface DashboardDatos {
  inventario: ResumenInventario | null; // solo administrador
  ventasHoy: VentasPorDia | null; // solo administrador
  ventasRecientes: Venta[]; // administrador y vendedor
  comprasRecientes: Compra[]; // administrador y encargado
  stockBajo: StockBajo[];
  productosActivos: number;
}

/**
 * Cada rol puede consultar endpoints distintos, así que cada petición
 * es independiente: si una devuelve 403 o falla, el resto se muestra igual.
 */
export async function obtenerDashboard(rol: string): Promise<DashboardDatos> {
  const hoy = fechaISO();
  const esAdmin = rol === "ADMINISTRADOR";
  const veVentas = esAdmin || rol === "VENDEDOR";
  const veCompras = esAdmin || rol === "ENCARGADO_INVENTARIO";

  const [inventario, ventasDia, ventas, compras, stock, productos] =
    await Promise.allSettled([
      esAdmin
        ? api.get<ResumenInventario>("/reportes/inventario")
        : Promise.reject(),
      esAdmin
        ? api.get<VentasPorDia[]>("/reportes/ventas-por-fecha", {
            params: { desde: hoy, hasta: hoy },
          })
        : Promise.reject(),
      veVentas
        ? api.get<Venta[]>("/ventas/", { params: { estado: "REGISTRADA" } })
        : Promise.reject(),
      veCompras
        ? api.get<Compra[]>("/compras/", { params: { estado: "REGISTRADA" } })
        : Promise.reject(),
      api.get<StockBajo[]>("/inventario/stock-bajo"),
      api.get<Producto[]>("/productos/"),
    ]);

  const valor = <T,>(r: PromiseSettledResult<{ data: T }>, defecto: T): T =>
    r.status === "fulfilled" ? r.value.data : defecto;

  const listaVentasDia = valor<VentasPorDia[]>(ventasDia, []);

  return {
    inventario: valor<ResumenInventario | null>(inventario, null),
    ventasHoy: listaVentasDia[0] ?? null,
    ventasRecientes: valor<Venta[]>(ventas, []).slice(0, 6),
    comprasRecientes: valor<Compra[]>(compras, []).slice(0, 6),
    stockBajo: valor<StockBajo[]>(stock, []),
    productosActivos: valor<Producto[]>(productos, []).length,
  };
}