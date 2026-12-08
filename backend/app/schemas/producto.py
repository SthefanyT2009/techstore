from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ProductoBase(BaseModel):
    codigo: str = Field(min_length=1, max_length=30)
    nombre: str = Field(min_length=1, max_length=120)
    descripcion: str | None = Field(default=None, max_length=255)
    precio_compra: Decimal = Field(default=0, ge=0)
    precio_venta: Decimal = Field(default=0, ge=0)
    stock_minimo: int = Field(default=0, ge=0)
    id_categoria: int


class ProductoCrear(ProductoBase):
    stock: int = Field(default=0, ge=0)  # RN02: nunca negativo


class ProductoActualizar(BaseModel):
    nombre: str | None = None
    descripcion: str | None = None
    precio_compra: Decimal | None = Field(default=None, ge=0)
    precio_venta: Decimal | None = Field(default=None, ge=0)
    stock_minimo: int | None = Field(default=None, ge=0)
    id_categoria: int | None = None
    estado: int | None = Field(default=None, ge=0, le=1)


class ProductoSalida(ProductoBase):
    model_config = ConfigDict(from_attributes=True)

    id_producto: int
    stock: int
    estado: int
    fecha_creacion: datetime
