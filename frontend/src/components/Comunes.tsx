import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CircleCheck, CircleX, Inbox, LoaderCircle, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

/* Piezas de interfaz que se repiten en todos los módulos. */

export type Tono = "azul" | "cian" | "violeta" | "verde" | "ambar" | "rojo" | "gris";

interface PropsEncabezado {
  seccion: string;
  titulo: string;
  descripcion: string;
  children?: ReactNode;
}

export function Encabezado({ seccion, titulo, descripcion, children }: PropsEncabezado) {
  return (
    <header className="ts-encabezado">
      <div>
        <div className="ts-migas">
          <span>TechStore</span>
          <span className="ts-migas-separador">/</span>
          <span>{seccion}</span>
        </div>
        <h1>{titulo}</h1>
        <p>{descripcion}</p>
      </div>
      {children && <div className="ts-encabezado-acciones">{children}</div>}
    </header>
  );
}

interface PropsAviso {
  tipo: "error" | "exito";
  texto: string;
  alCerrar: () => void;
}

const DURACION_AVISO = 5000;

/** Notificación flotante de éxito: aparece arriba a la derecha y se va sola a los 5 segundos. */
function Notificacion({ texto, alCerrar }: { texto: string; alCerrar: () => void }) {
  const [saliendo, setSaliendo] = useState(false);
  const cierre = useRef(alCerrar);

  useEffect(() => {
    cierre.current = alCerrar;
  });

  const cerrar = useCallback(() => {
    setSaliendo(true);
    window.setTimeout(() => cierre.current(), 260);
  }, []);

  useEffect(() => {
    const temporizador = window.setTimeout(cerrar, DURACION_AVISO);
    return () => window.clearTimeout(temporizador);
  }, [cerrar]);

  return createPortal(
    <div className={`ts-toast ${saliendo ? "ts-toast-sale" : ""}`} role="status">
      <span className="ts-toast-icono">
        <CircleCheck size={22} />
      </span>
      <div className="ts-toast-texto">
        <strong>¡Listo!</strong>
        <span>{texto}</span>
      </div>
      <button type="button" className="ts-toast-cerrar" onClick={cerrar} aria-label="Cerrar notificación">
        <X size={17} />
      </button>
      <div className="ts-toast-barra" />
    </div>,
    document.body
  );
}

export function Aviso({ tipo, texto, alCerrar }: PropsAviso) {
  if (!texto) return null;

  if (tipo === "exito") {
    // La clave reinicia los 5 segundos cuando llega un mensaje nuevo.
    return <Notificacion key={texto} texto={texto} alCerrar={alCerrar} />;
  }

  return (
    <div className="ts-aviso ts-aviso-error" role="alert">
      <CircleX size={20} />
      <span>{texto}</span>
      <button type="button" onClick={alCerrar} aria-label="Cerrar aviso">
        <X size={17} />
      </button>
    </div>
  );
}

interface PropsIndicador {
  etiqueta: string;
  valor: string | number;
  detalle: string;
  Icono: LucideIcon;
  tono: Tono;
}

export function Indicador({ etiqueta, valor, detalle, Icono, tono }: PropsIndicador) {
  return (
    <article className={`ts-indicador ts-tono-${tono}`}>
      <div className="ts-indicador-superior">
        <span className="ts-indicador-etiqueta">{etiqueta}</span>
        <span className="ts-indicador-icono">
          <Icono size={21} />
        </span>
      </div>
      <strong>{valor}</strong>
      <span className="ts-indicador-detalle">{detalle}</span>
    </article>
  );
}

export function Insignia({
  tono,
  children,
}: {
  tono: Tono;
  children: ReactNode;
}) {
  return <span className={`ts-insignia ts-tono-${tono}`}>{children}</span>;
}

export function Cargando({ texto }: { texto: string }) {
  return (
    <div className="ts-vacio">
      <LoaderCircle size={32} className="ts-girando" />
      <strong>{texto}</strong>
      <span>Un momento, estamos consultando el servidor.</span>
    </div>
  );
}

interface PropsVacio {
  Icono?: LucideIcon;
  titulo: string;
  texto: string;
}

export function Vacio({ Icono = Inbox, titulo, texto }: PropsVacio) {
  return (
    <div className="ts-vacio">
      <div className="ts-vacio-icono">
        <Icono size={32} />
      </div>
      <strong>{titulo}</strong>
      <span>{texto}</span>
    </div>
  );
}

interface PropsModal {
  titulo: string;
  subtitulo?: string;
  ancho?: "normal" | "amplio";
  alCerrar: () => void;
  children: ReactNode;
}

/** Ventana emergente. Se cierra con la tecla Escape o al pulsar fuera de ella. */
export function Modal({ titulo, subtitulo, ancho = "normal", alCerrar, children }: PropsModal) {
  useEffect(() => {
    function alPulsar(evento: KeyboardEvent) {
      if (evento.key === "Escape") alCerrar();
    }

    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [alCerrar]);

  return (
    <div className="ts-modal-velo" onMouseDown={alCerrar}>
      <div
        className={`ts-modal ts-modal-${ancho}`}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <header className="ts-modal-cabecera">
          <div>
            <h2>{titulo}</h2>
            {subtitulo && <p>{subtitulo}</p>}
          </div>
          <button type="button" onClick={alCerrar} aria-label="Cerrar ventana">
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}