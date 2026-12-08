"""Reportes: solo administrador; cuentan únicamente ventas y compras REGISTRADAS (no anuladas)."""
from decimal import Decimal

import pytest

from app.core.constantes import ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO, ROL_VENDEDOR
from app.tests.conftest import sembrar_cliente, sembrar_producto, sembrar_proveedor

RUTAS = [
    "/reportes/ventas-por-fecha",
    "/reportes/productos-mas-vendidos",
    "/reportes/ventas-por-vendedor",
    "/reportes/compras-por-proveedor",
    "/reportes/inventario",
]


@pytest.mark.parametrize("ruta", RUTAS)
def test_reportes_solo_para_el_administrador(cliente, hacer_login, ruta):
    assert cliente.get(ruta).status_code == 401
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    assert cliente.get(ruta, headers=vendedor).status_code == 403
    assert cliente.get(ruta, headers=encargado).status_code == 403
    assert cliente.get(ruta, headers=admin).status_code == 200


def test_reportes_de_ventas_no_cuentan_las_anuladas(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, codigo="LAP-1", nombre="Laptop", precio_venta=1_500_000, stock=10)

    def vender(cantidad):
        r = cliente.post("/ventas/", headers=vendedor, json={
            "id_cliente": id_cliente, "items": [{"id_producto": id_producto, "cantidad": cantidad}],
        })
        assert r.status_code == 201, r.text
        return r.json()["id_venta"]

    vender(2)                                   # 3.000.000 + 19 % = 3.570.000
    anulada = vender(1)
    assert cliente.post(f"/ventas/{anulada}/anular", headers=admin).status_code == 200

    por_dia = cliente.get("/reportes/ventas-por-fecha", headers=admin).json()
    assert len(por_dia) == 1
    assert por_dia[0]["num_ventas"] == 1
    assert Decimal(str(por_dia[0]["subtotal"])) == Decimal("3000000")
    assert Decimal(str(por_dia[0]["impuesto"])) == Decimal("570000")
    assert Decimal(str(por_dia[0]["total"])) == Decimal("3570000")

    top = cliente.get("/reportes/productos-mas-vendidos", headers=admin).json()
    assert len(top) == 1
    assert top[0]["codigo"] == "LAP-1" and top[0]["unidades_vendidas"] == 2
    assert Decimal(str(top[0]["ingresos"])) == Decimal("3000000")

    por_vendedor = cliente.get("/reportes/ventas-por-vendedor", headers=admin).json()
    assert len(por_vendedor) == 1
    assert por_vendedor[0]["vendedor"] == "vende" and por_vendedor[0]["num_ventas"] == 1
    assert Decimal(str(por_vendedor[0]["total"])) == Decimal("3570000")


def test_reporte_de_compras_por_proveedor_no_cuenta_las_anuladas(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_proveedor = sembrar_proveedor(sesion_factory, "800200", "TecnoMayor")
    id_producto = sembrar_producto(sesion_factory, stock=10)

    def comprar(cantidad):
        r = cliente.post("/compras/", headers=encargado, json={
            "id_proveedor": id_proveedor,
            "items": [{"id_producto": id_producto, "cantidad": cantidad, "costo_unitario": "900000"}],
        })
        assert r.status_code == 201, r.text
        return r.json()["id_compra"]

    comprar(5)                                  # 4.500.000
    anulada = comprar(2)
    assert cliente.post(f"/compras/{anulada}/anular", headers=admin).status_code == 200

    filas = cliente.get("/reportes/compras-por-proveedor", headers=admin).json()
    assert len(filas) == 1
    assert filas[0]["proveedor"] == "TecnoMayor" and filas[0]["num_compras"] == 1
    assert Decimal(str(filas[0]["total"])) == Decimal("4500000")


def test_resumen_de_inventario_solo_cuenta_productos_activos(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    sembrar_producto(sesion_factory, codigo="A", precio_compra=1_000_000, precio_venta=1_500_000, stock=10, stock_minimo=2)
    sembrar_producto(sesion_factory, codigo="B", precio_compra=100, precio_venta=200, stock=1, stock_minimo=5)
    sembrar_producto(sesion_factory, codigo="OFF", precio_compra=999, precio_venta=999, stock=100, stock_minimo=0, estado=0)

    r = cliente.get("/reportes/inventario", headers=admin)
    assert r.status_code == 200
    datos = r.json()
    assert datos["total_productos"] == 2
    assert datos["unidades_en_stock"] == 11
    assert Decimal(str(datos["valor_a_costo"])) == Decimal("10000100")
    assert Decimal(str(datos["valor_a_precio_venta"])) == Decimal("15000200")
    assert datos["productos_stock_bajo"] == 1


def test_reporte_con_base_vacia_devuelve_ceros_y_listas_vacias(cliente, hacer_login):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    assert cliente.get("/reportes/ventas-por-fecha", headers=admin).json() == []
    assert cliente.get("/reportes/productos-mas-vendidos", headers=admin).json() == []
    datos = cliente.get("/reportes/inventario", headers=admin).json()
    assert datos["total_productos"] == 0 and datos["unidades_en_stock"] == 0
    assert Decimal(str(datos["valor_a_costo"])) == 0


def test_reportes_validan_fechas_y_limite(cliente, hacer_login):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.get("/reportes/ventas-por-fecha", headers=admin, params={"desde": "2026-02-01", "hasta": "2026-01-01"})
    assert r.status_code == 400
    assert cliente.get("/reportes/productos-mas-vendidos", headers=admin, params={"limite": 0}).status_code == 422
    assert cliente.get("/reportes/productos-mas-vendidos", headers=admin, params={"limite": 101}).status_code == 422
    assert cliente.get("/reportes/ventas-por-fecha", headers=admin, params={"desde": "2999-01-01"}).json() == []