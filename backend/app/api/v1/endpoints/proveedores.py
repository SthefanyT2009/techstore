"""Proveedores. Consultar: administrador y encargado de inventario. Gestionar: solo administrador."""
from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioAdmin, UsuarioConsultaProveedor
from app.schemas.proveedor import ProveedorActualizar, ProveedorCrear, ProveedorSalida
from app.services.proveedor import proveedor_servicio

router = APIRouter(prefix="/proveedores", tags=["Proveedores"])


@router.get("/", response_model=list[ProveedorSalida])
def listar(db: SesionBD, usuario: UsuarioConsultaProveedor, solo_activos: bool = True):
    return proveedor_servicio.listar(db, solo_activos)


@router.get("/{id_proveedor}", response_model=ProveedorSalida)
def obtener(id_proveedor: int, db: SesionBD, usuario: UsuarioConsultaProveedor):
    return proveedor_servicio.obtener_por_id(db, id_proveedor)


@router.post("/", response_model=ProveedorSalida, status_code=status.HTTP_201_CREATED)
def crear(datos: ProveedorCrear, db: SesionBD, usuario: UsuarioAdmin):
    return proveedor_servicio.crear(db, datos, usuario)


@router.put("/{id_proveedor}", response_model=ProveedorSalida)
def actualizar(id_proveedor: int, datos: ProveedorActualizar, db: SesionBD, usuario: UsuarioAdmin):
    return proveedor_servicio.actualizar(db, id_proveedor, datos, usuario)