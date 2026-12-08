"""Stock bajo y movimientos (cualquier usuario autenticado) y ajustes manuales (solo encargado)."""
from fastapi import APIRouter, status

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioActual, UsuarioAjustaInventario, UsuarioConsultaMovimientos
from app.core.constantes import LIMITE_MOVIMIENTOS_DEFECTO
from app.schemas.inventario import AjusteCrear, MovimientoSalida, StockBajoSalida
from app.services.inventario import inventario_servicio

router = APIRouter(prefix="/inventario", tags=["Inventario"])


@router.get("/stock-bajo", response_model=list[StockBajoSalida])
def stock_bajo(db: SesionBD, actual: UsuarioActual):
    return inventario_servicio.listar_stock_bajo(db)


@router.get("/movimientos", response_model=list[MovimientoSalida])
def movimientos(
    db: SesionBD,
    usuario: UsuarioConsultaMovimientos,
    id_producto: int | None = None,
    limite: int = LIMITE_MOVIMIENTOS_DEFECTO,
):
    return inventario_servicio.listar_movimientos(db, id_producto, limite)


@router.post("/ajuste", response_model=MovimientoSalida, status_code=status.HTTP_201_CREATED)
def ajustar(datos: AjusteCrear, db: SesionBD, usuario: UsuarioAjustaInventario):
    """Ajuste manual de stock (daño, pérdida, conteo físico...). La observación es obligatoria."""
    return inventario_servicio.ajustar(db, datos, usuario)