from sqlalchemy import update

from app.core.constantes import ROL_ADMINISTRADOR, ROL_VENDEDOR
from app.models.usuario import Usuario
from app.tests.conftest import CONTRASENA, crear_usuario_bd


def test_login_correcto_devuelve_token_y_usuario_sin_password(cliente, sesion_factory):
    crear_usuario_bd(sesion_factory, "vende", ROL_VENDEDOR, id_=2)
    r = cliente.post("/auth/login", json={"usuario": "vende", "password": CONTRASENA})
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["token_type"] == "bearer" and cuerpo["access_token"]
    assert cuerpo["usuario"]["rol"] == ROL_VENDEDOR
    assert "password_hash" not in cuerpo["usuario"]


def test_login_incorrecto_no_revela_cual_dato_fallo(cliente, sesion_factory):
    crear_usuario_bd(sesion_factory, "vende", ROL_VENDEDOR, id_=2)
    clave_mala = cliente.post("/auth/login", json={"usuario": "vende", "password": "mala"})
    no_existe = cliente.post("/auth/login", json={"usuario": "nadie", "password": CONTRASENA})
    assert clave_mala.status_code == 401 and no_existe.status_code == 401
    assert clave_mala.json()["detail"] == no_existe.json()["detail"]


def test_login_de_usuario_inactivo_es_403(cliente, sesion_factory):
    crear_usuario_bd(sesion_factory, "baja", ROL_VENDEDOR, estado=0, id_=3)
    r = cliente.post("/auth/login", json={"usuario": "baja", "password": CONTRASENA})
    assert r.status_code == 403


def test_me_devuelve_el_usuario_del_token(cliente, hacer_login):
    h = hacer_login("admin", ROL_ADMINISTRADOR, id_=1)
    r = cliente.get("/auth/me", headers=h)
    assert r.status_code == 200 and r.json()["usuario"] == "admin"


def test_sin_token_o_con_token_invalido_es_401(cliente):
    assert cliente.get("/auth/me").status_code == 401
    assert cliente.get("/auth/me", headers={"Authorization": "Bearer basura"}).status_code == 401


def test_token_de_usuario_desactivado_deja_de_servir(cliente, hacer_login, sesion_factory):
    h = hacer_login("vende", ROL_VENDEDOR, id_=2)
    assert cliente.get("/auth/me", headers=h).status_code == 200
    with sesion_factory() as s:
        s.execute(update(Usuario).where(Usuario.id_usuario == 2).values(estado=0))
        s.commit()
    assert cliente.get("/auth/me", headers=h).status_code == 401
