from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.constantes import ACTIVO
from app.models.producto import Producto


class ProductoRepositorio:

    def listar(
        self,
        db: Session,
        buscar: str | None = None,
        id_categoria: int | None = None,
        solo_activos: bool = True,
    ) -> list[Producto]:
        consulta = select(Producto).order_by(Producto.nombre)
        if solo_activos:
            consulta = consulta.where(Producto.estado == ACTIVO)
        if id_categoria:
            consulta = consulta.where(Producto.id_categoria == id_categoria)
        if buscar:
            patron = f"%{buscar}%"
            consulta = consulta.where(or_(Producto.nombre.like(patron), Producto.codigo.like(patron)))
        return list(db.scalars(consulta).all())

    def obtener_por_id(self, db: Session, producto_id: int) -> Producto | None:
        return db.get(Producto, producto_id)

    def obtener_por_ids_bloqueando(self, db: Session, ids: list[int]) -> dict[int, Producto]:
        """
        SELECT ... FOR UPDATE ordenado por id: dos ventas a la vez no descuentan el mismo
        stock y no hay deadlocks. populate_existing vuelve a leer el stock real aunque el
        producto ya estuviera cargado en la sesión.
        """
        consulta = (
            select(Producto)
            .where(Producto.id_producto.in_(ids))
            .order_by(Producto.id_producto)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return {p.id_producto: p for p in db.scalars(consulta).all()}

    def existe_codigo(self, db: Session, codigo: str) -> bool:
        consulta = select(Producto.id_producto).where(Producto.codigo == codigo).limit(1)
        return db.scalar(consulta) is not None

    def crear(self, db: Session, producto: Producto) -> Producto:
        db.add(producto)
        db.flush()
        return producto

    def actualizar(self, db: Session, producto: Producto, cambios: dict) -> Producto:
        for campo, valor in cambios.items():
            setattr(producto, campo, valor)
        db.flush()
        return producto


producto_repositorio = ProductoRepositorio()