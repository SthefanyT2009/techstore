"""
Fixtures compartidas. Las pruebas usan SQLite en memoria, NO la base MySQL real.
Ejecutar desde la carpeta backend:   pytest
"""
import os

# Deben fijarse antes de importar la app (config.py los lee al importarse)
os.environ.setdefault("SECRET_KEY", "clave-solo-para-pruebas-0123456789")
os.environ["IVA_PORCENTAJE"] = "19"   # los cálculos de los tests asumen 19 %

from decimal import Decimal  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, select  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

import app.models  # noqa: E402,F401  (registra las tablas)
from app.core.security import hashear_password  # noqa: E402
from app.database.base import Base  # noqa: E402
from app.database.connection import obtener_sesion  # noqa: E402
from app.main import app  # noqa: E402
from app.models.categoria import Categoria  # noqa: E402
from app.models.cliente import Cliente  # noqa: E402
from app.models.movimiento_inventario import MovimientoInventario  # noqa: E402
from app.models.producto import Producto  # noqa: E402
from app.models.proveedor import Proveedor  # noqa: E402
from app.models.usuario import Usuario  # noqa: E402

CONTRASENA = "Clave1234"

# En MySQL esta vista viene del script SQL. SQLite no la tiene, así que se emula aquí
# para poder probar GET /inventario/stock-bajo.
VISTA_STOCK_BAJO = """
CREATE VIEW v_productos_stock_bajo AS
SELECT p.id_producto, p.codigo, p.nombre, c.nombre AS categoria, p.stock, p.stock_minimo
FROM productos p
JOIN categorias c ON c.id_categoria = p.id_categoria
WHERE p.estado = 1 AND p.stock <= p.stock_minimo
"""


@pytest.fixture()
def sesion_factory():
    motor = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(motor)
    with motor.begin() as conexion:
        conexion.exec_driver_sql(VISTA_STOCK_BAJO)
    yield sessionmaker(bind=motor, autoflush=False)
    motor.dispose()


@pytest.fixture()
def cliente(sesion_factory):
    """Cliente HTTP de pruebas (no confundir con el modelo Cliente de TechStore)."""

    def _sesion():
        with sesion_factory() as s:
            yield s

    app.dependency_overrides[obtener_sesion] = _sesion
    yield TestClient(app)
    app.dependency_overrides.clear()


def crear_usuario_bd(sesion_factory, nombre, rol, estado=1, id_=1):
    with sesion_factory() as s:
        s.add(Usuario(
            id_usuario=id_, nombres="Nombre", apellidos=nombre.capitalize(),
            cedula=str(10_000_000 + id_), correo=f"{nombre}@techstore.co", usuario=nombre,
            password_hash=hashear_password(CONTRASENA), rol=rol, estado=estado,
        ))
        s.commit()


@pytest.fixture()
def hacer_login(cliente, sesion_factory):
    """hacer_login('admin', 'ADMINISTRADOR', 1) crea el usuario, inicia sesión y devuelve los headers."""

    def _login(nombre: str, rol: str, id_: int = 1):
        crear_usuario_bd(sesion_factory, nombre, rol, id_=id_)
        r = cliente.post("/auth/login", json={"usuario": nombre, "password": CONTRASENA})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    return _login


# ---- Datos de apoyo: se insertan directo en la base y devuelven el id ----

def sembrar_categoria(sesion_factory, nombre="Portátiles", estado=1) -> int:
    with sesion_factory() as s:
        categoria = Categoria(nombre=nombre, estado=estado)
        s.add(categoria)
        s.commit()
        return categoria.id_categoria


def sembrar_producto(
    sesion_factory, codigo="P-001", nombre="Laptop", precio_compra=1_000_000,
    precio_venta=1_500_000, stock=10, stock_minimo=2, estado=1, id_categoria=None,
) -> int:
    if id_categoria is None:
        id_categoria = sembrar_categoria(sesion_factory, nombre=f"Categoría {codigo}")
    with sesion_factory() as s:
        producto = Producto(
            codigo=codigo, nombre=nombre, precio_compra=Decimal(precio_compra),
            precio_venta=Decimal(precio_venta), stock=stock, stock_minimo=stock_minimo,
            id_categoria=id_categoria, estado=estado,
        )
        s.add(producto)
        s.commit()
        return producto.id_producto


def sembrar_cliente(sesion_factory, documento="900100", nombre="Cliente Uno", estado=1) -> int:
    with sesion_factory() as s:
        registro = Cliente(documento=documento, nombre=nombre, estado=estado)
        s.add(registro)
        s.commit()
        return registro.id_cliente


def sembrar_proveedor(sesion_factory, nit="800200", nombre="Proveedor Uno", estado=1) -> int:
    with sesion_factory() as s:
        registro = Proveedor(nit=nit, nombre=nombre, estado=estado)
        s.add(registro)
        s.commit()
        return registro.id_proveedor


# ---- Lecturas directas de la base, para comprobar el efecto real de cada endpoint ----

def stock_bd(sesion_factory, id_producto) -> int:
    with sesion_factory() as s:
        return s.scalar(select(Producto.stock).where(Producto.id_producto == id_producto))


def movimientos_bd(sesion_factory, id_producto) -> list[tuple[str, str, str]]:
    """Lista de (tipo, motivo, estado) del producto, en orden de creación."""
    with sesion_factory() as s:
        filas = s.execute(
            select(MovimientoInventario.tipo, MovimientoInventario.motivo, MovimientoInventario.estado)
            .where(MovimientoInventario.id_producto == id_producto)
            .order_by(MovimientoInventario.id_movimiento)
        ).all()
        return [tuple(f) for f in filas]