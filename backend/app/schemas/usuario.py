from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.constantes import MAX_BYTES_PASSWORD

Rol = Literal["ADMINISTRADOR", "VENDEDOR", "ENCARGADO_INVENTARIO"]


def _validar_bytes_password(valor: str | None) -> str | None:
    """bcrypt solo admite 72 bytes; con tildes o emojis 64 caracteres pueden pasarse."""
    if valor is not None and len(valor.encode("utf-8")) > MAX_BYTES_PASSWORD:
        raise ValueError("La contraseña es demasiado larga (usa menos caracteres especiales)")
    return valor


class LoginDatos(BaseModel):
    usuario: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=64)


class UsuarioCrear(BaseModel):
    nombres: str = Field(min_length=1, max_length=80)
    apellidos: str = Field(min_length=1, max_length=80)
    cedula: str = Field(min_length=5, max_length=20)
    correo: EmailStr
    usuario: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=8, max_length=64)
    rol: Rol

    _password_en_bytes = field_validator("password")(_validar_bytes_password)


class UsuarioActualizar(BaseModel):
    nombres: str | None = Field(default=None, min_length=1, max_length=80)
    apellidos: str | None = Field(default=None, min_length=1, max_length=80)
    correo: EmailStr | None = None
    rol: Rol | None = None
    estado: int | None = Field(default=None, ge=0, le=1)
    password: str | None = Field(default=None, min_length=8, max_length=64)

    _password_en_bytes = field_validator("password")(_validar_bytes_password)


class UsuarioSalida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_usuario: int
    nombres: str
    apellidos: str
    cedula: str
    correo: str
    usuario: str
    rol: str
    estado: int
    fecha_creacion: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioSalida