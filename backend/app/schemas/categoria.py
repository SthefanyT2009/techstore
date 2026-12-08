from pydantic import BaseModel, ConfigDict, Field


class CategoriaCrear(BaseModel):
    nombre: str = Field(min_length=1, max_length=80)
    descripcion: str | None = Field(default=None, max_length=255)


class CategoriaActualizar(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=80)
    descripcion: str | None = Field(default=None, max_length=255)
    estado: int | None = Field(default=None, ge=0, le=1)


class CategoriaSalida(CategoriaCrear):
    model_config = ConfigDict(from_attributes=True)

    id_categoria: int
    estado: int