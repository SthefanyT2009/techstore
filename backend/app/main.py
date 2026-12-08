from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.v1.endpoints import (
    auditoria,
    auth,
    categorias,
    clientes,
    compras,
    inventario,
    productos,
    proveedores,
    reportes,
    usuarios,
    ventas,
)
from app.api.v1.endpoints.dependencias import SesionBD
from app.core.excepciones import registrar_manejadores

app = FastAPI(
    title="TechStore API",
    version="0.3.0",
    description="API REST de TechStore",
)

# CORS: permite que el frontend React (Vite) llame a la API en desarrollo
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

registrar_manejadores(app)

app.include_router(auth.router)
app.include_router(usuarios.router)
app.include_router(categorias.router)
app.include_router(productos.router)
app.include_router(clientes.router)
app.include_router(proveedores.router)
app.include_router(compras.router)
app.include_router(ventas.router)
app.include_router(inventario.router)
app.include_router(reportes.router)
app.include_router(auditoria.router)


@app.get("/salud", tags=["Sistema"])
def salud(db: SesionBD):
    """Verifica que la API y la conexión a MySQL funcionen."""
    db.execute(text("SELECT 1"))
    return {"estado": "ok"}


@app.get("/", include_in_schema=False)
def raiz():
    return {"mensaje": "TechStore API", "documentacion": "/docs"}