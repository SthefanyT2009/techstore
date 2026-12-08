from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ProveedorCrear(BaseModel):
    nit: str = Field(min_length=3, max_length=20)
    nombre: str = Field(min_length=1, max_length=120)
    contacto: str | None = Field(default=None, max_length=100)
    telefono: str | None = Field(default=None, max_length=20)
    correo: EmailStr | None = None


class ProveedorActualizar(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=120)
    contacto: str | None = Field(default=None, max_length=100)
    telefono: str | None = Field(default=None, max_length=20)
    correo: EmailStr | None = None
    estado: int | None = Field(default=None, ge=0, le=1)


class ProveedorSalida(ProveedorCrear):
    model_config = ConfigDict(from_attributes=True)

    id_proveedor: int
    estado: int