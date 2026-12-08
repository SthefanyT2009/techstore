"""Gestión de usuarios. Solo el administrador."""
from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioAdmin
from app.schemas.usuario import UsuarioActualizar, UsuarioCrear, UsuarioSalida
from app.services.usuario import usuario_servicio

router = APIRouter(prefix="/usuarios", tags=["Usuarios"])


@router.get("/", response_model=list[UsuarioSalida])
def listar(db: SesionBD, admin: UsuarioAdmin):
    return usuario_servicio.listar(db)


@router.post("/", response_model=UsuarioSalida, status_code=status.HTTP_201_CREATED)
def crear(datos: UsuarioCrear, db: SesionBD, admin: UsuarioAdmin):
    return usuario_servicio.crear(db, datos, admin)


@router.put("/{id_usuario}", response_model=UsuarioSalida)
def actualizar(id_usuario: int, datos: UsuarioActualizar, db: SesionBD, admin: UsuarioAdmin):
    return usuario_servicio.actualizar(db, id_usuario, datos, admin)