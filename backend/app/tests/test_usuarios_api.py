from app.core.constantes import ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO, ROL_VENDEDOR
from app.tests.conftest import CONTRASENA

NUEVO = {
    "nombres": "Ana", "apellidos": "Pérez", "cedula": "1020304050",
    "correo": "ana@techstore.co", "usuario": "ana", "password": "Segura1234",
    "rol": ROL_VENDEDOR,
}


def test_usuarios_exige_sesion_y_rol_administrador(cliente, hacer_login):
    assert cliente.get("/usuarios/").status_code == 401
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    assert cliente.get("/usuarios/", headers=h).status_code == 403


def test_admin_lista_y_crea_usuario_sin_exponer_password(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.post("/usuarios/", headers=h, json=NUEVO)
    assert r.status_code == 201
    assert r.json()["rol"] == ROL_VENDEDOR
    assert "password" not in r.json() and "password_hash" not in r.json()
    assert len(cliente.get("/usuarios/", headers=h).json()) == 2


def test_usuario_creado_puede_iniciar_sesion(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    cliente.post("/usuarios/", headers=h, json=NUEVO)
    r = cliente.post("/auth/login", json={"usuario": "ana", "password": NUEVO["password"]})
    assert r.status_code == 200


def test_crear_rechaza_duplicados_y_datos_invalidos(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    assert cliente.post("/usuarios/", headers=h, json=NUEVO).status_code == 201
    r = cliente.post("/usuarios/", headers=h, json={**NUEVO, "usuario": "otra", "correo": "otra@techstore.co"})
    assert r.status_code == 409   # misma cédula
    assert cliente.post("/usuarios/", headers=h, json={**NUEVO, "password": "corta"}).status_code == 422
    assert cliente.post("/usuarios/", headers=h, json={**NUEVO, "rol": "SUPERMAN"}).status_code == 422


def test_admin_cambia_rol_estado_y_password_de_otro(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    nuevo = cliente.post("/usuarios/", headers=h, json=NUEVO).json()["id_usuario"]
    r = cliente.put(f"/usuarios/{nuevo}", headers=h, json={"rol": ROL_ENCARGADO_INVENTARIO, "password": "Nueva12345"})
    assert r.status_code == 200 and r.json()["rol"] == ROL_ENCARGADO_INVENTARIO
    assert cliente.post("/auth/login", json={"usuario": "ana", "password": NUEVO["password"]}).status_code == 401
    assert cliente.post("/auth/login", json={"usuario": "ana", "password": "Nueva12345"}).status_code == 200


def test_admin_no_puede_inhabilitarse_ni_quitarse_el_rol(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.put("/usuarios/1", headers=h, json={"estado": 0})
    assert r.status_code == 400 and "a ti mismo" in r.json()["detail"]
    assert cliente.put("/usuarios/1", headers=h, json={"rol": ROL_VENDEDOR}).status_code == 400


def test_actualizar_correo_repetido_o_usuario_inexistente(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    nuevo = cliente.post("/usuarios/", headers=h, json=NUEVO).json()["id_usuario"]
    assert cliente.put(f"/usuarios/{nuevo}", headers=h, json={"correo": "admin@techstore.co"}).status_code == 409
    assert cliente.put("/usuarios/999", headers=h, json={"nombres": "X"}).status_code == 404
