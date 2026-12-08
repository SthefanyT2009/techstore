from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ItemCompra(BaseModel):
    id_producto: int
    cantidad: int = Field(gt=0)
    costo_unitario: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class CompraCrear(BaseModel):
    id_proveedor: int
    items: list[ItemCompra] = Field(min_length=1)   # RN04: al menos un producto

    @model_validator(mode="after")
    def validar_sin_repetidos(self):
        ids = [item.id_producto for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("No repitas el mismo producto: suma las cantidades en una sola línea")
        return self


class DetalleCompraSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_producto: int
    cantidad: int
    costo_unitario: Decimal
    subtotal: Decimal


class CompraSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_compra: int
    id_proveedor: int
    id_usuario: int
    fecha: datetime
    total: Decimal
    estado: str
    detalles: list[DetalleCompraSalida]