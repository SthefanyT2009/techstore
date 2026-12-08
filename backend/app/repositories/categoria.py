from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.constantes import ACTIVO
from app.models.categoria import Categoria


class CategoriaRepositorio:

    def listar(self, db: Session, solo_activas: bool = True) -> list[Categoria]:
        consulta = select(Categoria).order_by(Categoria.nombre)
        if solo_activas:
            consulta = consulta.where(Categoria.estado == ACTIVO)
        return list(db.scalars(consulta).all())

    def obtener_por_id(self, db: Session, categoria_id: int) -> Categoria | None:
        return db.get(Categoria, categoria_id)

    def existe_nombre(self, db: Session, nombre: str, excluir_id: int | None = None) -> bool:
        consulta = select(Categoria.id_categoria).where(Categoria.nombre == nombre)
        if excluir_id is not None:
            consulta = consulta.where(Categoria.id_categoria != excluir_id)
        return db.scalar(consulta.limit(1)) is not None

    def crear(self, db: Session, categoria: Categoria) -> Categoria:
        db.add(categoria)
        db.flush()
        return categoria

    def actualizar(self, db: Session, categoria: Categoria, cambios: dict) -> Categoria:
        for campo, valor in cambios.items():
            setattr(categoria, campo, valor)
        db.flush()
        return categoria


categoria_repositorio = CategoriaRepositorio()