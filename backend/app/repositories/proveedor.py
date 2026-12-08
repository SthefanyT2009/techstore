from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constantes import ACTIVO
from app.models.proveedor import Proveedor


class ProveedorRepositorio:

    def listar(self, db: Session, solo_activos: bool = True) -> list[Proveedor]:
        consulta = select(Proveedor).order_by(Proveedor.nombre)
        if solo_activos:
            consulta = consulta.where(Proveedor.estado == ACTIVO)
        return list(db.scalars(consulta).all())

    def obtener_por_id(self, db: Session, proveedor_id: int) -> Proveedor | None:
        return db.get(Proveedor, proveedor_id)

    def existe_nit(self, db: Session, nit: str) -> bool:
        consulta = select(Proveedor.id_proveedor).where(Proveedor.nit == nit).limit(1)
        return db.scalar(consulta) is not None

    def crear(self, db: Session, proveedor: Proveedor) -> Proveedor:
        db.add(proveedor)
        db.flush()
        return proveedor

    def actualizar(self, db: Session, proveedor: Proveedor, cambios: dict) -> Proveedor:
        for campo, valor in cambios.items():
            setattr(proveedor, campo, valor)
        db.flush()
        return proveedor


proveedor_repositorio = ProveedorRepositorio()