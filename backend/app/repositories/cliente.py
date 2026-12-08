from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.constantes import ACTIVO
from app.models.cliente import Cliente


class ClienteRepositorio:

    def listar(self, db: Session, buscar: str | None = None, solo_activos: bool = True) -> list[Cliente]:
        consulta = select(Cliente).order_by(Cliente.nombre)
        if solo_activos:
            consulta = consulta.where(Cliente.estado == ACTIVO)
        if buscar:
            patron = f"%{buscar}%"
            consulta = consulta.where(or_(Cliente.nombre.like(patron), Cliente.documento.like(patron)))
        return list(db.scalars(consulta).all())

    def obtener_por_id(self, db: Session, cliente_id: int) -> Cliente | None:
        return db.get(Cliente, cliente_id)

    def existe_documento(self, db: Session, documento: str) -> bool:
        consulta = select(Cliente.id_cliente).where(Cliente.documento == documento).limit(1)
        return db.scalar(consulta) is not None

    def crear(self, db: Session, cliente: Cliente) -> Cliente:
        db.add(cliente)
        db.flush()
        return cliente

    def actualizar(self, db: Session, cliente: Cliente, cambios: dict) -> Cliente:
        for campo, valor in cambios.items():
            setattr(cliente, campo, valor)
        db.flush()
        return cliente


cliente_repositorio = ClienteRepositorio()