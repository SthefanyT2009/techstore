"""
Errores de negocio de los services.

Cada tipo de error tiene su clase y su código HTTP, y main.py los convierte
en respuestas JSON con registrar_manejadores().
"""
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class ErrorNegocio(Exception):
    """Regla de negocio incumplida. HTTP 400."""

    codigo_http = 400

    def __init__(self, mensaje: str):
        super().__init__(mensaje)
        self.mensaje = mensaje


class NoAutenticado(ErrorNegocio):
    """Credenciales incorrectas o token inválido. HTTP 401."""

    codigo_http = 401


class SinPermiso(ErrorNegocio):
    """El usuario no puede hacer esto con este registro. HTTP 403."""

    codigo_http = 403


class NoEncontrado(ErrorNegocio):
    """El registro no existe. HTTP 404."""

    codigo_http = 404


class Duplicado(ErrorNegocio):
    """Ya existe un registro con ese dato único (código, NIT, correo...). HTTP 409."""

    codigo_http = 409


class EstadoInvalido(ErrorNegocio):
    """El registro está en un estado que no permite la acción (ej. ya anulada). HTTP 409."""

    codigo_http = 409


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(ErrorNegocio)
    async def manejar_error_negocio(request: Request, error: ErrorNegocio):
        return JSONResponse(status_code=error.codigo_http, content={"detail": error.mensaje})