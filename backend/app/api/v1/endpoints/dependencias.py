"""
Dependencias compartidas por los endpoints.

- SesionBD: sesión de base de datos por petición.
- UsuarioActual: usuario dueño del token (401 si falta, es inválido o está inactivo).
- UsuarioAdmin, UsuarioConsulta..., UsuarioRegistra..., UsuarioAjustaInventario: igual que
  UsuarioActual, pero además exigen el rol (403 si no lo tiene). Los roles salen de core/constantes.py.
"""
from typing import Annotated

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.constantes import (
    ROLES_AJUSTA_INVENTARIO,
    ROLES_CONSULTA_CLIENTE,
    ROLES_CONSULTA_COMPRA,
    ROLES_CONSULTA_MOVIMIENTOS,
    ROLES_CONSULTA_PROVEEDOR,
    ROLES_CONSULTA_VENTA,
    ROLES_REGISTRA_COMPRA,
    ROLES_REGISTRA_VENTA,
    ROLES_SOLO_ADMIN,
)
from app.core.excepciones import NoAutenticado, SinPermiso
from app.core.security import decodificar_token
from app.database.connection import obtener_sesion
from app.models.usuario import Usuario
from app.services.usuario import usuario_servicio

# auto_error=False: sin token respondemos nosotros con 401 y el mismo formato de error
esquema_bearer = HTTPBearer(auto_error=False)

SesionBD = Annotated[Session, Depends(obtener_sesion)]


def usuario_requerido(
    db: SesionBD,
    credenciales: Annotated[HTTPAuthorizationCredentials | None, Depends(esquema_bearer)],
) -> Usuario:
    """Valida el token JWT y devuelve el usuario. Un usuario inactivo no puede operar (RN11)."""
    if credenciales is None:
        raise NoAutenticado("Debes iniciar sesión")
    try:
        payload = decodificar_token(credenciales.credentials)
        id_usuario = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise NoAutenticado("Token inválido o expirado")
    return usuario_servicio.obtener_actual(db, id_usuario)


def requiere_roles(*roles: str):
    """Uso: Depends(requiere_roles(ROL_ADMINISTRADOR, ROL_VENDEDOR))"""

    def verificador(usuario: Annotated[Usuario, Depends(usuario_requerido)]) -> Usuario:
        if usuario.rol not in roles:
            raise SinPermiso("No tienes permisos para esta acción")
        return usuario

    return verificador


UsuarioActual = Annotated[Usuario, Depends(usuario_requerido)]
UsuarioAdmin = Annotated[Usuario, Depends(requiere_roles(*ROLES_SOLO_ADMIN))]
UsuarioConsultaProveedor = Annotated[Usuario, Depends(requiere_roles(*ROLES_CONSULTA_PROVEEDOR))]
UsuarioConsultaCliente = Annotated[Usuario, Depends(requiere_roles(*ROLES_CONSULTA_CLIENTE))]
UsuarioConsultaCompra = Annotated[Usuario, Depends(requiere_roles(*ROLES_CONSULTA_COMPRA))]
UsuarioRegistraCompra = Annotated[Usuario, Depends(requiere_roles(*ROLES_REGISTRA_COMPRA))]
UsuarioConsultaVenta = Annotated[Usuario, Depends(requiere_roles(*ROLES_CONSULTA_VENTA))]
UsuarioRegistraVenta = Annotated[Usuario, Depends(requiere_roles(*ROLES_REGISTRA_VENTA))]
UsuarioConsultaMovimientos = Annotated[Usuario, Depends(requiere_roles(*ROLES_CONSULTA_MOVIMIENTOS))]
UsuarioAjustaInventario = Annotated[Usuario, Depends(requiere_roles(*ROLES_AJUSTA_INVENTARIO))]