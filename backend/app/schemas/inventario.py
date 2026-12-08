from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class AjusteCrear(BaseModel):
    id_producto: int
    tipo: Literal["ENTRADA", "SALIDA"]
    cantidad: int = Field(gt=0)
    observacion: str = Field(min_length=3, max_length=255)   # obligatoria: queda como trazabilidad


class MovimientoSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_movimiento: int
    id_producto: int
    tipo: str
    cantidad: int
    motivo: str
    fecha: datetime
    id_usuario: int
    id_compra: int | None
    id_venta: int | None
    observacion: str | None
    estado: str


class StockBajoSalida(BaseModel):
    id_producto: int
    codigo: str
    nombre: str
    categoria: str
    stock: int
    stock_minimo: int