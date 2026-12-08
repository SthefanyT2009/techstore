from app.core.constantes import ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO, ROL_VENDEDOR
from app.tests.conftest import movimientos_bd, sembrar_categoria, sembrar_producto, stock_bd


def payload(id_categoria, **extra):
    base = {
        "codigo": "LAP-001", "nombre": "Laptop Pro", "descripcion": "14 pulgadas",
        "precio_compra": "1000000", "precio_venta": "1500000", "stock_minimo": 2,
        "id_categoria": id_categoria, "stock": 5,
    }
    return {**base, **extra}


def test_productos_ver_cualquiera_escribir_solo_admin(cliente, hacer_login, sesion_factory):
    assert cliente.get("/productos/").status_code == 401
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_categoria = sembrar_categoria(sesion_factory)
    for h in (vendedor, encargado):
        assert cliente.get("/productos/", headers=h).status_code == 200
        assert cliente.post("/productos/", headers=h, json=payload(id_categoria)).status_code == 403


def test_crear_con_stock_inicial_deja_movimiento(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_categoria = sembrar_categoria(sesion_factory)
    r = cliente.post("/productos/", headers=h, json=payload(id_categoria))
    assert r.status_code == 201, r.text
    assert r.json()["stock"] == 5 and r.json()["estado"] == 1
    id_producto = r.json()["id_producto"]
    assert stock_bd(sesion_factory, id_producto) == 5
    assert movimientos_bd(sesion_factory, id_producto) == [("ENTRADA", "AJUSTE", "REGISTRADO")]


def test_crear_sin_stock_no_genera_movimiento(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_categoria = sembrar_categoria(sesion_factory)
    r = cliente.post("/productos/", headers=h, json=payload(id_categoria, stock=0))
    assert r.status_code == 201
    assert movimientos_bd(sesion_factory, r.json()["id_producto"]) == []


def test_crear_rechaza_codigo_repetido_categoria_invalida_y_stock_negativo(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_categoria = sembrar_categoria(sesion_factory)
    assert cliente.post("/productos/", headers=h, json=payload(id_categoria)).status_code == 201
    assert cliente.post("/productos/", headers=h, json=payload(id_categoria)).status_code == 409
    assert cliente.post("/productos/", headers=h, json=payload(999, codigo="X-1")).status_code == 400
    assert cliente.post("/productos/", headers=h, json=payload(id_categoria, codigo="X-2", stock=-1)).status_code == 422


def test_crear_en_categoria_inactiva_es_400(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_categoria = sembrar_categoria(sesion_factory, "Vieja", estado=0)
    assert cliente.post("/productos/", headers=h, json=payload(id_categoria)).status_code == 400


def test_listar_filtra_por_texto_categoria_y_estado(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    cat_a = sembrar_categoria(sesion_factory, "A")
    cat_b = sembrar_categoria(sesion_factory, "B")
    sembrar_producto(sesion_factory, codigo="LAP-1", nombre="Laptop", id_categoria=cat_a)
    sembrar_producto(sesion_factory, codigo="MOU-1", nombre="Mouse", id_categoria=cat_b)
    sembrar_producto(sesion_factory, codigo="OLD-1", nombre="Viejo", id_categoria=cat_b, estado=0)

    assert len(cliente.get("/productos/", headers=h).json()) == 2   # el inactivo no sale
    assert len(cliente.get("/productos/", headers=h, params={"solo_activos": False}).json()) == 3
    assert [p["codigo"] for p in cliente.get("/productos/", headers=h, params={"buscar": "mou"}).json()] == ["MOU-1"]
    assert [p["codigo"] for p in cliente.get("/productos/", headers=h, params={"id_categoria": cat_a}).json()] == ["LAP-1"]


def test_obtener_y_actualizar_producto(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_producto = sembrar_producto(sesion_factory)
    assert cliente.get(f"/productos/{id_producto}", headers=h).json()["codigo"] == "P-001"
    assert cliente.get("/productos/999", headers=h).status_code == 404

    r = cliente.put(f"/productos/{id_producto}", headers=h, json={"precio_venta": "1600000", "descripcion": None})
    assert r.status_code == 200
    assert r.json()["precio_venta"] in ("1600000.00", "1600000")
    assert r.json()["descripcion"] is None
    assert cliente.put("/productos/999", headers=h, json={"nombre": "X"}).status_code == 404


def test_actualizar_no_permite_categoria_inexistente_ni_tocar_el_stock(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_producto = sembrar_producto(sesion_factory, stock=10)
    assert cliente.put(f"/productos/{id_producto}", headers=h, json={"id_categoria": 999}).status_code == 400
    # el stock solo cambia por movimientos: el campo no existe en el schema de actualización
    cliente.put(f"/productos/{id_producto}", headers=h, json={"stock": 999})
    assert stock_bd(sesion_factory, id_producto) == 10


def test_eliminar_es_borrado_logico(cliente, hacer_login, sesion_factory):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    id_producto = sembrar_producto(sesion_factory)
    assert cliente.delete(f"/productos/{id_producto}", headers=h).status_code == 204
    assert cliente.get("/productos/", headers=h).json() == []
    r = cliente.get(f"/productos/{id_producto}", headers=h)
    assert r.status_code == 200 and r.json()["estado"] == 0
    assert cliente.delete("/productos/999", headers=h).status_code == 404


def test_vendedor_y_encargado_no_pueden_eliminar_ni_editar(cliente, hacer_login, sesion_factory):
    vendedor = hacer_login("vende", ROL_VENDEDOR, id_=2)
    encargado = hacer_login("encargado", ROL_ENCARGADO_INVENTARIO, id_=3)
    id_producto = sembrar_producto(sesion_factory)
    for h in (vendedor, encargado):
        assert cliente.put(f"/productos/{id_producto}", headers=h, json={"nombre": "X"}).status_code == 403
        assert cliente.delete(f"/productos/{id_producto}", headers=h).status_code == 403