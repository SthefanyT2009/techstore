"""Clientes. Consultar: administrador y vendedor. Gestionar (crear/editar): solo administrador."""
from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioAdmin, UsuarioConsultaCliente
from app.schemas.cliente import ClienteActualizar, ClienteCrear, ClienteSalida
from app.services.cliente import cliente_servicio

router = APIRouter(prefix="/clientes", tags=["Clientes"])


@router.get("/", response_model=list[ClienteSalida])
def listar(db: SesionBD, usuario: UsuarioConsultaCliente, buscar: str | None = None, solo_activos: bool = True):
    return cliente_servicio.listar(db, buscar, solo_activos)


@router.get("/{id_cliente}", response_model=ClienteSalida)
def obtener(id_cliente: int, db: SesionBD, usuario: UsuarioConsultaCliente):
    return cliente_servicio.obtener_por_id(db, id_cliente)


@router.post("/", response_model=ClienteSalida, status_code=status.HTTP_201_CREATED)
def crear(datos: ClienteCrear, db: SesionBD, usuario: UsuarioAdmin):
    return cliente_servicio.crear(db, datos, usuario)


@router.put("/{id_cliente}", response_model=ClienteSalida)
def actualizar(id_cliente: int, datos: ClienteActualizar, db: SesionBD, usuario: UsuarioAdmin):
    return cliente_servicio.actualizar(db, id_cliente, datos, usuario)