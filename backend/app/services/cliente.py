from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.excepciones import Duplicado, NoEncontrado
from app.models.cliente import Cliente
from app.models.usuario import Usuario
from app.repositories.cliente import cliente_repositorio
from app.schemas.cliente import ClienteActualizar, ClienteCrear
from app.services.auditoria import auditoria_servicio

MENSAJE_DUPLICADO = "Ya existe un cliente con ese documento"
CAMPOS_NULEABLES = {"telefono", "correo"}   # nombre y estado no admiten null


class ClienteServicio:

    def listar(self, db: Session, buscar: str | None = None, solo_activos: bool = True) -> list[Cliente]:
        return cliente_repositorio.listar(db, buscar, solo_activos)

    def obtener_por_id(self, db: Session, id_cliente: int) -> Cliente:
        cliente = cliente_repositorio.obtener_por_id(db, id_cliente)
        if cliente is None:
            raise NoEncontrado("Cliente no encontrado")
        return cliente

    def crear(self, db: Session, datos: ClienteCrear, usuario: Usuario) -> Cliente:
        if cliente_repositorio.existe_documento(db, datos.documento):
            raise Duplicado(MENSAJE_DUPLICADO)
        try:
            cliente = cliente_repositorio.crear(db, Cliente(**datos.model_dump()))
            auditoria_servicio.registrar(db, usuario.id_usuario, "CREAR", "CLIENTES", f"Cliente creado: {cliente.documento}")
            db.commit()
        except IntegrityError:
            db.rollback()
            raise Duplicado(MENSAJE_DUPLICADO)
        except Exception:
            db.rollback()
            raise
        db.refresh(cliente)
        return cliente

    def actualizar(self, db: Session, id_cliente: int, datos: ClienteActualizar, usuario: Usuario) -> Cliente:
        cliente = self.obtener_por_id(db, id_cliente)
        cambios = {
            c: v for c, v in datos.model_dump(exclude_unset=True).items()
            if v is not None or c in CAMPOS_NULEABLES
        }
        try:
            cliente_repositorio.actualizar(db, cliente, cambios)
            auditoria_servicio.registrar(db, usuario.id_usuario, "ACTUALIZAR", "CLIENTES", f"Cliente actualizado: {cliente.documento}")
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(cliente)
        return cliente


cliente_servicio = ClienteServicio()