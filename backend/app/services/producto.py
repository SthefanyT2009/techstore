from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.constantes import ACTIVO, ENTRADA, INACTIVO, MOTIVO_AJUSTE
from app.core.excepciones import Duplicado, ErrorNegocio, NoEncontrado
from app.models.producto import Producto
from app.models.usuario import Usuario
from app.repositories.categoria import categoria_repositorio
from app.repositories.producto import producto_repositorio
from app.schemas.producto import ProductoActualizar, ProductoCrear
from app.services.auditoria import auditoria_servicio
from app.services.inventario import inventario_servicio

MENSAJE_DUPLICADO_CODIGO = "Ya existe un producto con ese código"
MENSAJE_DUPLICADO_NOMBRE = "Ya existe un producto con ese nombre"
CAMPOS_NULEABLES = {"descripcion"}   # el resto no admite null


class ProductoServicio:

    def listar(
        self,
        db: Session,
        buscar: str | None = None,
        id_categoria: int | None = None,
        solo_activos: bool = True,
    ) -> list[Producto]:
        return producto_repositorio.listar(db, buscar, id_categoria, solo_activos)

    def obtener_por_id(self, db: Session, id_producto: int) -> Producto:
        producto = producto_repositorio.obtener_por_id(db, id_producto)
        if producto is None:
            raise NoEncontrado("Producto no encontrado")
        return producto

    def crear(self, db: Session, datos: ProductoCrear, usuario: Usuario) -> Producto:
        self._validar_categoria(db, datos.id_categoria)
        if producto_repositorio.existe_codigo(db, datos.codigo):
            raise Duplicado(MENSAJE_DUPLICADO_CODIGO)
        if self._existe_nombre(db, datos.nombre):
            raise Duplicado(MENSAJE_DUPLICADO_NOMBRE)

        campos = datos.model_dump()
        campos["nombre"] = campos["nombre"].strip()
        stock_inicial = campos.pop("stock")
        try:
            producto = producto_repositorio.crear(db, Producto(**campos, stock=0))
            if stock_inicial > 0:   # el stock siempre entra por un movimiento: queda la trazabilidad
                inventario_servicio.aplicar_movimiento(
                    db, producto, ENTRADA, stock_inicial, MOTIVO_AJUSTE, usuario.id_usuario,
                    observacion="Stock inicial",
                )
            auditoria_servicio.registrar(db, usuario.id_usuario, "CREAR", "PRODUCTOS", f"Producto creado: {producto.codigo}")
            db.commit()
        except IntegrityError:
            db.rollback()
            raise Duplicado(MENSAJE_DUPLICADO_CODIGO)   # el código es el único campo con restricción unique
        except Exception:
            db.rollback()
            raise
        db.refresh(producto)
        return producto

    def actualizar(self, db: Session, id_producto: int, datos: ProductoActualizar, usuario: Usuario) -> Producto:
        producto = self.obtener_por_id(db, id_producto)
        cambios = {
            c: v for c, v in datos.model_dump(exclude_unset=True).items()
            if v is not None or c in CAMPOS_NULEABLES
        }
        if "id_categoria" in cambios:   # antes una categoría inexistente daba error 500
            self._validar_categoria(db, cambios["id_categoria"])
        if "nombre" in cambios:
            cambios["nombre"] = cambios["nombre"].strip()
            if self._existe_nombre(db, cambios["nombre"], excluir_id=id_producto):
                raise Duplicado(MENSAJE_DUPLICADO_NOMBRE)

        try:
            producto_repositorio.actualizar(db, producto, cambios)
            auditoria_servicio.registrar(db, usuario.id_usuario, "ACTUALIZAR", "PRODUCTOS", f"Producto actualizado: {producto.codigo}")
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(producto)
        return producto

    def inhabilitar(self, db: Session, id_producto: int, usuario: Usuario) -> None:
        """Borrado lógico (estado = 0): no se elimina el registro."""
        producto = self.obtener_por_id(db, id_producto)
        try:
            producto_repositorio.actualizar(db, producto, {"estado": INACTIVO})
            auditoria_servicio.registrar(db, usuario.id_usuario, "INHABILITAR", "PRODUCTOS", f"Producto inhabilitado: {producto.codigo}")
            db.commit()
        except Exception:
            db.rollback()
            raise

    def _existe_nombre(self, db: Session, nombre: str, excluir_id: int | None = None) -> bool:
        """Compara sin mayúsculas ni espacios sobrantes e incluye los productos inhabilitados."""
        consulta = select(Producto.id_producto).where(
            func.lower(func.trim(Producto.nombre)) == nombre.strip().lower()
        )
        if excluir_id is not None:
            consulta = consulta.where(Producto.id_producto != excluir_id)
        return db.scalar(consulta.limit(1)) is not None

    def _validar_categoria(self, db: Session, id_categoria: int) -> None:
        categoria = categoria_repositorio.obtener_por_id(db, id_categoria)
        if categoria is None or categoria.estado != ACTIVO:
            raise ErrorNegocio("La categoría no existe o está inactiva")


producto_servicio = ProductoServicio()