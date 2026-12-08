from datetime import datetime

from sqlalchemy import DateTime, Enum, SmallInteger, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Usuario(Base):
    __tablename__ = "usuarios"

    id_usuario: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    nombres: Mapped[str] = mapped_column(String(80))
    apellidos: Mapped[str] = mapped_column(String(80))
    cedula: Mapped[str] = mapped_column(String(20), unique=True)
    correo: Mapped[str] = mapped_column(String(120), unique=True)
    usuario: Mapped[str] = mapped_column(String(50), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    rol: Mapped[str] = mapped_column(Enum("ADMINISTRADOR", "VENDEDOR", "ENCARGADO_INVENTARIO"))
    estado: Mapped[int] = mapped_column(SmallInteger, default=1)
    fecha_creacion: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())