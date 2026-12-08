from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class MovimientoInventario(Base):
    __tablename__ = "movimientos_inventario"

    id_movimiento: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    id_producto: Mapped[int] = mapped_column(ForeignKey("productos.id_producto"))
    tipo: Mapped[str] = mapped_column(Enum("ENTRADA", "SALIDA"))
    cantidad: Mapped[int] = mapped_column(Integer)
    motivo: Mapped[str] = mapped_column(
        Enum("COMPRA", "VENTA", "AJUSTE", "ANULACION_COMPRA", "ANULACION_VENTA")
    )
    fecha: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    id_usuario: Mapped[int] = mapped_column(ForeignKey("usuarios.id_usuario"))
    id_compra: Mapped[int | None] = mapped_column(ForeignKey("compras.id_compra"))
    id_venta: Mapped[int | None] = mapped_column(ForeignKey("ventas.id_venta"))
    observacion: Mapped[str | None] = mapped_column(String(255))
    estado: Mapped[str] = mapped_column(Enum("REGISTRADO", "ANULADO"), default="REGISTRADO")