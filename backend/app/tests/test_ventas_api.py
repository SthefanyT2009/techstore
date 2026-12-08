from decimal import Decimal

from app.core.constantes import ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO, ROL_VENDEDOR
from app.tests.conftest import movimientos_bd, sembrar_cliente, sembrar_producto, stock_bd


def datos_venta(id_cliente, id_producto, cantidad=2, descuento=None):
    cuerpo = {"id_cliente": id_cliente, "items": [{"id_producto": id_producto, "cantidad": cantidad}]}
    if descuento is not None:
        cuerpo["descuento"] = descuento
    return cuerpo


def test_vendedor_registra_venta_con_iva_y_descuenta_stock(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, precio_venta=1_500_000, stock=10)

    r = cliente.post("/ventas/", headers=h, json=datos_venta(id_cliente, id_producto, cantidad=2))
    assert r.status_code == 201, r.text
    venta = r.json()
    assert venta["estado"] == "REGISTRADA" and venta["id_usuario"] == 2
    assert Decimal(venta["subtotal"]) == Decimal("3000000")
    assert Decimal(venta["impuesto"]) == Decimal("570000")      # 19 %
    assert Decimal(venta["total"]) == Decimal("3570000")
    assert Decimal(venta["detalles"][0]["precio_unitario"]) == Decimal("1500000")
    assert Decimal(venta["detalles"][0]["subtotal"]) == Decimal("3000000")
    assert stock_bd(sesion_factory, id_producto) == 8
    assert movimientos_bd(sesion_factory, id_producto) == [("SALIDA", "VENTA", "REGISTRADO")]


def test_el_descuento_se_aplica_antes_del_iva(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, precio_venta=1_500_000)
    r = cliente.post("/ventas/", headers=h, json=datos_venta(id_cliente, id_producto, descuento="100000"))
    assert r.status_code == 201
    assert Decimal(r.json()["impuesto"]) == Decimal("551000")   # (3.000.000 - 100.000) * 19 %
    assert Decimal(r.json()["total"]) == Decimal("3451000")


def test_el_precio_lo_pone_el_backend_no_el_cliente(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, precio_venta=1_500_000)
    cuerpo = datos_venta(id_cliente, id_producto, cantidad=1)
    cuerpo["items"][0]["precio_unitario"] = "1"   # campo ajeno al schema: se ignora
    r = cliente.post("/ventas/", headers=h, json=cuerpo)
    assert r.status_code == 201
    assert Decimal(r.json()["subtotal"]) == Decimal("1500000")


def test_stock_insuficiente_rechaza_toda_la_venta(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    abundante = sembrar_producto(sesion_factory, codigo="A", stock=10)
    escaso = sembrar_producto(sesion_factory, codigo="B", stock=1)
    r = cliente.post("/ventas/", headers=h, json={"id_cliente": id_cliente, "items": [
        {"id_producto": abundante, "cantidad": 2},
        {"id_producto": escaso, "cantidad": 5},
    ]})
    assert r.status_code == 400 and "Stock insuficiente" in r.json()["detail"]
    # transacción única: ni el producto que sí alcanzaba se descontó, ni quedó la venta
    assert stock_bd(sesion_factory, abundante) == 10
    assert stock_bd(sesion_factory, escaso) == 1
    assert movimientos_bd(sesion_factory, abundante) == []
    assert cliente.get("/ventas/", headers=h).json() == []


def test_venta_rechaza_cliente_producto_o_descuento_invalido(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory, "1", "Activo")
    cliente_off = sembrar_cliente(sesion_factory, "2", "Inactivo", estado=0)
    id_producto = sembrar_producto(sesion_factory, codigo="OK", stock=10)
    producto_off = sembrar_producto(sesion_factory, codigo="OFF", stock=10, estado=0)

    assert cliente.post("/ventas/", headers=h, json=datos_venta(cliente_off, id_producto)).status_code == 400
    assert cliente.post("/ventas/", headers=h, json=datos_venta(999, id_producto)).status_code == 400
    assert cliente.post("/ventas/", headers=h, json=datos_venta(id_cliente, producto_off)).status_code == 400
    assert cliente.post("/ventas/", headers=h, json=datos_venta(id_cliente, 999)).status_code == 400
    r = cliente.post("/ventas/", headers=h, json=datos_venta(id_cliente, id_producto, cantidad=1, descuento="999999999"))
    assert r.status_code == 400 and "descuento" in r.json()["detail"]
    assert stock_bd(sesion_factory, id_producto) == 10


def test_venta_valida_el_cuerpo(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory)
    assert cliente.post("/ventas/", headers=h, json={"id_cliente": id_cliente, "items": []}).status_code == 422
    assert cliente.post("/ventas/", headers=h, json=datos_venta(id_cliente, id_producto, cantidad=0)).status_code == 422
    assert cliente.post("/ventas/", headers=h, json=datos_venta(id_cliente, id_producto, descuento="-5")).status_code == 422
    repetido = {"id_cliente": id_cliente, "items": [
        {"id_producto": id_producto, "cantidad": 1},
        {"id_producto": id_producto, "cantidad": 1},
    ]}
    assert cliente.post("/ventas/", headers=h, json=repetido).status_code == 422


def test_roles_en_ventas(cliente, hacer_login, sesion_factory):
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory)
    assert cliente.get("/ventas/").status_code == 401
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    assert cliente.get("/ventas/", headers=encargado).status_code == 403
    assert cliente.post("/ventas/", headers=encargado, json=datos_venta(id_cliente, id_producto)).status_code == 403
    # el admin consulta ventas, pero no las registra: eso es del vendedor
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    assert cliente.get("/ventas/", headers=admin).status_code == 200
    assert cliente.post("/ventas/", headers=admin, json=datos_venta(id_cliente, id_producto)).status_code == 403
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    assert cliente.post("/ventas/", headers=vendedor, json=datos_venta(id_cliente, id_producto)).status_code == 201


