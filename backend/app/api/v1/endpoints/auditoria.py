"""Consulta de la auditoría (quién hizo qué y cuándo). Solo administrador."""
from datetime import date

from fastapi import APIRouter, Query

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioAdmin
from app.core.constantes import LIMITE_AUDITORIA_DEFECTO, LIMITE_AUDITORIA_MAXIMO
from app.schemas.auditoria import AuditoriaSalida
from app.services.auditoria import auditoria_servicio

router = APIRouter(prefix="/auditoria", tags=["Auditoría"])


@router.get("/", response_model=list[AuditoriaSalida])
def listar(
    db: SesionBD,
    admin: UsuarioAdmin,
    id_usuario: int | None = None,
    modulo: str | None = None,
    accion: str | None = None,
    desde: date | None = None,
    hasta: date | None = None,
    limite: int = Query(default=LIMITE_AUDITORIA_DEFECTO, ge=1, le=LIMITE_AUDITORIA_MAXIMO),
):
    """Registros más recientes primero. Filtros: usuario, módulo (VENTAS, COMPRAS...), acción y fechas."""
    return auditoria_servicio.listar(db, limite, id_usuario, modulo, accion, desde, hasta)
