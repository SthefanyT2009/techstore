from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.excepciones import Duplicado, NoEncontrado
from app.models.categoria import Categoria
from app.models.usuario import Usuario
from app.repositories.categoria import categoria_repositorio
from app.schemas.categoria import CategoriaActualizar, CategoriaCrear
from app.services.auditoria import auditoria_servicio

MENSAJE_DUPLICADO = "Ya existe una categoría con ese nombre"
CAMPOS_NULEABLES = {"descripcion"}   # el resto (nombre, estado) no admite null


class CategoriaServicio:

    def listar(self, db: Session, solo_activas: bool = True) -> list[Categoria]:
        return categoria_repositorio.listar(db, solo_activas)

    def obtener_por_id(self, db: Session, id_categoria: int) -> Categoria:
        categoria = categoria_repositorio.obtener_por_id(db, id_categoria)
        if categoria is None:
            raise NoEncontrado("Categoría no encontrada")
        return categoria

    def crear(self, db: Session, datos: CategoriaCrear, usuario: Usuario) -> Categoria:
        if categoria_repositorio.existe_nombre(db, datos.nombre):
            raise Duplicado(MENSAJE_DUPLICADO)
        try:
            categoria = categoria_repositorio.crear(db, Categoria(**datos.model_dump()))
            auditoria_servicio.registrar(db, usuario.id_usuario, "CREAR", "CATEGORIAS", f"Categoría creada: {categoria.nombre}")
            db.commit()
        except IntegrityError:
            db.rollback()
            raise Duplicado(MENSAJE_DUPLICADO)
        except Exception:
            db.rollback()
            raise
        db.refresh(categoria)
        return categoria

    def actualizar(self, db: Session, id_categoria: int, datos: CategoriaActualizar, usuario: Usuario) -> Categoria:
        categoria = self.obtener_por_id(db, id_categoria)
        cambios = {
            c: v for c, v in datos.model_dump(exclude_unset=True).items()
            if v is not None or c in CAMPOS_NULEABLES
        }
        if "nombre" in cambios and categoria_repositorio.existe_nombre(db, cambios["nombre"], excluir_id=id_categoria):
            raise Duplicado(MENSAJE_DUPLICADO)
        try:
            categoria_repositorio.actualizar(db, categoria, cambios)
            auditoria_servicio.registrar(db, usuario.id_usuario, "ACTUALIZAR", "CATEGORIAS", f"Categoría actualizada: {categoria.nombre}")
            db.commit()
        except IntegrityError:
            db.rollback()
            raise Duplicado(MENSAJE_DUPLICADO)
        except Exception:
            db.rollback()
            raise
        db.refresh(categoria)
        return categoria


categoria_servicio = CategoriaServicio()