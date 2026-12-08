from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core.constantes import (
    ACTIVO,
    ANULADA,
    ENTRADA,
    MOTIVO_ANULACION_COMPRA,
    MOTIVO_COMPRA,
    SALIDA,
)
from app.core.excepciones import ErrorNegocio, EstadoInvalido, NoEncontrado
from app.models.compra import Compra, DetalleCompra
from app.models.usuario import Usuario
from app.repositories.compra import compra_repositorio
from app.repositories.inventario import inventario_repositorio
from app.repositories.proveedor import proveedor_repositorio
from app.schemas.compra import CompraCrear
from app.services.auditoria import auditoria_servicio
from app.services.inventario import inventario_servicio


class CompraServicio:

    def listar(
        self,
        db: Session,
        desde: date | None = None,
        hasta: date | None = None,
        estado: str | None = None,
    ) -> list[Compra]:
        return compra_repositorio.listar(db, desde, hasta, estado)

    def obtener_por_id(self, db: Session, id_compra: int) -> Compra:
        compra = compra_repositorio.obtener_por_id(db, id_compra)
        if compra is None:
            raise NoEncontrado("Compra no encontrada")
        return compra

    def crear(self, db: Session, datos: CompraCrear, usuario: Usuario) -> Compra:
        """Registra la compra y SUMA el stock de cada producto, todo en una transacción."""
        proveedor = proveedor_repositorio.obtener_por_id(db, datos.id_proveedor)
        if proveedor is None or proveedor.estado != ACTIVO:
            raise ErrorNegocio("El proveedor no existe o está inactivo")

        try:
            productos = inventario_servicio.bloquear_productos_activos(
                db, [item.id_producto for item in datos.items]
            )
            total = sum((item.costo_unitario * item.cantidad for item in datos.items), Decimal("0"))

            compra = compra_repositorio.crear(
                db,
                Compra(
                    id_proveedor=datos.id_proveedor,
                    id_usuario=usuario.id_usuario,
                    total=total,
                    detalles=[
                        DetalleCompra(
                            id_producto=item.id_producto,
                            cantidad=item.cantidad,
                            costo_unitario=item.costo_unitario,
                        )
                        for item in datos.items
                    ],
                ),
            )
            for item in datos.items:
                inventario_servicio.aplicar_movimiento(
                    db, productos[item.id_producto], ENTRADA, item.cantidad, MOTIVO_COMPRA,
                    usuario.id_usuario, id_compra=compra.id_compra,
                )
            auditoria_servicio.registrar(
                db, usuario.id_usuario, "CREAR", "COMPRAS", f"Compra #{compra.id_compra} total {compra.total}"
            )
            id_compra = compra.id_compra
            db.commit()
        except Exception:
            db.rollback()
            raise
        return self.obtener_por_id(db, id_compra)

    def anular(self, db: Session, id_compra: int, usuario: Usuario) -> Compra:
        """Anula la compra y RESTA el stock. Si ya se vendió parte, el stock no alcanza y se rechaza."""
        try:
            # La compra se bloquea antes de leer su estado: dos anulaciones a la vez
            # ya no pueden pasar ambas la validación y restar el stock dos veces.
            compra = compra_repositorio.obtener_por_id(db, id_compra, bloquear=True)
            if compra is None:
                raise NoEncontrado("Compra no encontrada")
            if compra.estado == ANULADA:
                raise EstadoInvalido("La compra ya está anulada")

            productos = inventario_servicio.bloquear_productos(db, [d.id_producto for d in compra.detalles])
            for detalle in compra.detalles:
                inventario_servicio.aplicar_movimiento(
                    db, productos[detalle.id_producto], SALIDA, detalle.cantidad, MOTIVO_ANULACION_COMPRA,
                    usuario.id_usuario, id_compra=compra.id_compra,
                    observacion=f"Anulación de la compra #{compra.id_compra}",
                )
            inventario_repositorio.anular_movimientos_de_compra(db, compra.id_compra, MOTIVO_COMPRA)
            compra.estado = ANULADA
            auditoria_servicio.registrar(db, usuario.id_usuario, "ANULAR", "COMPRAS", f"Compra #{compra.id_compra} anulada")
            db.commit()
        except Exception:
            db.rollback()
            raise
        return self.obtener_por_id(db, id_compra)


compra_servicio = CompraServicio()