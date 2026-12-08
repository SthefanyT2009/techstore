"""Consulta de auditoría: solo administrador. Cada operación relevante deja usuario, acción, módulo y fecha/hora."""
from app.core.constantes import ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO, ROL_VENDEDOR
from app.tests.conftest import CONTRASENA, sembrar_cliente, sembrar_producto


def test_auditoria_solo_para_el_administrador(cliente, hacer_login):
    assert cliente.get("/auditoria/").status_code == 401
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    assert cliente.get("/auditoria/", headers=vendedor).status_code == 403
    assert cliente.get("/auditoria/", headers=encargado).status_code == 403
    assert cliente.get("/auditoria/", headers=admin).status_code == 200


def test_el_login_queda_en_auditoria_con_usuario_modulo_y_fecha(cliente, hacer_login):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    filas = cliente.get("/auditoria/", headers=admin, params={"accion": "LOGIN"}).json()
    assert len(filas) == 1
    fila = filas[0]
    assert fila["accion"] == "LOGIN" and fila["modulo"] == "AUTH"
    assert fila["id_usuario"] == 1 and fila["usuario"] == "admin"
    assert fila["fecha_hora"]


def test_login_fallido_se_audita_aunque_el_usuario_no_exista(cliente, hacer_login):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    assert cliente.post("/auth/login", json={"usuario": "admin", "password": "incorrecta"}).status_code == 401
    assert cliente.post("/auth/login", json={"usuario": "fantasma", "password": CONTRASENA}).status_code == 401

    filas = cliente.get("/auditoria/", headers=admin, params={"accion": "login_fallido"}).json()
    assert len(filas) == 2
    de_fantasma = [f for f in filas if f["id_usuario"] is None]
    assert len(de_fantasma) == 1 and de_fantasma[0]["usuario"] is None
    assert any(f["usuario"] == "admin" for f in filas)


def test_las_operaciones_relevantes_dejan_rastro_y_se_filtran(cliente, hacer_login, sesion_factory):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    id_cliente = sembrar_cliente(sesion_factory)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    r = cliente.post("/ventas/", headers=vendedor, json={
        "id_cliente": id_cliente, "items": [{"id_producto": id_producto, "cantidad": 1}],
    })
    assert r.status_code == 201
    cliente.post(f"/ventas/{r.json()['id_venta']}/anular", headers=admin)

    ventas = cliente.get("/auditoria/", headers=admin, params={"modulo": "ventas"}).json()
    assert sorted((f["accion"], f["usuario"]) for f in ventas) == [("ANULAR", "admin"), ("CREAR", "vende")]

    del_vendedor = cliente.get("/auditoria/", headers=admin, params={"id_usuario": 2}).json()
    assert {f["accion"] for f in del_vendedor} == {"LOGIN", "CREAR"}


def test_auditoria_orden_limite_y_validaciones(cliente, hacer_login):
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    for _ in range(3):
        cliente.post("/auth/login", json={"usuario": "admin", "password": CONTRASENA})

    filas = cliente.get("/auditoria/", headers=admin).json()
    assert len(filas) == 4
    ids = [f["id_auditoria"] for f in filas]
    assert ids == sorted(ids, reverse=True)      # más recientes primero
    assert len(cliente.get("/auditoria/", headers=admin, params={"limite": 2}).json()) == 2

    assert cliente.get("/auditoria/", headers=admin, params={"limite": 0}).status_code == 422
    assert cliente.get("/auditoria/", headers=admin, params={"limite": 501}).status_code == 422
    r = cliente.get("/auditoria/", headers=admin, params={"desde": "2026-02-01", "hasta": "2026-01-01"})
    assert r.status_code == 400
    assert cliente.get("/auditoria/", headers=admin, params={"desde": "2999-01-01"}).json() == []