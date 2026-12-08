from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.auditoria import Auditoria
from app.models.usuario import Usuario


class AuditoriaRepositorio:

    def crear(self, db: Session, registro: Auditoria) -> Auditoria:
        # Solo add (sin flush ni commit): el registro viaja en la misma transacción
        # que la operación auditada y quien llama hace el commit.
        db.add(registro)
        return registro

    def listar(
        self,
        db: Session,
        limite: int,
        id_usuario: int | None = None,
        modulo: str | None = None,
        accion: str | None = None,
        desde: date | None = None,
        hasta: date | None = None,
    ) -> list[dict]:
        """Más recientes primero. Trae también el nombre de usuario (outer join: puede ser NULL)."""
        consulta = (
            select(
                Auditoria.id_auditoria,
                Auditoria.id_usuario,
                Usuario.usuario.label("usuario"),
                Auditoria.accion,
                Auditoria.modulo,
                Auditoria.descripcion,
                Auditoria.fecha_hora,
            )
            .outerjoin(Usuario, Usuario.id_usuario == Auditoria.id_usuario)
            .order_by(Auditoria.fecha_hora.desc(), Auditoria.id_auditoria.desc())
            .limit(limite)
        )
        if id_usuario is not None:
            consulta = consulta.where(Auditoria.id_usuario == id_usuario)
        if modulo:
            consulta = consulta.where(Auditoria.modulo == modulo)
        if accion:
            consulta = consulta.where(Auditoria.accion == accion)
        if desde:
            consulta = consulta.where(Auditoria.fecha_hora >= datetime.combine(desde, time.min))
        if hasta:  # "hasta" incluye todo ese día
            consulta = consulta.where(Auditoria.fecha_hora < datetime.combine(hasta + timedelta(days=1), time.min))
        return [dict(fila) for fila in db.execute(consulta).mappings().all()]


auditoria_repositorio = AuditoriaRepositorio()
