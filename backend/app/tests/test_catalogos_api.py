"""Categorías, proveedores y clientes: permisos por rol, duplicados y edición."""
from app.core.constantes import (
    ROL_ADMINISTRADOR,
    ROL_ENCARGADO_INVENTARIO,
    ROL_VENDEDOR,
)
from app.tests.conftest import sembrar_categoria, sembrar_cliente, sembrar_proveedor


# ---------------- Categorías ----------------

def test_categorias_cualquiera_ve_pero_solo_admin_escribe(cliente, hacer_login):
    assert cliente.get("/categorias/").status_code == 401
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    for h in (vendedor, encargado):
        assert cliente.get("/categorias/", headers=h).status_code == 200
        assert cliente.post("/categorias/", headers=h, json={"nombre": "Audio"}).status_code == 403
    assert cliente.post("/categorias/", headers=admin, json={"nombre": "Audio"}).status_code == 201


def test_categoria_crear_duplicada_y_actualizar(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.post("/categorias/", headers=h, json={"nombre": "Audio", "descripcion": "Parlantes"})
    assert r.status_code == 201 and r.json()["estado"] == 1
    id_categoria = r.json()["id_categoria"]

    assert cliente.post("/categorias/", headers=h, json={"nombre": "Audio"}).status_code == 409
    r = cliente.put(f"/categorias/{id_categoria}", headers=h, json={"descripcion": "Audio y video"})
    assert r.status_code == 200 and r.json()["descripcion"] == "Audio y video"
    assert cliente.put("/categorias/999", headers=h, json={"nombre": "X"}).status_code == 404


def test_categoria_inactiva_no_sale_en_el_listado_por_defecto(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_categoria = sembrar_categoria(sesion_factory, "Vieja")
    cliente.put(f"/categorias/{id_categoria}", headers=h, json={"estado": 0})
    assert cliente.get("/categorias/", headers=h).json() == []
    assert len(cliente.get("/categorias/", headers=h, params={"solo_activas": False}).json()) == 1


def test_categoria_no_puede_tomar_el_nombre_de_otra(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    sembrar_categoria(sesion_factory, "Audio")
    otra = sembrar_categoria(sesion_factory, "Video")
    assert cliente.put(f"/categorias/{otra}", headers=h, json={"nombre": "Audio"}).status_code == 409


# ---------------- Proveedores ----------------

def test_proveedores_consultan_admin_y_encargado_pero_solo_admin_gestiona(cliente, hacer_login):
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    assert cliente.get("/proveedores/", headers=vendedor).status_code == 403
    assert cliente.post("/proveedores/", headers=vendedor, json={"nit": "800300", "nombre": "X"}).status_code == 403

    # el encargado los necesita para comprar: puede consultarlos, no gestionarlos
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    assert cliente.get("/proveedores/", headers=encargado).status_code == 200
    assert cliente.post("/proveedores/", headers=encargado, json={"nit": "800300", "nombre": "X"}).status_code == 403
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_proveedor = cliente.post("/proveedores/", headers=admin, json={"nit": "800300", "nombre": "X"}).json()["id_proveedor"]
    assert cliente.get(f"/proveedores/{id_proveedor}", headers=encargado).status_code == 200
    assert cliente.put(f"/proveedores/{id_proveedor}", headers=encargado, json={"nombre": "Y"}).status_code == 403


def test_proveedor_crear_duplicado_validar_y_actualizar(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.post("/proveedores/", headers=h, json={"nit": "800300", "nombre": "TecnoMayor", "correo": "ventas@tecno.co"})
    assert r.status_code == 201
    id_proveedor = r.json()["id_proveedor"]

    assert cliente.post("/proveedores/", headers=h, json={"nit": "800300", "nombre": "Otro"}).status_code == 409
    assert cliente.post("/proveedores/", headers=h, json={"nit": "800301", "nombre": "Z", "correo": "no-es-correo"}).status_code == 422

    r = cliente.put(f"/proveedores/{id_proveedor}", headers=h, json={"telefono": "3001234567"})
    assert r.status_code == 200 and r.json()["telefono"] == "3001234567"
    assert cliente.get(f"/proveedores/{id_proveedor}", headers=h).json()["nombre"] == "TecnoMayor"
    assert cliente.get("/proveedores/999", headers=h).status_code == 404


def test_proveedor_inactivo_solo_aparece_si_se_pide(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    sembrar_proveedor(sesion_factory, "800400", "Inactivo", estado=0)
    assert cliente.get("/proveedores/", headers=h).json() == []
    assert len(cliente.get("/proveedores/", headers=h, params={"solo_activos": False}).json()) == 1


# ---------------- Clientes ----------------

def test_clientes_consultan_admin_y_vendedor_pero_solo_admin_gestiona(cliente, hacer_login):
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    assert cliente.get("/clientes/", headers=encargado).status_code == 403
    assert cliente.post("/clientes/", headers=encargado, json={"documento": "123456", "nombre": "X"}).status_code == 403

    # el vendedor consulta clientes para vender, pero no los crea ni los edita
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    assert cliente.get("/clientes/", headers=vendedor).status_code == 200
    assert cliente.post("/clientes/", headers=vendedor, json={"documento": "123456", "nombre": "X"}).status_code == 403
    admin = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.post("/clientes/", headers=admin, json={"documento": "123456", "nombre": "X"})
    assert r.status_code == 201
    id_cliente = r.json()["id_cliente"]
    assert cliente.get(f"/clientes/{id_cliente}", headers=vendedor).status_code == 200
    assert cliente.put(f"/clientes/{id_cliente}", headers=vendedor, json={"nombre": "Y"}).status_code == 403


def test_cliente_crear_duplicado_buscar_y_actualizar(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.post("/clientes/", headers=h, json={"documento": "900100", "nombre": "María Gómez", "telefono": "3000000000"})
    assert r.status_code == 201
    id_cliente = r.json()["id_cliente"]

    assert cliente.post("/clientes/", headers=h, json={"documento": "900100", "nombre": "Otra"}).status_code == 409
    assert len(cliente.get("/clientes/", headers=h, params={"buscar": "Mar"}).json()) == 1
    assert cliente.get("/clientes/", headers=h, params={"buscar": "zzz"}).json() == []

    # un null explícito borra los campos opcionales, pero no el nombre
    r = cliente.put(f"/clientes/{id_cliente}", headers=h, json={"telefono": None, "nombre": None})
    assert r.status_code == 200
    assert r.json()["telefono"] is None and r.json()["nombre"] == "María Gómez"
    assert cliente.get("/clientes/999", headers=h).status_code == 404


def test_cliente_inactivo_solo_aparece_si_se_pide(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    sembrar_cliente(sesion_factory, "555555", "Inactivo", estado=0)
    assert cliente.get("/clientes/", headers=h).json() == []
    assert len(cliente.get("/clientes/", headers=h, params={"solo_activos": False}).json()) == 1