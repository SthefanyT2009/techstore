/**
 * Validación de formularios en tiempo real.
 *
 * - `limpiarEntrada` filtra lo que se escribe (por ejemplo, un campo numérico no acepta letras).
 * - `validarValor` devuelve el mensaje de error de un campo ("" si está bien).
 * - `useFormulario` junta todo: el error aparece cuando la persona escribe o sale del campo y
 *   desaparece en cuanto el valor se corrige.
 */
import { useState } from "react";

export type TipoCampo =
  | "texto" // cualquier texto
  | "nombre" // letras, números y . , & ' -  (personas, empresas, productos)
  | "letras" // solo letras, espacios y ' . -
  | "digitos" // solo números, se guardan como texto (documento, teléfono)
  | "entero" // número entero con mínimo y máximo
  | "decimal" // número con decimales con mínimo y máximo
  | "correo"
  | "usuario" // letras, números . _ -
  | "codigo" // letras mayúsculas, números . _ -
  | "nit" // números y un guion antes del dígito de verificación
  | "password"
  | "seleccion"; // lista desplegable

export interface Regla {
  etiqueta: string;
  tipo?: TipoCampo;
  requerido?: boolean;
  /** Longitud mínima y máxima (en caracteres) para campos de texto y de dígitos. */
  minLen?: number;
  maxLen?: number;
  /** Valor mínimo y máximo para campos `entero` y `decimal`. */
  min?: number;
  max?: number;
  /** Decimales permitidos en un campo `decimal` (2 por defecto). */
  decimales?: number;
  /** Validación extra que depende de otros campos. Devuelve el mensaje o "". */
  validar?: (valor: string, todos: Record<string, string>) => string;
}

const LETRAS = "A-Za-zÁÉÍÓÚÜÑáéíóúüñ";

const numeros = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
export const formatoLimite = (n: number) => numeros.format(n);

const esNumerico = (tipo?: TipoCampo) => tipo === "entero" || tipo === "decimal";

/* =========================================================
   FILTRADO DE LO QUE SE ESCRIBE
========================================================= */

export function maxLongitudEntrada(regla: Regla): number | undefined {
  if (regla.tipo === "entero" && regla.max !== undefined) return String(regla.max).length;
  if (regla.tipo === "decimal" && regla.max !== undefined) {
    return String(Math.floor(regla.max)).length + (regla.decimales ?? 2) + 1;
  }
  return regla.maxLen;
}

export function limpiarEntrada(valor: string, regla: Regla): string {
  let v = valor;

  switch (regla.tipo) {
    case "letras":
      v = v.replace(new RegExp(`[^${LETRAS}\\s'.-]`, "g"), "");
      break;
    case "nombre":
      v = v.replace(new RegExp(`[^${LETRAS}0-9\\s.,&'-]`, "g"), "");
      break;
    case "digitos":
      v = v.replace(/\D/g, "");
      break;
    case "entero":
      v = v.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
      break;
    case "decimal": {
      v = v.replace(",", ".").replace(/[^\d.]/g, "");
      const partes = v.split(".");
      const entera = (partes[0] ?? "").replace(/^0+(?=\d)/, "");
      v = partes.length > 1 ? `${entera}.${partes.slice(1).join("").slice(0, regla.decimales ?? 2)}` : entera;
      break;
    }
    case "correo":
      v = v.replace(/\s/g, "").toLowerCase();
      break;
    case "usuario":
      v = v.replace(/[^A-Za-z0-9._-]/g, "");
      break;
    case "codigo":
      v = v.toUpperCase().replace(/[^A-Z0-9._-]/g, "");
      break;
    case "nit": {
      v = v.replace(/[^\d-]/g, "");
      const primero = v.indexOf("-");
      if (primero !== -1) v = v.slice(0, primero + 1) + v.slice(primero + 1).replace(/-/g, "");
      break;
    }
    case "password":
      v = v.replace(/\s/g, "");
      break;
    default:
      break;
  }

  if (regla.tipo !== "password" && regla.tipo !== "seleccion") {
    // Sin espacios al inicio ni dobles espacios seguidos.
    v = v.replace(/^\s+/, "").replace(/ {2,}/g, " ");
  }

  const limite = maxLongitudEntrada(regla);
  return limite !== undefined ? v.slice(0, limite) : v;
}

/* =========================================================
   VALIDACIÓN
========================================================= */

