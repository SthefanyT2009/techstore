from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.venta import Venta


class VentaRepositorio:

    def listar(
        self,
        db: Session,
        desde: date | None = None,
        hasta: date | None = None,
        estado: str | None = None,
        id_usuario: int | None = None,
    ) -> list[Venta]:
        """Con id_usuario solo trae las ventas de ese vendedor."""
        consulta = select(Venta).options(selectinload(Venta.detalles)).order_by(
            Venta.fecha.desc(), Venta.id_venta.desc()
        )
        if id_usuario is not None:
            consulta = consulta.where(Venta.id_usuario == id_usuario)
        if desde:
            consulta = consulta.where(Venta.fecha >= datetime.combine(desde, time.min))
        if hasta:  # "hasta" incluye todo ese día
            consulta = consulta.where(Venta.fecha < datetime.combine(hasta + timedelta(days=1), time.min))
        if estado:
            consulta = consulta.where(Venta.estado == estado)
        return list(db.scalars(consulta).all())

    def obtener_por_id(self, db: Session, venta_id: int, bloquear: bool = False) -> Venta | None:
        """
        Con bloquear=True la venta queda bloqueada (SELECT ... FOR UPDATE) hasta el commit:
        así dos anulaciones a la vez no devuelven el stock dos veces. populate_existing
        relee el estado real aunque la venta ya estuviera en la sesión.
        """
        consulta = (
            select(Venta)
            .options(selectinload(Venta.detalles))
            .where(Venta.id_venta == venta_id)
            .execution_options(populate_existing=True)
        )
        if bloquear:
            consulta = consulta.with_for_update()
        return db.scalar(consulta)

    def crear(self, db: Session, venta: Venta) -> Venta:
        """Guarda la venta junto con sus detalles (vienen en venta.detalles)."""
        db.add(venta)
        db.flush()
        return venta


venta_repositorio = VentaRepositorio()