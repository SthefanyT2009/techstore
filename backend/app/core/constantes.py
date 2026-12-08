"""Valores fijos del negocio, para no repetir textos sueltos por todo el código."""
from decimal import Decimal

# Estado de Usuario, Categoría, Producto, Proveedor y Cliente (columna SMALLINT)
ACTIVO = 1
INACTIVO = 0

# Roles (mismos valores del ENUM de la tabla usuarios)
ROL_ADMINISTRADOR = "ADMINISTRADOR"
ROL_VENDEDOR = "VENDEDOR"
ROL_ENCARGADO_INVENTARIO = "ENCARGADO_INVENTARIO"

# Quién puede hacer qué (según la guía de la actividad 6). Se usan con requiere_roles en los endpoints.
# ADMINISTRADOR gestiona usuarios, categorías, productos, proveedores y clientes; consulta compras,
# ventas, reportes y auditoría. VENDEDOR consulta productos, existencias y clientes y registra ventas.
# ENCARGADO_INVENTARIO registra compras, consulta productos y administra los movimientos de inventario.
ROLES_SOLO_ADMIN = (ROL_ADMINISTRADOR,)                                  # gestión, anulaciones, reportes y auditoría
ROLES_CONSULTA_PROVEEDOR = (ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO)  # el encargado los necesita para comprar
ROLES_CONSULTA_CLIENTE = (ROL_ADMINISTRADOR, ROL_VENDEDOR)
ROLES_CONSULTA_COMPRA = (ROL_ADMINISTRADOR, ROL_ENCARGADO_INVENTARIO)
ROLES_REGISTRA_COMPRA = (ROL_ENCARGADO_INVENTARIO,)
ROLES_CONSULTA_VENTA = (ROL_ADMINISTRADOR, ROL_VENDEDOR)                  # el vendedor solo ve las suyas
ROLES_REGISTRA_VENTA = (ROL_VENDEDOR,)
ROLES_CONSULTA_MOVIMIENTOS = (ROL_ADMINISTRADOR, ROL_VENDEDOR, ROL_ENCARGADO_INVENTARIO)  # todos los roles ven los movimientos
ROLES_AJUSTA_INVENTARIO = (ROL_ENCARGADO_INVENTARIO,)

# Estado de Venta y Compra
REGISTRADA = "REGISTRADA"
ANULADA = "ANULADA"

# Movimientos de inventario
ENTRADA = "ENTRADA"
SALIDA = "SALIDA"
MOVIMIENTO_REGISTRADO = "REGISTRADO"
MOVIMIENTO_ANULADO = "ANULADO"

MOTIVO_COMPRA = "COMPRA"
MOTIVO_VENTA = "VENTA"
MOTIVO_AJUSTE = "AJUSTE"
MOTIVO_ANULACION_COMPRA = "ANULACION_COMPRA"
MOTIVO_ANULACION_VENTA = "ANULACION_VENTA"

# Consulta de movimientos: límite por defecto y máximo
LIMITE_MOVIMIENTOS_DEFECTO = 100
LIMITE_MOVIMIENTOS_MAXIMO = 500

# Consulta de auditoría y reporte de productos más vendidos
LIMITE_AUDITORIA_DEFECTO = 100
LIMITE_AUDITORIA_MAXIMO = 500
LIMITE_TOP_PRODUCTOS_DEFECTO = 10
LIMITE_TOP_PRODUCTOS_MAXIMO = 100

# bcrypt solo admite contraseñas de hasta 72 bytes
MAX_BYTES_PASSWORD = 72

CENTAVOS = Decimal("0.01")