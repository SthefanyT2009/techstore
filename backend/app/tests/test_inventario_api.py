from app.core.constantes import ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO, ROL_VENDEDOR
from app.tests.conftest import movimientos_bd, sembrar_producto, stock_bd


def test_ajuste_de_entrada_suma_stock_y_deja_movimiento(cliente, hacer_login, sesion_factory):
    h = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    r = cliente.post("/inventario/ajuste", headers=h, json={
        "id_producto": id_producto, "tipo": "ENTRADA", "cantidad": 5, "observacion": "Conteo físico",
    })
    assert r.status_code == 201, r.text
    assert r.json()["motivo"] == "AJUSTE" and r.json()["tipo"] == "ENTRADA" and r.json()["cantidad"] == 5
    assert stock_bd(sesion_factory, id_producto) == 15
    assert movimientos_bd(sesion_factory, id_producto) == [("ENTRADA", "AJUSTE", "REGISTRADO")]


def test_ajuste_de_salida_resta_pero_nunca_deja_stock_negativo(cliente, hacer_login, sesion_factory):
    h = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_producto = sembrar_producto(sesion_factory, stock=3)
    ok = cliente.post("/inventario/ajuste", headers=h, json={
        "id_producto": id_producto, "tipo": "SALIDA", "cantidad": 2, "observacion": "Producto dañado",
    })
    assert ok.status_code == 201 and stock_bd(sesion_factory, id_producto) == 1

    r = cliente.post("/inventario/ajuste", headers=h, json={
        "id_producto": id_producto, "tipo": "SALIDA", "cantidad": 5, "observacion": "Pérdida",
    })
    assert r.status_code == 400 and "Stock insuficiente" in r.json()["detail"]
    assert stock_bd(sesion_factory, id_producto) == 1
    assert len(movimientos_bd(sesion_factory, id_producto)) == 1   # el rechazado no deja rastro


def test_ajuste_valida_datos_y_producto(cliente, hacer_login, sesion_factory):
    h = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_producto = sembrar_producto(sesion_factory)
    base = {"id_producto": id_producto, "tipo": "ENTRADA", "cantidad": 1, "observacion": "Motivo válido"}
    assert cliente.post("/inventario/ajuste", headers=h, json={**base, "observacion": "ab"}).status_code == 422
    assert cliente.post("/inventario/ajuste", headers=h, json={**base, "cantidad": 0}).status_code == 422
    assert cliente.post("/inventario/ajuste", headers=h, json={**base, "tipo": "OTRO"}).status_code == 422
    assert cliente.post("/inventario/ajuste", headers=h, json={**base, "id_producto": 999}).status_code == 404


def test_vendedor_no_ajusta_pero_si_ve_movimientos(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_producto = sembrar_producto(sesion_factory)
    ajuste = {"id_producto": id_producto, "tipo": "ENTRADA", "cantidad": 1, "observacion": "Motivo válido"}
    assert cliente.post("/inventario/ajuste", headers=h, json=ajuste).status_code == 403
    assert cliente.get("/inventario/movimientos", headers=h).status_code == 200


def test_admin_consulta_movimientos_pero_no_ajusta(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    ajuste = {"id_producto": id_producto, "tipo": "ENTRADA", "cantidad": 1, "observacion": "Motivo válido"}
    assert cliente.get("/inventario/movimientos", headers=admin).status_code == 200
    assert cliente.post("/inventario/ajuste", headers=admin, json=ajuste).status_code == 403
    assert stock_bd(sesion_factory, id_producto) == 10


def test_movimientos_se_filtran_por_producto_y_limite(cliente, hacer_login, sesion_factory):
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)   # el admin consulta lo que ajustó el encargado
    uno = sembrar_producto(sesion_factory, codigo="P-1")
    dos = sembrar_producto(sesion_factory, codigo="P-2")
    for id_producto in (uno, uno, dos):
        cliente.post("/inventario/ajuste", headers=encargado, json={
            "id_producto": id_producto, "tipo": "ENTRADA", "cantidad": 1, "observacion": "Reposición",
        })
    assert len(cliente.get("/inventario/movimientos", headers=h).json()) == 3
    assert len(cliente.get("/inventario/movimientos", headers=h, params={"id_producto": uno}).json()) == 2
    assert len(cliente.get("/inventario/movimientos", headers=h, params={"limite": 1}).json()) == 1


def test_stock_bajo_lista_solo_productos_en_o_bajo_el_minimo(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)   # cualquier usuario autenticado puede verlo
    sembrar_producto(sesion_factory, codigo="BAJO", nombre="Poco stock", stock=1, stock_minimo=5)
    sembrar_producto(sesion_factory, codigo="OK", nombre="Mucho stock", stock=50, stock_minimo=5)
    sembrar_producto(sesion_factory, codigo="OFF", nombre="Inactivo", stock=0, stock_minimo=5, estado=0)
    r = cliente.get("/inventario/stock-bajo", headers=h)
    assert r.status_code == 200
    assert [p["codigo"] for p in r.json()] == ["BAJO"]
    assert cliente.get("/inventario/stock-bajo").status_code == 401