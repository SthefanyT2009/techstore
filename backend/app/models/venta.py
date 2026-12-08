from datetime import datetime
from decimal import Decimal

from sqlalchemy import Computed, DateTime, Enum, ForeignKey, Integer, Numeric, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class Venta(Base):
    __tablename__ = "ventas"

    id_venta: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    id_cliente: Mapped[int] = mapped_column(ForeignKey("clientes.id_cliente"))
    id_usuario: Mapped[int] = mapped_column(ForeignKey("usuarios.id_usuario"))
    fecha: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    subtotal: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    descuento: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    impuesto: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    total: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    estado: Mapped[str] = mapped_column(Enum("REGISTRADA", "ANULADA"), default="REGISTRADA")

    detalles: Mapped[list["DetalleVenta"]] = relationship(
        back_populates="venta", order_by="DetalleVenta.id_detalle_venta"
    )


class DetalleVenta(Base):
    __tablename__ = "detalle_ventas"

    id_detalle_venta: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    id_venta: Mapped[int] = mapped_column(ForeignKey("ventas.id_venta"))
    id_producto: Mapped[int] = mapped_column(ForeignKey("productos.id_producto"))
    cantidad: Mapped[int] = mapped_column(Integer)
    precio_unitario: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(14, 2), Computed("cantidad * precio_unitario", persisted=True)
    )

    venta: Mapped["Venta"] = relationship(back_populates="detalles")
    producto: Mapped["Producto"] = relationship()