/**
 * Tipos que reflejan los esquemas (schemas) del backend de TechStore.
 * Los campos Decimal de FastAPI llegan como texto ("1500000.00"), por eso Decimal = string | number.
 */

export type Decimal = string | number;

export type Rol = "ADMINISTRADOR" | "VENDEDOR" | "ENCARGADO_INVENTARIO";

export interface Usuario {
  id_usuario: number;
  nombres: string;
  apellidos: string;
  cedula: string;
  correo: string;
  usuario: string;
  rol: Rol;
  estado: number;
  fecha_creacion: string;
}

export interface Categoria {
  id_categoria: number;
  nombre: string;
  descripcion: string | null;
  estado: number;
}

export interface Producto {
  id_producto: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  precio_compra: Decimal;
  precio_venta: Decimal;
  stock: number;
  stock_minimo: number;
  id_categoria: number;
  estado: number;
  fecha_creacion: string;
}

export interface Cliente {
  id_cliente: number;
  documento: string;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  estado: number;
}

export interface Proveedor {
  id_proveedor: number;
  nit: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  correo: string | null;
  estado: number;
}

export interface DetalleVenta {
  id_producto: number;
  cantidad: number;
  precio_unitario: Decimal;
  subtotal: Decimal;
}

export interface Venta {
  id_venta: number;
  id_cliente: number;
  id_usuario: number;
  fecha: string;
  subtotal: Decimal;
  descuento: Decimal;
  impuesto: Decimal;
  total: Decimal;
  estado: "REGISTRADA" | "ANULADA";
  detalles: DetalleVenta[];
}

export interface DetalleCompra {
  id_producto: number;
  cantidad: number;
  costo_unitario: Decimal;
  subtotal: Decimal;
}

export interface Compra {
  id_compra: number;
  id_proveedor: number;
  id_usuario: number;
  fecha: string;
  total: Decimal;
  estado: "REGISTRADA" | "ANULADA";
  detalles: DetalleCompra[];
}

export interface Movimiento {
  id_movimiento: number;
  id_producto: number;
  tipo: "ENTRADA" | "SALIDA";
  cantidad: number;
  motivo: string;
  fecha: string;
  id_usuario: number;
  id_compra: number | null;
  id_venta: number | null;
  observacion: string | null;
  estado: string;
}

export interface StockBajo {
  id_producto: number;
  codigo: string;
  nombre: string;
  categoria: string;
  stock: number;
  stock_minimo: number;
}

export interface VentasPorDia {
  fecha: string;
  num_ventas: number;
  subtotal: Decimal;
  descuento: Decimal;
  impuesto: Decimal;
  total: Decimal;
}

export interface ProductoMasVendido {
  id_producto: number;
  codigo: string;
  nombre: string;
  unidades_vendidas: number;
  ingresos: Decimal;
}

export interface VentasPorVendedor {
  id_usuario: number;
  vendedor: string;
  num_ventas: number;
  total: Decimal;
}

export interface ComprasPorProveedor {
  id_proveedor: number;
  proveedor: string;
  num_compras: number;
  total: Decimal;
}

export interface ResumenInventario {
  total_productos: number;
  unidades_en_stock: number;
  valor_a_costo: Decimal;
  valor_a_precio_venta: Decimal;
  productos_stock_bajo: number;
}

export interface RegistroAuditoria {
  id_auditoria: number;
  id_usuario: number | null;
  usuario: string | null;
  accion: string;
  modulo: string;
  descripcion: string | null;
  fecha_hora: string;
}