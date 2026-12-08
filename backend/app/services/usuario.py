from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.constantes import ACTIVO, INACTIVO, ROL_ADMINISTRADOR
from app.core.excepciones import Duplicado, ErrorNegocio, NoAutenticado, NoEncontrado, SinPermiso
from app.core.security import hashear_password, verificar_password
from app.models.usuario import Usuario
from app.repositories.usuario import usuario_repositorio
from app.schemas.usuario import UsuarioActualizar, UsuarioCrear
from app.services.auditoria import auditoria_servicio

MENSAJE_DUPLICADO = "Ya existe un usuario con esa cédula, correo o nombre de usuario"


class UsuarioServicio:
    """Login, sesión y gestión de usuarios (solo el administrador gestiona)."""

    # ---- Login ----

    def autenticar(self, db: Session, nombre_usuario: str, password: str) -> Usuario:
        """RF01 Iniciar sesión / RF02 Validación de usuario. Cada intento queda en auditoría."""
        usuario = usuario_repositorio.obtener_por_nombre_usuario(db, nombre_usuario)

        # El mismo mensaje para "no existe" y "clave mala": no se revela cuál falló
        if usuario is None or not verificar_password(password, usuario.password_hash):
            auditoria_servicio.registrar(
                db, usuario.id_usuario if usuario else None, "LOGIN_FALLIDO", "AUTH",
                f"Intento fallido con usuario '{nombre_usuario}'",
            )
            db.commit()
            raise NoAutenticado("Usuario o contraseña incorrectos")

        if usuario.estado != ACTIVO:
            auditoria_servicio.registrar(db, usuario.id_usuario, "LOGIN_FALLIDO", "AUTH", "Intento con usuario inactivo")
            db.commit()
            raise SinPermiso("El usuario está inactivo")

        auditoria_servicio.registrar(db, usuario.id_usuario, "LOGIN", "AUTH", "Inicio de sesión")
        db.commit()
        return usuario

    def obtener_actual(self, db: Session, id_usuario: int) -> Usuario:
        """Dueño de un token. Falla si fue desactivado o borrado después (RN11)."""
        usuario = usuario_repositorio.obtener_por_id(db, id_usuario)
        if usuario is None or usuario.estado != ACTIVO:
            raise NoAutenticado("Usuario no válido o inactivo")
        return usuario

    # ---- Gestión de usuarios ----

    def listar(self, db: Session) -> list[Usuario]:
        return usuario_repositorio.listar(db)

    def obtener_por_id(self, db: Session, id_usuario: int) -> Usuario:
        usuario = usuario_repositorio.obtener_por_id(db, id_usuario)
        if usuario is None:
            raise NoEncontrado("Usuario no encontrado")
        return usuario

    def crear(self, db: Session, datos: UsuarioCrear, admin: Usuario) -> Usuario:
        if (
            usuario_repositorio.existe_nombre_usuario(db, datos.usuario)
            or usuario_repositorio.existe_correo(db, datos.correo)
            or usuario_repositorio.existe_cedula(db, datos.cedula)
        ):
            raise Duplicado(MENSAJE_DUPLICADO)

        campos = datos.model_dump(exclude={"password"})
        try:
            usuario = usuario_repositorio.crear(
                db, Usuario(**campos, password_hash=hashear_password(datos.password))
            )
            auditoria_servicio.registrar(db, admin.id_usuario, "CREAR", "USUARIOS", f"Usuario creado: {usuario.usuario}")
            db.commit()
        except IntegrityError:  # dos altas simultáneas con el mismo dato
            db.rollback()
            raise Duplicado(MENSAJE_DUPLICADO)
        except Exception:
            db.rollback()
            raise
        db.refresh(usuario)
        return usuario

    def actualizar(self, db: Session, id_usuario: int, datos: UsuarioActualizar, admin: Usuario) -> Usuario:
        usuario = self.obtener_por_id(db, id_usuario)

        # Ningún campo de usuario admite null: si llega null se ignora (antes daba error 500)
        cambios = {c: v for c, v in datos.model_dump(exclude_unset=True).items() if v is not None}

        if id_usuario == admin.id_usuario and (
            cambios.get("estado") == INACTIVO
            or ("rol" in cambios and cambios["rol"] != ROL_ADMINISTRADOR)
        ):
            raise ErrorNegocio("No puedes inhabilitarte ni quitarte el rol de administrador a ti mismo")

        if "correo" in cambios and usuario_repositorio.existe_correo(db, cambios["correo"], excluir_id=id_usuario):
            raise Duplicado("El correo ya está en uso")

        if "password" in cambios:
            cambios["password_hash"] = hashear_password(cambios.pop("password"))

        try:
            usuario_repositorio.actualizar(db, usuario, cambios)
            auditoria_servicio.registrar(db, admin.id_usuario, "ACTUALIZAR", "USUARIOS", f"Usuario actualizado: {usuario.usuario}")
            db.commit()
        except IntegrityError:
            db.rollback()
            raise Duplicado("El correo ya está en uso")
        except Exception:
            db.rollback()
            raise
        db.refresh(usuario)
        return usuario


usuario_servicio = UsuarioServicio()