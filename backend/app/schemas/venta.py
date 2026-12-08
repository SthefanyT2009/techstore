from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ItemVenta(BaseModel):
    id_producto: int
    cantidad: int = Field(gt=0)


class VentaCrear(BaseModel):
    # El vendedor sale del usuario autenticado. Precios, subtotal, impuesto y total
    # los calcula el backend; el cliente solo manda qué vende y el descuento.
    id_cliente: int
    descuento: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=2)
    items: list[ItemVenta] = Field(min_length=1)   # RN04: al menos un producto

    @model_validator(mode="after")
    def validar_sin_repetidos(self):
        ids = [item.id_producto for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("No repitas el mismo producto: suma las cantidades en una sola línea")
        return self


class DetalleVentaSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_producto: int
    cantidad: int
    precio_unitario: Decimal
    subtotal: Decimal


class VentaSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_venta: int
    id_cliente: int
    id_usuario: int
    fecha: datetime
    subtotal: Decimal
    descuento: Decimal
    impuesto: Decimal
    total: Decimal
    estado: str
    detalles: list[DetalleVentaSalida]