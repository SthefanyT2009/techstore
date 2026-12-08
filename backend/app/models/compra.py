from datetime import datetime
from decimal import Decimal

from sqlalchemy import Computed, DateTime, Enum, ForeignKey, Integer, Numeric, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class Compra(Base):
    __tablename__ = "compras"

    id_compra: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    id_proveedor: Mapped[int] = mapped_column(ForeignKey("proveedores.id_proveedor"))
    id_usuario: Mapped[int] = mapped_column(ForeignKey("usuarios.id_usuario"))
    fecha: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    estado: Mapped[str] = mapped_column(Enum("REGISTRADA", "ANULADA"), default="REGISTRADA")

    detalles: Mapped[list["DetalleCompra"]] = relationship(
        back_populates="compra", order_by="DetalleCompra.id_detalle_compra"
    )


class DetalleCompra(Base):
    __tablename__ = "detalle_compras"

    id_detalle_compra: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    id_compra: Mapped[int] = mapped_column(ForeignKey("compras.id_compra"))
    id_producto: Mapped[int] = mapped_column(ForeignKey("productos.id_producto"))
    cantidad: Mapped[int] = mapped_column(Integer)
    costo_unitario: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    # Columna generada por MySQL: SQLAlchemy solo la lee, nunca la inserta
    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), Computed("cantidad * costo_unitario", persisted=True)
    )

    compra: Mapped["Compra"] = relationship(back_populates="detalles")
    producto: Mapped["Producto"] = relationship()