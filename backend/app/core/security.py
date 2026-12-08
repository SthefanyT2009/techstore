from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.core.config import configuracion


def hashear_password(password: str) -> str:
    """RNF01: las contraseñas se guardan con bcrypt, nunca en texto plano."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verificar_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def crear_token(id_usuario: int, rol: str) -> str:
    expira = datetime.now(timezone.utc) + timedelta(minutes=configuracion.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": str(id_usuario), "rol": rol, "exp": expira}
    return jwt.encode(payload, configuracion.SECRET_KEY, algorithm=configuracion.ALGORITHM)


def decodificar_token(token: str) -> dict:
    return jwt.decode(token, configuracion.SECRET_KEY, algorithms=[configuracion.ALGORITHM])