def test_vendedor_solo_ve_sus_ventas_y_el_admin_ve_todas(cliente, hacer_login, sesion_factory):
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=20)
    ana = hacer_login("ana", ROL_VENDEDOR, id_=2)
    luis = hacer_login("luis", ROL_VENDEDOR, id_=3)
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)

    id_venta = cliente.post("/ventas/", headers=ana, json=datos_venta(id_cliente, id_producto)).json()["id_venta"]

    assert len(cliente.get("/ventas/", headers=ana).json()) == 1
    assert cliente.get("/ventas/", headers=luis).json() == []
    assert len(cliente.get("/ventas/", headers=admin).json()) == 1

    assert cliente.get(f"/ventas/{id_venta}", headers=ana).status_code == 200
    assert cliente.get(f"/ventas/{id_venta}", headers=luis).status_code == 403
    assert cliente.get(f"/ventas/{id_venta}", headers=admin).status_code == 200
    assert cliente.get("/ventas/999", headers=admin).status_code == 404


def test_filtros_de_listado_de_ventas(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=20)
    id_venta = cliente.post("/ventas/", headers=vendedor, json=datos_venta(id_cliente, id_producto)).json()["id_venta"]
    cliente.post(f"/ventas/{id_venta}/anular", headers=admin)
    cliente.post("/ventas/", headers=vendedor, json=datos_venta(id_cliente, id_producto))

    assert len(cliente.get("/ventas/", headers=admin).json()) == 2
    assert len(cliente.get("/ventas/", headers=admin, params={"estado": "ANULADA"}).json()) == 1
    assert len(cliente.get("/ventas/", headers=admin, params={"estado": "REGISTRADA"}).json()) == 1
    assert cliente.get("/ventas/", headers=admin, params={"desde": "2999-01-01"}).json() == []
    assert cliente.get("/ventas/", headers=admin, params={"hasta": "2000-01-01"}).json() == []


def test_admin_anula_venta_y_devuelve_el_stock(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    id_venta = cliente.post("/ventas/", headers=vendedor, json=datos_venta(id_cliente, id_producto, cantidad=3)).json()["id_venta"]
    assert stock_bd(sesion_factory, id_producto) == 7

    r = cliente.post(f"/ventas/{id_venta}/anular", headers=admin)
    assert r.status_code == 200 and r.json()["estado"] == "ANULADA"
    assert stock_bd(sesion_factory, id_producto) == 10
    assert movimientos_bd(sesion_factory, id_producto) == [
        ("SALIDA", "VENTA", "ANULADO"),
        ("ENTRADA", "ANULACION_VENTA", "REGISTRADO"),
    ]


def test_no_se_anula_dos_veces_ni_sin_ser_admin(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    id_venta = cliente.post("/ventas/", headers=vendedor, json=datos_venta(id_cliente, id_producto)).json()["id_venta"]

    assert cliente.post(f"/ventas/{id_venta}/anular", headers=vendedor).status_code == 403
    assert cliente.post(f"/ventas/{id_venta}/anular", headers=admin).status_code == 200
    assert cliente.post(f"/ventas/{id_venta}/anular", headers=admin).status_code == 409
    assert stock_bd(sesion_factory, id_producto) == 10   # no se devolvió dos veces
    assert cliente.post("/ventas/999/anular", headers=admin).status_code == 404