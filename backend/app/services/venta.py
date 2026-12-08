from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.orm import Session

from app.core.config import configuracion
from app.core.constantes import (
    ACTIVO,
    ANULADA,
    CENTAVOS,
    ENTRADA,
    MOTIVO_ANULACION_VENTA,
    MOTIVO_VENTA,
    ROL_ADMINISTRADOR,
    SALIDA,
)
from app.core.excepciones import ErrorNegocio, EstadoInvalido, NoEncontrado, SinPermiso
from app.models.usuario import Usuario
from app.models.venta import DetalleVenta, Venta
from app.repositories.cliente import cliente_repositorio
from app.repositories.inventario import inventario_repositorio
from app.repositories.venta import venta_repositorio
from app.schemas.venta import VentaCrear
from app.services.auditoria import auditoria_servicio
from app.services.inventario import inventario_servicio


class VentaServicio:
    """
    Ventas. El administrador ve y consulta todas; el vendedor solo las suyas.
    Anular es exclusivo del administrador (lo controla el endpoint con requiere_roles).
    """

    def listar(
        self,
        db: Session,
        usuario: Usuario,
        desde: date | None = None,
        hasta: date | None = None,
        estado: str | None = None,
    ) -> list[Venta]:
        id_usuario = None if usuario.rol == ROL_ADMINISTRADOR else usuario.id_usuario
        return venta_repositorio.listar(db, desde, hasta, estado, id_usuario)

    def obtener_por_id(self, db: Session, id_venta: int, usuario: Usuario) -> Venta:
        venta = self._obtener(db, id_venta)
        if usuario.rol != ROL_ADMINISTRADOR and venta.id_usuario != usuario.id_usuario:
            raise SinPermiso("No tienes permiso para ver esa venta")
        return venta

    def crear(self, db: Session, datos: VentaCrear, usuario: Usuario) -> Venta:
        """
        Registra la venta COMPLETA en una sola transacción: encabezado + detalle + descuento
        de stock + movimientos + auditoría. Si algo falla, no se guarda nada.
        """
        cliente = cliente_repositorio.obtener_por_id(db, datos.id_cliente)
        if cliente is None or cliente.estado != ACTIVO:
            raise ErrorNegocio("El cliente no existe o está inactivo")

        try:
            productos = inventario_servicio.bloquear_productos_activos(
                db, [item.id_producto for item in datos.items]
            )

            subtotal = sum(
                (productos[i.id_producto].precio_venta * i.cantidad for i in datos.items), Decimal("0")
            )
            if datos.descuento > subtotal:
                raise ErrorNegocio("El descuento no puede superar el subtotal")

            base = subtotal - datos.descuento
            impuesto = (base * configuracion.IVA_PORCENTAJE / 100).quantize(CENTAVOS, rounding=ROUND_HALF_UP)

            venta = venta_repositorio.crear(
                db,
                Venta(
                    id_cliente=datos.id_cliente,
                    id_usuario=usuario.id_usuario,
                    subtotal=subtotal,
                    descuento=datos.descuento,
                    impuesto=impuesto,
                    total=base + impuesto,
                    detalles=[
                        DetalleVenta(
                            id_producto=item.id_producto,
                            cantidad=item.cantidad,
                            precio_unitario=productos[item.id_producto].precio_venta,
                        )
                        for item in datos.items
                    ],
                ),
            )
            for item in datos.items:
                # RN01: aquí se valida el stock; si no alcanza lanza el error y se revierte todo
                inventario_servicio.aplicar_movimiento(
                    db, productos[item.id_producto], SALIDA, item.cantidad, MOTIVO_VENTA,
                    usuario.id_usuario, id_venta=venta.id_venta,
                )
            auditoria_servicio.registrar(
                db, usuario.id_usuario, "CREAR", "VENTAS", f"Venta #{venta.id_venta} total {venta.total}"
            )
            id_venta = venta.id_venta
            db.commit()
        except Exception:
            db.rollback()
            raise
        return self._obtener(db, id_venta)

    def anular(self, db: Session, id_venta: int, usuario: Usuario) -> Venta:
        """Anula la venta y devuelve el stock (RN06/RN09). No se borra nada."""
        try:
            # La venta se bloquea antes de leer su estado: dos anulaciones a la vez
            # ya no pueden pasar ambas la validación y devolver el stock dos veces.
            venta = venta_repositorio.obtener_por_id(db, id_venta, bloquear=True)
            if venta is None:
                raise NoEncontrado("Venta no encontrada")
            if venta.estado == ANULADA:
                raise EstadoInvalido("La venta ya está anulada")

            productos = inventario_servicio.bloquear_productos(db, [d.id_producto for d in venta.detalles])
            for detalle in venta.detalles:
                inventario_servicio.aplicar_movimiento(
                    db, productos[detalle.id_producto], ENTRADA, detalle.cantidad, MOTIVO_ANULACION_VENTA,
                    usuario.id_usuario, id_venta=venta.id_venta,
                    observacion=f"Anulación de la venta #{venta.id_venta}",
                )
            inventario_repositorio.anular_movimientos_de_venta(db, venta.id_venta, MOTIVO_VENTA)
            venta.estado = ANULADA
            auditoria_servicio.registrar(db, usuario.id_usuario, "ANULAR", "VENTAS", f"Venta #{venta.id_venta} anulada")
            db.commit()
        except Exception:
            db.rollback()
            raise
        return self._obtener(db, id_venta)

    def _obtener(self, db: Session, id_venta: int) -> Venta:
        venta = venta_repositorio.obtener_por_id(db, id_venta)
        if venta is None:
            raise NoEncontrado("Venta no encontrada")
        return venta


venta_servicio = VentaServicio()