from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.excepciones import Duplicado, NoEncontrado
from app.models.proveedor import Proveedor
from app.models.usuario import Usuario
from app.repositories.proveedor import proveedor_repositorio
from app.schemas.proveedor import ProveedorActualizar, ProveedorCrear
from app.services.auditoria import auditoria_servicio

MENSAJE_DUPLICADO = "Ya existe un proveedor con ese NIT"
CAMPOS_NULEABLES = {"contacto", "telefono", "correo"}   # nombre y estado no admiten null


class ProveedorServicio:

    def listar(self, db: Session, solo_activos: bool = True) -> list[Proveedor]:
        return proveedor_repositorio.listar(db, solo_activos)

    def obtener_por_id(self, db: Session, id_proveedor: int) -> Proveedor:
        proveedor = proveedor_repositorio.obtener_por_id(db, id_proveedor)
        if proveedor is None:
            raise NoEncontrado("Proveedor no encontrado")
        return proveedor

    def crear(self, db: Session, datos: ProveedorCrear, usuario: Usuario) -> Proveedor:
        if proveedor_repositorio.existe_nit(db, datos.nit):
            raise Duplicado(MENSAJE_DUPLICADO)
        try:
            proveedor = proveedor_repositorio.crear(db, Proveedor(**datos.model_dump()))
            auditoria_servicio.registrar(db, usuario.id_usuario, "CREAR", "PROVEEDORES", f"Proveedor creado: {proveedor.nit}")
            db.commit()
        except IntegrityError:
            db.rollback()
            raise Duplicado(MENSAJE_DUPLICADO)
        except Exception:
            db.rollback()
            raise
        db.refresh(proveedor)
        return proveedor

    def actualizar(self, db: Session, id_proveedor: int, datos: ProveedorActualizar, usuario: Usuario) -> Proveedor:
        proveedor = self.obtener_por_id(db, id_proveedor)
        cambios = {
            c: v for c, v in datos.model_dump(exclude_unset=True).items()
            if v is not None or c in CAMPOS_NULEABLES
        }
        try:
            proveedor_repositorio.actualizar(db, proveedor, cambios)
            auditoria_servicio.registrar(db, usuario.id_usuario, "ACTUALIZAR", "PROVEEDORES", f"Proveedor actualizado: {proveedor.nit}")
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(proveedor)
        return proveedor


proveedor_servicio = ProveedorServicio()