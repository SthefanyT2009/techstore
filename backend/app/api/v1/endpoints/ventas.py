"""Ventas. Consultar: admin y vendedor (el vendedor solo ve las suyas). Registrar: solo vendedor. Anular: solo admin."""
from datetime import date

from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioAdmin, UsuarioConsultaVenta, UsuarioRegistraVenta
from app.schemas.venta import VentaCrear, VentaSalida
from app.services.venta import venta_servicio

router = APIRouter(prefix="/ventas", tags=["Ventas"])


@router.get("/", response_model=list[VentaSalida])
def listar(
    db: SesionBD,
    usuario: UsuarioConsultaVenta,
    desde: date | None = None,
    hasta: date | None = None,
    estado: str | None = None,
):
    return venta_servicio.listar(db, usuario, desde, hasta, estado)


@router.get("/{id_venta}", response_model=VentaSalida)
def obtener(id_venta: int, db: SesionBD, usuario: UsuarioConsultaVenta):
    return venta_servicio.obtener_por_id(db, id_venta, usuario)


@router.post("/", response_model=VentaSalida, status_code=status.HTTP_201_CREATED)
def crear(datos: VentaCrear, db: SesionBD, usuario: UsuarioRegistraVenta):
    """Registra la venta COMPLETA en una sola transacción (detalle + stock + movimientos + auditoría)."""
    return venta_servicio.crear(db, datos, usuario)


@router.post("/{id_venta}/anular", response_model=VentaSalida)
def anular(id_venta: int, db: SesionBD, usuario: UsuarioAdmin):
    """Anula la venta y devuelve el stock (RN06/RN09). No se borra nada."""
    return venta_servicio.anular(db, id_venta, usuario)