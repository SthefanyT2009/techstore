"""Reportes. Solo administrador. Cuentan únicamente ventas y compras REGISTRADAS (no anuladas)."""
from datetime import date

from fastapi import APIRouter, Query

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioAdmin
from app.core.constantes import LIMITE_TOP_PRODUCTOS_DEFECTO, LIMITE_TOP_PRODUCTOS_MAXIMO
from app.schemas.reporte import (
    ComprasPorProveedor,
    ProductoMasVendido,
    ResumenInventario,
    VentasPorDia,
    VentasPorVendedor,
)
from app.services.reporte import reporte_servicio

router = APIRouter(prefix="/reportes", tags=["Reportes"])


@router.get("/ventas-por-fecha", response_model=list[VentasPorDia])
def ventas_por_fecha(db: SesionBD, admin: UsuarioAdmin, desde: date | None = None, hasta: date | None = None):
    return reporte_servicio.ventas_por_dia(db, desde, hasta)


@router.get("/productos-mas-vendidos", response_model=list[ProductoMasVendido])
def productos_mas_vendidos(
    db: SesionBD,
    admin: UsuarioAdmin,
    desde: date | None = None,
    hasta: date | None = None,
    limite: int = Query(default=LIMITE_TOP_PRODUCTOS_DEFECTO, ge=1, le=LIMITE_TOP_PRODUCTOS_MAXIMO),
):
    return reporte_servicio.productos_mas_vendidos(db, desde, hasta, limite)


@router.get("/ventas-por-vendedor", response_model=list[VentasPorVendedor])
def ventas_por_vendedor(db: SesionBD, admin: UsuarioAdmin, desde: date | None = None, hasta: date | None = None):
    return reporte_servicio.ventas_por_vendedor(db, desde, hasta)


@router.get("/compras-por-proveedor", response_model=list[ComprasPorProveedor])
def compras_por_proveedor(db: SesionBD, admin: UsuarioAdmin, desde: date | None = None, hasta: date | None = None):
    return reporte_servicio.compras_por_proveedor(db, desde, hasta)


@router.get("/inventario", response_model=ResumenInventario)
def resumen_inventario(db: SesionBD, admin: UsuarioAdmin):
    """Productos activos, unidades, valor del inventario a costo y a precio de venta, y stock bajo."""
    return reporte_servicio.resumen_inventario(db)
