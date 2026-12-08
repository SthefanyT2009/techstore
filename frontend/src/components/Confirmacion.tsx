import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TriangleAlert } from "lucide-react";

export interface OpcionesConfirmacion {
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
}

const SEGUNDOS = 5;

interface PropsCuadro extends OpcionesConfirmacion {
  alResponder: (acepto: boolean) => void;
}

/** Cuadro de confirmación: se cancela solo a los 5 segundos si no se responde. */
function CuadroConfirmacion({ titulo, mensaje, textoConfirmar = "Sí, continuar", alResponder }: PropsCuadro) {
  const [restante, setRestante] = useState(SEGUNDOS);

  useEffect(() => {
    const reloj = window.setInterval(() => setRestante((segundos) => segundos - 1), 1000);
    return () => window.clearInterval(reloj);
  }, []);

  useEffect(() => {
    if (restante <= 0) alResponder(false);
  }, [restante, alResponder]);

  useEffect(() => {
    function alPulsar(evento: KeyboardEvent) {
      if (evento.key === "Escape") alResponder(false);
    }
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [alResponder]);

  return createPortal(
    <div className="ts-confirma-velo" onMouseDown={() => alResponder(false)}>
      <div className="ts-confirma" role="alertdialog" aria-modal="true" aria-label={titulo} onMouseDown={(evento) => evento.stopPropagation()}>
        <div className="ts-confirma-cabecera">
          <span className="ts-confirma-icono">
            <TriangleAlert size={22} />
          </span>
          <div className="ts-confirma-texto">
            <strong>{titulo}</strong>
            <p>{mensaje}</p>
          </div>
        </div>

        <div className="ts-confirma-acciones">
          <button type="button" className="ts-boton ts-boton-secundario" onClick={() => alResponder(false)} autoFocus>
            Cancelar
          </button>
          <button type="button" className="ts-boton ts-boton-peligro" onClick={() => alResponder(true)}>
            {textoConfirmar}
          </button>
        </div>

        <small className="ts-confirma-aviso">Se cancelará automáticamente en {Math.max(restante, 0)} s</small>
        <div className="ts-confirma-barra" />
      </div>
    </div>,
    document.body
  );
}

interface Pedido extends OpcionesConfirmacion {
  resolver: (acepto: boolean) => void;
}

/**
 * Reemplaza a window.confirm.
 *   const { confirmar, dialogo } = useConfirmacion();
 *   if (!(await confirmar({ titulo, mensaje }))) return;
 * y se pinta `{dialogo}` en el JSX de la página.
 */
export function useConfirmacion(): { confirmar: (opciones: OpcionesConfirmacion) => Promise<boolean>; dialogo: ReactNode } {
  const [pedido, setPedido] = useState<Pedido | null>(null);

  const confirmar = useCallback(
    (opciones: OpcionesConfirmacion) => new Promise<boolean>((resolver) => setPedido({ ...opciones, resolver })),
    []
  );

  const responder = useCallback(
    (acepto: boolean) => {
      pedido?.resolver(acepto);
      setPedido(null);
    },
    [pedido]
  );

  const dialogo = pedido ? <CuadroConfirmacion titulo={pedido.titulo} mensaje={pedido.mensaje} textoConfirmar={pedido.textoConfirmar} alResponder={responder} /> : null;

  return { confirmar, dialogo };
}