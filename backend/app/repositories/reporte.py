from datetime import date, datetime, time, timedelta

from sqlalchemy import Integer, case, cast, desc, func, select
from sqlalchemy.orm import Session

from app.core.constantes import ACTIVO, REGISTRADA
from app.models.compra import Compra
from app.models.producto import Producto
from app.models.proveedor import Proveedor
from app.models.usuario import Usuario
from app.models.venta import DetalleVenta, Venta


def _rango(columna, desde: date | None, hasta: date | None) -> list:
    """Condiciones de fecha. \"hasta\" incluye todo ese día."""
    condiciones = []
    if desde:
        condiciones.append(columna >= datetime.combine(desde, time.min))
    if hasta:
        condiciones.append(columna < datetime.combine(hasta + timedelta(days=1), time.min))
    return condiciones


class ReporteRepositorio:
    """Consultas de lectura para los reportes. Solo cuentan ventas y compras REGISTRADAS (no anuladas)."""

    def ventas_por_dia(self, db: Session, desde: date | None, hasta: date | None) -> list[dict]:
        dia = func.date(Venta.fecha)
        consulta = (
            select(
                dia.label("fecha"),
                func.count(Venta.id_venta).label("num_ventas"),
                func.sum(Venta.subtotal).label("subtotal"),
                func.sum(Venta.descuento).label("descuento"),
                func.sum(Venta.impuesto).label("impuesto"),
                func.sum(Venta.total).label("total"),
            )
            .where(Venta.estado == REGISTRADA, *_rango(Venta.fecha, desde, hasta))
            .group_by(dia)
            .order_by(dia)
        )
        return [dict(f) for f in db.execute(consulta).mappings().all()]

    def productos_mas_vendidos(
        self, db: Session, desde: date | None, hasta: date | None, limite: int
    ) -> list[dict]:
        unidades = cast(func.sum(DetalleVenta.cantidad), Integer).label("unidades_vendidas")
        consulta = (
            select(
                Producto.id_producto,
                Producto.codigo,
                Producto.nombre,
                unidades,
                func.sum(DetalleVenta.subtotal).label("ingresos"),
            )
            .join(DetalleVenta, DetalleVenta.id_producto == Producto.id_producto)
            .join(Venta, Venta.id_venta == DetalleVenta.id_venta)
            .where(Venta.estado == REGISTRADA, *_rango(Venta.fecha, desde, hasta))
            .group_by(Producto.id_producto, Producto.codigo, Producto.nombre)
            .order_by(desc(unidades), Producto.nombre)
            .limit(limite)
        )
        return [dict(f) for f in db.execute(consulta).mappings().all()]

    def ventas_por_vendedor(self, db: Session, desde: date | None, hasta: date | None) -> list[dict]:
        total = func.sum(Venta.total).label("total")
        consulta = (
            select(
                Usuario.id_usuario,
                Usuario.usuario.label("vendedor"),
                func.count(Venta.id_venta).label("num_ventas"),
                total,
            )
            .join(Venta, Venta.id_usuario == Usuario.id_usuario)
            .where(Venta.estado == REGISTRADA, *_rango(Venta.fecha, desde, hasta))
            .group_by(Usuario.id_usuario, Usuario.usuario)
            .order_by(desc(total), Usuario.usuario)
        )
        return [dict(f) for f in db.execute(consulta).mappings().all()]

    def compras_por_proveedor(self, db: Session, desde: date | None, hasta: date | None) -> list[dict]:
        total = func.sum(Compra.total).label("total")
        consulta = (
            select(
                Proveedor.id_proveedor,
                Proveedor.nombre.label("proveedor"),
                func.count(Compra.id_compra).label("num_compras"),
                total,
            )
            .join(Compra, Compra.id_proveedor == Proveedor.id_proveedor)
            .where(Compra.estado == REGISTRADA, *_rango(Compra.fecha, desde, hasta))
            .group_by(Proveedor.id_proveedor, Proveedor.nombre)
            .order_by(desc(total), Proveedor.nombre)
        )
        return [dict(f) for f in db.execute(consulta).mappings().all()]

    def resumen_inventario(self, db: Session) -> dict:
        consulta = select(
            func.count(Producto.id_producto).label("total_productos"),
            func.coalesce(cast(func.sum(Producto.stock), Integer), 0).label("unidades_en_stock"),
            func.coalesce(func.sum(Producto.stock * Producto.precio_compra), 0).label("valor_a_costo"),
            func.coalesce(func.sum(Producto.stock * Producto.precio_venta), 0).label("valor_a_precio_venta"),
            func.coalesce(
                cast(func.sum(case((Producto.stock <= Producto.stock_minimo, 1), else_=0)), Integer), 0
            ).label("productos_stock_bajo"),
        ).where(Producto.estado == ACTIVO)
        return dict(db.execute(consulta).mappings().one())


reporte_repositorio = ReporteRepositorio()
