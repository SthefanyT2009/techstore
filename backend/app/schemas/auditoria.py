from datetime import datetime

from pydantic import BaseModel


class AuditoriaSalida(BaseModel):
    id_auditoria: int
    id_usuario: int | None   # None si el intento no se pudo asociar a un usuario (ej. login con usuario inexistente)
    usuario: str | None      # nombre de usuario, para no tener que cruzar con /usuarios
    accion: str
    modulo: str
    descripcion: str | None
    fecha_hora: datetime
