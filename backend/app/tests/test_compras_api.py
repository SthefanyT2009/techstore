from decimal import Decimal

from app.core.constantes import ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO, ROL_VENDEDOR
from app.tests.conftest import (
    movimientos_bd,
    sembrar_cliente,
    sembrar_producto,
    sembrar_proveedor,
    stock_bd,
)


def datos_compra(id_proveedor, id_producto, cantidad=5, costo="900000"):
    return {"id_proveedor": id_proveedor, "items": [{"id_producto": id_producto, "cantidad": cantidad, "costo_unitario": costo}]}


def test_encargado_registra_compra_y_suma_stock(cliente, hacer_login, sesion_factory):
    h = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=10)

    r = cliente.post("/compras/", headers=h, json=datos_compra(id_proveedor, id_producto))
    assert r.status_code == 201, r.text
    compra = r.json()
    assert compra["estado"] == "REGISTRADA" and compra["id_usuario"] == 3
    assert Decimal(compra["total"]) == Decimal("4500000")
    assert Decimal(compra["detalles"][0]["subtotal"]) == Decimal("4500000")
    assert stock_bd(sesion_factory, id_producto) == 15
    assert movimientos_bd(sesion_factory, id_producto) == [("ENTRADA", "COMPRA", "REGISTRADO")]


def test_vendedor_no_puede_comprar_ni_consultar(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_producto = sembrar_producto(sesion_factory)
    assert cliente.post("/compras/", headers=h, json=datos_compra(id_proveedor, id_producto)).status_code == 403
    assert cliente.get("/compras/", headers=h).status_code == 403
    assert cliente.get("/compras/").status_code == 401


def test_admin_consulta_compras_pero_no_las_registra(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    assert cliente.get("/compras/", headers=admin).status_code == 200
    assert cliente.post("/compras/", headers=admin, json=datos_compra(id_proveedor, id_producto)).status_code == 403
    assert stock_bd(sesion_factory, id_producto) == 10


def test_compra_rechaza_proveedor_o_producto_invalido_sin_tocar_el_stock(cliente, hacer_login, sesion_factory):
    h = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    proveedor_ok = sembrar_proveedor(sesion_factory, "800200")
    proveedor_off = sembrar_proveedor(sesion_factory, "800201", estado=0)
    producto_ok = sembrar_producto(sesion_factory, codigo="OK", stock=10)
    producto_off = sembrar_producto(sesion_factory, codigo="OFF", stock=10, estado=0)

    assert cliente.post("/compras/", headers=h, json=datos_compra(proveedor_off, producto_ok)).status_code == 400
    assert cliente.post("/compras/", headers=h, json=datos_compra(999, producto_ok)).status_code == 400
    assert cliente.post("/compras/", headers=h, json=datos_compra(proveedor_ok, producto_off)).status_code == 400
    assert cliente.post("/compras/", headers=h, json=datos_compra(proveedor_ok, 999)).status_code == 400
    assert stock_bd(sesion_factory, producto_ok) == 10
    assert cliente.get("/compras/", headers=h).json() == []


def test_compra_valida_el_cuerpo(cliente, hacer_login, sesion_factory):
    h = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_producto = sembrar_producto(sesion_factory)
    assert cliente.post("/compras/", headers=h, json={"id_proveedor": id_proveedor, "items": []}).status_code == 422
    assert cliente.post("/compras/", headers=h, json=datos_compra(id_proveedor, id_producto, cantidad=0)).status_code == 422
    repetido = {"id_proveedor": id_proveedor, "items": [
        {"id_producto": id_producto, "cantidad": 1, "costo_unitario": "100"},
        {"id_producto": id_producto, "cantidad": 2, "costo_unitario": "100"},
    ]}
    assert cliente.post("/compras/", headers=h, json=repetido).status_code == 422


def test_listar_y_obtener_compras(cliente, hacer_login, sesion_factory):
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)   # el admin consulta lo que registró el encargado
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_producto = sembrar_producto(sesion_factory)
    id_compra = cliente.post("/compras/", headers=encargado, json=datos_compra(id_proveedor, id_producto)).json()["id_compra"]

    assert len(cliente.get("/compras/", headers=h).json()) == 1
    assert len(cliente.get("/compras/", headers=h, params={"estado": "REGISTRADA"}).json()) == 1
    assert cliente.get("/compras/", headers=h, params={"estado": "ANULADA"}).json() == []
    assert cliente.get("/compras/", headers=h, params={"desde": "2999-01-01"}).json() == []
    assert cliente.get(f"/compras/{id_compra}", headers=h).json()["id_compra"] == id_compra
    assert cliente.get("/compras/999", headers=h).status_code == 404


def test_admin_anula_compra_y_resta_el_stock(cliente, hacer_login, sesion_factory):
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    id_compra = cliente.post("/compras/", headers=encargado, json=datos_compra(id_proveedor, id_producto)).json()["id_compra"]

    r = cliente.post(f"/compras/{id_compra}/anular", headers=h)
    assert r.status_code == 200 and r.json()["estado"] == "ANULADA"
    assert stock_bd(sesion_factory, id_producto) == 10
    # el historial no se borra: el movimiento original queda ANULADO y se suma el de reversa
    assert movimientos_bd(sesion_factory, id_producto) == [
        ("ENTRADA", "COMPRA", "ANULADO"),
        ("SALIDA", "ANULACION_COMPRA", "REGISTRADO"),
    ]


def test_no_se_anula_dos_veces_ni_sin_ser_admin(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    id_compra = cliente.post("/compras/", headers=encargado, json=datos_compra(id_proveedor, id_producto)).json()["id_compra"]

    assert cliente.post(f"/compras/{id_compra}/anular", headers=encargado).status_code == 403
    assert cliente.post(f"/compras/{id_compra}/anular", headers=admin).status_code == 200
    assert cliente.post(f"/compras/{id_compra}/anular", headers=admin).status_code == 409
    assert stock_bd(sesion_factory, id_producto) == 10   # la segunda anulación no restó otra vez
    assert cliente.post("/compras/999/anular", headers=admin).status_code == 404


def test_no_se_puede_anular_una_compra_cuyo_stock_ya_se_vendio(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_proveedor = sembrar_proveedor(sesion_factory)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=0)

    id_compra = cliente.post("/compras/", headers=encargado, json=datos_compra(id_proveedor, id_producto, cantidad=5)).json()["id_compra"]
    venta = cliente.post("/ventas/", headers=vendedor, json={"id_cliente": id_cliente, "items": [{"id_producto": id_producto, "cantidad": 4}]})
    assert venta.status_code == 201 and stock_bd(sesion_factory, id_producto) == 1

    r = cliente.post(f"/compras/{id_compra}/anular", headers=h)
    assert r.status_code == 400 and "Stock insuficiente" in r.json()["detail"]
    assert cliente.get(f"/compras/{id_compra}", headers=h).json()["estado"] == "REGISTRADA"
    assert stock_bd(sesion_factory, id_producto) == 1