export function validarValor(valor: string, regla: Regla, todos: Record<string, string> = {}): string {
  const tipo = regla.tipo ?? "texto";
  const v = tipo === "password" ? valor : valor.trim();
  const nombre = regla.etiqueta;

  if (!v) {
    if (regla.requerido) return tipo === "seleccion" ? `Selecciona ${nombre.toLowerCase()}` : `${nombre} es obligatorio`;
    return "";
  }

  /* ---- Números con rango ---- */
  if (esNumerico(tipo)) {
    const n = Number(v);

    if (Number.isNaN(n) || v === ".") return "Escribe un número válido";
    if (tipo === "entero" && !Number.isInteger(n)) return "Debe ser un número entero";
    if (regla.min !== undefined && n < regla.min) return `Debe ser al menos ${formatoLimite(regla.min)}`;
    if (regla.max !== undefined && n > regla.max) return `No puede ser mayor a ${formatoLimite(regla.max)}`;
  } else {
    /* ---- Formato según el tipo ---- */
    switch (tipo) {
      case "letras":
        if (!new RegExp(`^[${LETRAS}][${LETRAS}\\s'.-]*$`).test(v)) return `${nombre}: solo se permiten letras`;
        break;
      case "nombre":
        if (!new RegExp(`[${LETRAS}]`).test(v)) return `${nombre} debe incluir letras`;
        break;
      case "digitos":
        if (!/^\d+$/.test(v)) return `${nombre}: solo se permiten números`;
        break;
      case "correo":
        if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v)) return "Escribe un correo válido, por ejemplo nombre@dominio.com";
        break;
      case "usuario":
        if (!/^[A-Za-z0-9._-]+$/.test(v)) return "Solo letras, números, punto, guion y guion bajo";
        break;
      case "codigo":
        if (!/^[A-Z0-9._-]+$/.test(v)) return "Solo letras, números, punto, guion y guion bajo";
        break;
      case "nit":
        if (!/^\d{6,15}(-\d)?$/.test(v)) return "NIT no válido. Ejemplo: 900123456-7";
        break;
      case "password":
        if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "Debe incluir al menos una letra y un número";
        break;
      default:
        break;
    }

    if (regla.minLen !== undefined && v.length < regla.minLen) {
      return tipo === "digitos" ? `Debe tener al menos ${regla.minLen} dígitos` : `Debe tener al menos ${regla.minLen} caracteres`;
    }
    if (regla.maxLen !== undefined && v.length > regla.maxLen) {
      return tipo === "digitos" ? `No puede tener más de ${regla.maxLen} dígitos` : `No puede tener más de ${regla.maxLen} caracteres`;
    }
  }

  return regla.validar ? regla.validar(v, todos) : "";
}

/** Texto de ayuda que describe los límites del campo (se muestra mientras no haya error). */
export function ayudaRegla(regla: Regla): string {
  const tipo = regla.tipo ?? "texto";

  if (tipo === "entero" || tipo === "decimal") {
    if (regla.min !== undefined && regla.max !== undefined) {
      return `Entre ${formatoLimite(regla.min)} y ${formatoLimite(regla.max)}${tipo === "decimal" ? " (hasta 2 decimales)" : ""}`;
    }
    return "";
  }

  if (tipo === "seleccion") return "";

  const rango =
    regla.minLen !== undefined && regla.maxLen !== undefined
      ? regla.minLen === regla.maxLen
        ? `${regla.minLen}`
        : `${regla.minLen} a ${regla.maxLen}`
      : regla.maxLen !== undefined
        ? `hasta ${regla.maxLen}`
        : "";

  if (!rango) return "";

  if (tipo === "digitos") return `Solo números · ${rango} dígitos`;
  if (tipo === "letras") return `Solo letras · ${rango} caracteres`;
  if (tipo === "password") return `${rango} caracteres, con letras y números`;
  return `${rango} caracteres`;
}

/* =========================================================
   HOOK DE FORMULARIO
========================================================= */

type Reglas<T> = Partial<Record<keyof T, Regla | undefined>>;

export function useFormulario<T extends Record<string, string>>(inicial: T, reglas: Reglas<T>) {
  const [valores, setValores] = useState<T>(inicial);
  const [tocados, setTocados] = useState<Partial<Record<keyof T, boolean>>>({});
  const [intentado, setIntentado] = useState(false);

  // Se recalculan en cada render: por eso un error desaparece apenas el valor es correcto.
  const errores = {} as Record<keyof T, string>;
  (Object.keys(valores) as (keyof T)[]).forEach((clave) => {
    const regla = reglas[clave];
    errores[clave] = regla ? validarValor(valores[clave], regla, valores) : "";
  });

  const hayErrores = Object.values(errores).some((e) => Boolean(e));

  /** Error visible: solo después de escribir en el campo, salir de él o intentar guardar. */
  function error(clave: keyof T): string {
    return tocados[clave] || intentado ? errores[clave] : "";
  }

  function cambiar(clave: keyof T, valor: string) {
    const regla = reglas[clave];
    const limpio = regla ? limpiarEntrada(valor, regla) : valor;
    setValores((anterior) => ({ ...anterior, [clave]: limpio }));
    setTocados((anterior) => ({ ...anterior, [clave]: true }));
  }

  function alSalir(clave: keyof T) {
    setTocados((anterior) => ({ ...anterior, [clave]: true }));
  }

  /** Marca todo como revisado y lleva el cursor al primer campo con error. Devuelve true si todo está bien. */
  function validar(): boolean {
    setIntentado(true);

    if (hayErrores) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.ts-modal [aria-invalid="true"]')?.focus();
      });
      return false;
    }
    return true;
  }

  /** Cambia un valor desde el código (por ejemplo un precio calculado) sin mostrar errores todavía. */
  function fijar(clave: keyof T, valor: string) {
    setValores((anterior) => ({ ...anterior, [clave]: valor }));
  }

  function reiniciar(nuevos: T) {
    setValores(nuevos);
    setTocados({});
    setIntentado(false);
  }

  /** Todo lo que necesita un <Campo>: valor, error visible, eventos y reglas. */
  function campo(clave: keyof T) {
    return {
      valor: valores[clave],
      error: error(clave),
      alCambiar: (nuevo: string) => cambiar(clave, nuevo),
      alSalir: () => alSalir(clave),
      regla: reglas[clave],
    };
  }

  return { valores, errores, error, cambiar, alSalir, validar, reiniciar, fijar, hayErrores, campo };
}