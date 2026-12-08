from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Auditoria(Base):
    __tablename__ = "auditoria"

    id_auditoria: Mapped[int] = mapped_column(
        BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True
    )
    id_usuario: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id_usuario"))
    accion: Mapped[str] = mapped_column(String(50))
    modulo: Mapped[str] = mapped_column(String(50))
    descripcion: Mapped[str | None] = mapped_column(String(255))
    fecha_hora: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())