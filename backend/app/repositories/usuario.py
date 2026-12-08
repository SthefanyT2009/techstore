from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.usuario import Usuario


class UsuarioRepositorio:

    def listar(self, db: Session) -> list[Usuario]:
        consulta = select(Usuario).order_by(Usuario.apellidos, Usuario.nombres)
        return list(db.scalars(consulta).all())

    def obtener_por_id(self, db: Session, usuario_id: int) -> Usuario | None:
        return db.get(Usuario, usuario_id)

    def obtener_por_nombre_usuario(self, db: Session, nombre_usuario: str) -> Usuario | None:
        return db.scalar(select(Usuario).where(Usuario.usuario == nombre_usuario))

    # ---- Unicidad. Con excluir_id se ignora el propio registro (al editar) ----

    def existe_nombre_usuario(self, db: Session, nombre_usuario: str, excluir_id: int | None = None) -> bool:
        return self._existe(db, Usuario.usuario, nombre_usuario, excluir_id)

    def existe_correo(self, db: Session, correo: str, excluir_id: int | None = None) -> bool:
        return self._existe(db, Usuario.correo, correo, excluir_id)

    def existe_cedula(self, db: Session, cedula: str, excluir_id: int | None = None) -> bool:
        return self._existe(db, Usuario.cedula, cedula, excluir_id)

    def _existe(self, db: Session, columna, valor, excluir_id: int | None) -> bool:
        consulta = select(Usuario.id_usuario).where(columna == valor)
        if excluir_id is not None:
            consulta = consulta.where(Usuario.id_usuario != excluir_id)
        return db.scalar(consulta.limit(1)) is not None

    def crear(self, db: Session, usuario: Usuario) -> Usuario:
        db.add(usuario)
        db.flush()
        return usuario

    def actualizar(self, db: Session, usuario: Usuario, cambios: dict) -> Usuario:
        for campo, valor in cambios.items():
            setattr(usuario, campo, valor)
        db.flush()
        return usuario


usuario_repositorio = UsuarioRepositorio()