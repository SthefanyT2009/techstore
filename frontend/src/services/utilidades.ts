import axios from "axios";
import type { Decimal, Rol } from "./tipos";

/** Debe coincidir con IVA_PORCENTAJE del backend (app/core/config.py). Solo se usa para la vista previa. */
export const IVA_PORCENTAJE = 19;

export function aNumero(valor: Decimal | null | undefined): number {
  return Number(valor) || 0;
}

export function formatoMoneda(valor: Decimal | null | undefined): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(aNumero(valor));
}

export function formatoNumero(valor: number): string {
  return new Intl.NumberFormat("es-CO").format(valor);
}

export function formatoFecha(fecha: string | null | undefined): string {
  if (!fecha) return "—";
  const valida = new Date(fecha);
  if (Number.isNaN(valida.getTime())) return fecha;

  return valida.toLocaleDateString("es-CO", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatoFechaHora(fecha: string | null | undefined): string {
  if (!fecha) return "—";
  const valida = new Date(fecha);
  if (Number.isNaN(valida.getTime())) return fecha;

  return valida.toLocaleString("es-CO", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Fecha local en formato YYYY-MM-DD, el que esperan los filtros `desde` y `hasta` del backend. */
export function fechaISO(fecha: Date = new Date()): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

export function haceDias(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return fechaISO(fecha);
}

export function textoRol(rol: Rol | string | undefined): string {
  switch (rol) {
    case "ADMINISTRADOR":
      return "Administrador";
    case "VENDEDOR":
      return "Vendedor";
    case "ENCARGADO_INVENTARIO":
      return "Encargado de inventario";
    default:
      return "Usuario";
  }
}

export function iniciales(texto: string): string {
  return texto
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase())
    .join("");
}

/**
 * Convierte cualquier error de Axios en un mensaje para el usuario.
 * El backend responde { "detail": "..." } en los errores de negocio y una lista en los 422.
 */
export function mensajeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detalle = error.response?.data?.detail;

    if (typeof detalle === "string") {
      return detalle;
    }

    if (Array.isArray(detalle) && detalle.length > 0) {
      const primero = detalle[0];
      const campo = Array.isArray(primero?.loc)
        ? primero.loc[primero.loc.length - 1]
        : "";
      const texto = typeof primero?.msg === "string" ? primero.msg : "dato no válido";
      return campo ? `${campo}: ${texto}` : texto;
    }

    if (error.code === "ECONNABORTED") {
      return "El servidor tardó demasiado en responder. Intenta de nuevo.";
    }

    if (error.response) {
      return `El servidor respondió con un error (${error.response.status}).`;
    }

    return "No fue posible conectar con el servidor. Verifica que FastAPI esté funcionando.";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Ocurrió un error inesperado.";
}

/** Validación sencilla de correo para formularios (el backend valida de nuevo con EmailStr). */
export function correoValido(correo: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo.trim());
}