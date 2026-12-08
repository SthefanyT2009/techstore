"""Crea el primer usuario administrador.

Uso (desde la carpeta backend, con el entorno virtual activado):
    python -m scripts.crear_admin
"""
from getpass import getpass

from sqlalchemy import select

from app.core.constantes import MAX_BYTES_PASSWORD, ROL_ADMINISTRADOR
from app.core.security import hashear_password
from app.database.connection import SessionLocal
from app.models.usuario import Usuario


def main():
    print("== Crear administrador de TechStore ==")
    nombres = input("Nombres: ").strip()
    apellidos = input("Apellidos: ").strip()
    cedula = input("Cédula: ").strip()
    correo = input("Correo: ").strip()
    usuario = input("Usuario: ").strip()
    password = getpass("Contraseña (8-64 caracteres): ")

    if not (nombres and apellidos and cedula and correo and usuario):
        print("Todos los campos son obligatorios.")
        return

    if len(cedula) < 5 or len(usuario) < 3:
        print("La cédula debe tener al menos 5 caracteres y el usuario al menos 3.")
        return

    if not (8 <= len(password) <= 64) or len(password.encode("utf-8")) > MAX_BYTES_PASSWORD:
        print("La contraseña debe tener entre 8 y 64 caracteres.")
        return

    with SessionLocal() as db:
        existe = db.scalar(
            select(Usuario).where(
                (Usuario.usuario == usuario) | (Usuario.correo == correo) | (Usuario.cedula == cedula)
            )
        )
        if existe:
            print("Ya existe un usuario con ese nombre de usuario, correo o cédula.")
            return

        db.add(
            Usuario(
                nombres=nombres,
                apellidos=apellidos,
                cedula=cedula,
                correo=correo,
                usuario=usuario,
                password_hash=hashear_password(password),
                rol=ROL_ADMINISTRADOR,
            )
        )
        db.commit()

    print("Administrador creado. Ya puedes iniciar sesión en el frontend.")


if __name__ == "__main__":
    main()