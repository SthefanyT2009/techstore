from datetime import date

from sqlalchemy.orm import Session

from app.core.excepciones import ErrorNegocio
from app.repositories.reporte import reporte_repositorio


class ReporteServicio:
    """Reportes del administrador. Solo leen datos; no modifican nada."""

    def ventas_por_dia(self, db: Session, desde: date | None, hasta: date | None) -> list[dict]:
        self._validar_rango(desde, hasta)
        return reporte_repositorio.ventas_por_dia(db, desde, hasta)

    def productos_mas_vendidos(self, db: Session, desde: date | None, hasta: date | None, limite: int) -> list[dict]:
        self._validar_rango(desde, hasta)
        return reporte_repositorio.productos_mas_vendidos(db, desde, hasta, limite)

    def ventas_por_vendedor(self, db: Session, desde: date | None, hasta: date | None) -> list[dict]:
        self._validar_rango(desde, hasta)
        return reporte_repositorio.ventas_por_vendedor(db, desde, hasta)

    def compras_por_proveedor(self, db: Session, desde: date | None, hasta: date | None) -> list[dict]:
        self._validar_rango(desde, hasta)
        return reporte_repositorio.compras_por_proveedor(db, desde, hasta)

    def resumen_inventario(self, db: Session) -> dict:
        return reporte_repositorio.resumen_inventario(db)

    def _validar_rango(self, desde: date | None, hasta: date | None) -> None:
        if desde and hasta and desde > hasta:
            raise ErrorNegocio("La fecha 'desde' no puede ser posterior a 'hasta'")


reporte_servicio = ReporteServicio()
