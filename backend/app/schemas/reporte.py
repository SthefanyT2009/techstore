from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class VentasPorDia(BaseModel):
    fecha: date
    num_ventas: int
    subtotal: Decimal
    descuento: Decimal
    impuesto: Decimal
    total: Decimal


class ProductoMasVendido(BaseModel):
    id_producto: int
    codigo: str
    nombre: str
    unidades_vendidas: int
    ingresos: Decimal


class VentasPorVendedor(BaseModel):
    id_usuario: int
    vendedor: str
    num_ventas: int
    total: Decimal


class ComprasPorProveedor(BaseModel):
    id_proveedor: int
    proveedor: str
    num_compras: int
    total: Decimal


class ResumenInventario(BaseModel):
    total_productos: int            # solo productos activos
    unidades_en_stock: int
    valor_a_costo: Decimal          # stock * precio de compra
    valor_a_precio_venta: Decimal   # stock * precio de venta
    productos_stock_bajo: int       # stock <= stock mínimo
