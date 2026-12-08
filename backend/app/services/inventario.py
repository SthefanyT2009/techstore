from sqlalchemy.orm import Session

from app.core.constantes import (
    ACTIVO,
    ENTRADA,
    LIMITE_MOVIMIENTOS_MAXIMO,
    MOTIVO_AJUSTE,
)
from app.core.excepciones import ErrorNegocio, NoEncontrado
from app.models.movimiento_inventario import MovimientoInventario
from app.models.producto import Producto
from app.models.usuario import Usuario
from app.repositories.inventario import inventario_repositorio
from app.repositories.producto import producto_repositorio
from app.schemas.inventario import AjusteCrear
from app.services.auditoria import auditoria_servicio


class InventarioServicio:
    """
    Todo lo que mueve o consulta el stock. Ventas, compras, productos y ajustes pasan por
    aplicar_movimiento: así el stock nunca cambia sin dejar su movimiento registrado.
    """

    # ---- Consultas ----

    def listar_stock_bajo(self, db: Session) -> list[dict]:
        return inventario_repositorio.listar_stock_bajo(db)

    def listar_movimientos(self, db: Session, id_producto: int | None, limite: int) -> list[MovimientoInventario]:
        limite = max(1, min(limite, LIMITE_MOVIMIENTOS_MAXIMO))
        return inventario_repositorio.listar_movimientos(db, id_producto, limite)

    # ---- Ajuste manual ----

    def ajustar(self, db: Session, datos: AjusteCrear, usuario: Usuario) -> MovimientoInventario:
        """Ajuste manual de stock (daño, pérdida, conteo físico...). La observación es obligatoria."""
        productos = self.bloquear_productos(db, [datos.id_producto])
        producto = productos.get(datos.id_producto)
        if producto is None:
            raise NoEncontrado("Producto no encontrado")

        try:
            movimiento = self.aplicar_movimiento(
                db, producto, datos.tipo, datos.cantidad, MOTIVO_AJUSTE, usuario.id_usuario,
                observacion=datos.observacion,
            )
            auditoria_servicio.registrar(
                db, usuario.id_usuario, "AJUSTE", "INVENTARIO",
                f"{datos.tipo} de {datos.cantidad} en producto {producto.codigo}",
            )
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(movimiento)
        return movimiento

    # ---- Piezas compartidas por ventas, compras y productos ----

    def bloquear_productos(self, db: Session, ids: list[int]) -> dict[int, Producto]:
        """Bloquea las filas (FOR UPDATE) para que dos operaciones a la vez no se pisen el stock."""
        return producto_repositorio.obtener_por_ids_bloqueando(db, ids)

    def bloquear_productos_activos(self, db: Session, ids: list[int]) -> dict[int, Producto]:
        """Igual, pero además exige que cada producto exista y esté activo (para vender o comprar)."""
        productos = self.bloquear_productos(db, ids)
        for id_producto in ids:
            producto = productos.get(id_producto)
            if producto is None or producto.estado != ACTIVO:
                raise ErrorNegocio(f"El producto {id_producto} no existe o está inactivo")
        return productos

    def aplicar_movimiento(
        self,
        db: Session,
        producto: Producto,
        tipo: str,               # ENTRADA | SALIDA
        cantidad: int,
        motivo: str,             # COMPRA | VENTA | AJUSTE | ANULACION_COMPRA | ANULACION_VENTA
        id_usuario: int,
        id_compra: int | None = None,
        id_venta: int | None = None,
        observacion: str | None = None,
    ) -> MovimientoInventario:
        """Cambia el stock y deja el movimiento registrado. Nunca deja stock negativo (RN01/RN02)."""
        nuevo_stock = producto.stock + cantidad if tipo == ENTRADA else producto.stock - cantidad
        if nuevo_stock < 0:
            raise ErrorNegocio(
                f"Stock insuficiente de '{producto.nombre}' "
                f"(disponible: {producto.stock}, solicitado: {cantidad})"
            )
        producto.stock = nuevo_stock
        return inventario_repositorio.crear_movimiento(
            db,
            MovimientoInventario(
                id_producto=producto.id_producto,
                tipo=tipo,
                cantidad=cantidad,
                motivo=motivo,
                id_usuario=id_usuario,
                id_compra=id_compra,
                id_venta=id_venta,
                observacion=observacion,
            ),
        )


inventario_servicio = InventarioServicio()