def test_raiz_responde(cliente):
    r = cliente.get("/")
    assert r.status_code == 200 and r.json()["mensaje"] == "TechStore API"


def test_salud_verifica_la_base(cliente):
    r = cliente.get("/salud")
    assert r.status_code == 200 and r.json() == {"estado": "ok"}
