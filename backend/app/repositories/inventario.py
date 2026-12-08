from sqlalchemy import select, text, update
from sqlalchemy.orm import Session

from app.core.constantes import MOVIMIENTO_ANULADO
from app.models.movimiento_inventario import MovimientoInventario


class InventarioRepositorio:
    """Movimientos de inventario y el reporte de stock bajo."""

    def crear_movimiento(self, db: Session, movimiento: MovimientoInventario) -> MovimientoInventario:
        db.add(movimiento)
        db.flush()
        return movimiento

    def listar_movimientos(
        self, db: Session, id_producto: int | None, limite: int
    ) -> list[MovimientoInventario]:
        consulta = (
            select(MovimientoInventario)
            .order_by(MovimientoInventario.fecha.desc(), MovimientoInventario.id_movimiento.desc())
            .limit(limite)
        )
        if id_producto:
            consulta = consulta.where(MovimientoInventario.id_producto == id_producto)
        return list(db.scalars(consulta).all())

    def anular_movimientos_de_compra(self, db: Session, id_compra: int, motivo: str) -> None:
        """Marca como ANULADO los movimientos originales de una compra (el historial no se borra)."""
        db.execute(
            update(MovimientoInventario)
            .where(MovimientoInventario.id_compra == id_compra, MovimientoInventario.motivo == motivo)
            .values(estado=MOVIMIENTO_ANULADO)
        )

    def anular_movimientos_de_venta(self, db: Session, id_venta: int, motivo: str) -> None:
        db.execute(
            update(MovimientoInventario)
            .where(MovimientoInventario.id_venta == id_venta, MovimientoInventario.motivo == motivo)
            .values(estado=MOVIMIENTO_ANULADO)
        )

    def listar_stock_bajo(self, db: Session) -> list[dict]:
        """Usa la vista v_productos_stock_bajo creada en el script SQL."""
        filas = db.execute(text("SELECT * FROM v_productos_stock_bajo ORDER BY nombre")).mappings().all()
        return [dict(fila) for fila in filas]


inventario_repositorio = InventarioRepositorio()