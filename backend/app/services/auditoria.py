from datetime import date

from sqlalchemy.orm import Session

from app.core.constantes import LIMITE_AUDITORIA_MAXIMO
from app.core.excepciones import ErrorNegocio
from app.models.auditoria import Auditoria
from app.repositories.auditoria import auditoria_repositorio


class AuditoriaServicio:

    def registrar(
        self,
        db: Session,
        id_usuario: int | None,
        accion: str,
        modulo: str,
        descripcion: str | None = None,
    ) -> None:
        """
        Agrega un registro de auditoría a la sesión. El commit lo hace quien llama, así el
        registro queda en la misma transacción que la operación auditada.
        """
        auditoria_repositorio.crear(
            db,
            Auditoria(
                id_usuario=id_usuario,
                accion=accion,
                modulo=modulo,
                descripcion=descripcion[:255] if descripcion else None,
            ),
        )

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
        if desde and hasta and desde > hasta:
            raise ErrorNegocio("La fecha 'desde' no puede ser posterior a 'hasta'")
        limite = max(1, min(limite, LIMITE_AUDITORIA_MAXIMO))
        return auditoria_repositorio.listar(
            db, limite, id_usuario,
            modulo.strip().upper() if modulo else None,    # en la tabla siempre se guardan en mayúsculas
            accion.strip().upper() if accion else None,
            desde, hasta,
        )


auditoria_servicio = AuditoriaServicio()
