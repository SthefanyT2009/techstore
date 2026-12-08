"""Categorías de productos. Ver: cualquier usuario autenticado. Escribir: solo admin."""
from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioActual, UsuarioAdmin
from app.schemas.categoria import CategoriaActualizar, CategoriaCrear, CategoriaSalida
from app.services.categoria import categoria_servicio

router = APIRouter(prefix="/categorias", tags=["Categorías"])


@router.get("/", response_model=list[CategoriaSalida])
def listar(db: SesionBD, actual: UsuarioActual, solo_activas: bool = True):
    return categoria_servicio.listar(db, solo_activas)


@router.post("/", response_model=CategoriaSalida, status_code=status.HTTP_201_CREATED)
def crear(datos: CategoriaCrear, db: SesionBD, usuario: UsuarioAdmin):
    return categoria_servicio.crear(db, datos, usuario)


@router.put("/{id_categoria}", response_model=CategoriaSalida)
def actualizar(id_categoria: int, datos: CategoriaActualizar, db: SesionBD, usuario: UsuarioAdmin):
    return categoria_servicio.actualizar(db, id_categoria, datos, usuario)