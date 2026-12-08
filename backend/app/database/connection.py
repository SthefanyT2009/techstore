from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import configuracion

motor = create_engine(configuracion.DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=motor, autoflush=False, autocommit=False)


def obtener_sesion():
    """Dependencia de FastAPI: abre una sesión por petición y la cierra al final."""
    sesion = SessionLocal()
    try:
        yield sesion
    finally:
        sesion.close()