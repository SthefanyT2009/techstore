"""Inicio de sesión y perfil del usuario autenticado."""
from fastapi import APIRouter

from app.api.v1.endpoints.dependencias import SesionBD, UsuarioActual
from app.core.security import crear_token
from app.schemas.usuario import LoginDatos, Token, UsuarioSalida
from app.services.usuario import usuario_servicio

router = APIRouter(prefix="/auth", tags=["Autenticación"])


@router.post("/login", response_model=Token)
def login(datos: LoginDatos, db: SesionBD):
    """RF01 Iniciar sesión / RF02 Validación de usuario."""
    usuario = usuario_servicio.autenticar(db, datos.usuario, datos.password)
    return Token(
        access_token=crear_token(usuario.id_usuario, usuario.rol),
        usuario=UsuarioSalida.model_validate(usuario),
    )


@router.get("/me", response_model=UsuarioSalida)
def perfil(actual: UsuarioActual):
    return actual