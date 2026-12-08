"""Productos. Ver: cualquier usuario autenticado. Escribir: solo admin."""
from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioActual, UsuarioAdmin
from app.schemas.producto import ProductoActualizar, ProductoCrear, ProductoSalida
from app.services.producto import producto_servicio

router = APIRouter(prefix="/productos", tags=["Productos"])


@router.get("/", response_model=list[ProductoSalida])
def listar(
    db: SesionBD,
    actual: UsuarioActual,
    buscar: str | None = None,
    id_categoria: int | None = None,
    solo_activos: bool = True,
):
    return producto_servicio.listar(db, buscar, id_categoria, solo_activos)


@router.get("/{id_producto}", response_model=ProductoSalida)
def obtener(id_producto: int, db: SesionBD, actual: UsuarioActual):
    return producto_servicio.obtener_por_id(db, id_producto)


@router.post("/", response_model=ProductoSalida, status_code=status.HTTP_201_CREATED)
def crear(datos: ProductoCrear, db: SesionBD, usuario: UsuarioAdmin):
    return producto_servicio.crear(db, datos, usuario)


@router.put("/{id_producto}", response_model=ProductoSalida)
def actualizar(id_producto: int, datos: ProductoActualizar, db: SesionBD, usuario: UsuarioAdmin):
    return producto_servicio.actualizar(db, id_producto, datos, usuario)


@router.delete("/{id_producto}", status_code=status.HTTP_204_NO_CONTENT)
def inhabilitar(id_producto: int, db: SesionBD, usuario: UsuarioAdmin):
    """Borrado lógico (estado = 0): no se elimina el registro."""
    producto_servicio.inhabilitar(db, id_producto, usuario)