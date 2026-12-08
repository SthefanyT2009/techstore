"""Compras a proveedores. Consultar: admin o encargado. Registrar: solo encargado. Anular: solo admin."""
from datetime import date

from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioAdmin, UsuarioConsultaCompra, UsuarioRegistraCompra
from app.schemas.compra import CompraCrear, CompraSalida
from app.services.compra import compra_servicio

router = APIRouter(prefix="/compras", tags=["Compras"])


@router.get("/", response_model=list[CompraSalida])
def listar(
    db: SesionBD,
    usuario: UsuarioConsultaCompra,
    desde: date | None = None,
    hasta: date | None = None,
    estado: str | None = None,
):
    return compra_servicio.listar(db, desde, hasta, estado)


@router.get("/{id_compra}", response_model=CompraSalida)
def obtener(id_compra: int, db: SesionBD, usuario: UsuarioConsultaCompra):
    return compra_servicio.obtener_por_id(db, id_compra)


@router.post("/", response_model=CompraSalida, status_code=status.HTTP_201_CREATED)
def crear(datos: CompraCrear, db: SesionBD, usuario: UsuarioRegistraCompra):
    """Registra la compra y SUMA el stock de cada producto, todo en una transacción."""
    return compra_servicio.crear(db, datos, usuario)


@router.post("/{id_compra}/anular", response_model=CompraSalida)
def anular(id_compra: int, db: SesionBD, usuario: UsuarioAdmin):
    """Anula la compra y RESTA el stock. Si ya se vendió parte, el stock no alcanza y se rechaza."""
    return compra_servicio.anular(db, id_compra, usuario)