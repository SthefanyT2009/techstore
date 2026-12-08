from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.compra import Compra


class CompraRepositorio:

    def listar(
        self,
        db: Session,
        desde: date | None = None,
        hasta: date | None = None,
        estado: str | None = None,
    ) -> list[Compra]:
        # selectinload trae todos los detalles en una sola consulta (evita una por compra)
        consulta = select(Compra).options(selectinload(Compra.detalles)).order_by(
            Compra.fecha.desc(), Compra.id_compra.desc()
        )
        if desde:
            consulta = consulta.where(Compra.fecha >= datetime.combine(desde, time.min))
        if hasta:  # "hasta" incluye todo ese día
            consulta = consulta.where(Compra.fecha < datetime.combine(hasta + timedelta(days=1), time.min))
        if estado:
            consulta = consulta.where(Compra.estado == estado)
        return list(db.scalars(consulta).all())

    def obtener_por_id(self, db: Session, compra_id: int, bloquear: bool = False) -> Compra | None:
        """
        Con bloquear=True la compra queda bloqueada (SELECT ... FOR UPDATE) hasta el commit:
        así dos anulaciones a la vez no devuelven el stock dos veces. populate_existing
        relee el estado real aunque la compra ya estuviera en la sesión.
        """
        consulta = (
            select(Compra)
            .options(selectinload(Compra.detalles))
            .where(Compra.id_compra == compra_id)
            .execution_options(populate_existing=True)
        )
        if bloquear:
            consulta = consulta.with_for_update()
        return db.scalar(consulta)

    def crear(self, db: Session, compra: Compra) -> Compra:
        """Guarda la compra junto con sus detalles (vienen en compra.detalles)."""
        db.add(compra)
        db.flush()
        return compra


compra_repositorio = CompraRepositorio()