import { useEffect, useRef } from "react";

/**
 * Mantiene los datos al día sin que la persona pulse "Actualizar":
 * vuelve a ejecutar `actualizar` cada cierto tiempo (30 segundos por defecto) y cada vez que
 * regresa a la pestaña del navegador. Solo actúa cuando la pestaña está visible.
 */
export function useAutoRefresco(actualizar: () => void, segundos = 30): void {
  const guardada = useRef(actualizar);
  const ultima = useRef(Date.now());

  useEffect(() => {
    guardada.current = actualizar;
  });

  useEffect(() => {
    const ejecutar = () => {
      if (document.visibilityState !== "visible") return;
      // Evita llamadas repetidas cuando varios eventos coinciden (por ejemplo foco y visibilidad).
      if (Date.now() - ultima.current < 5000) return;

      ultima.current = Date.now();
      guardada.current();
    };

    const temporizador = window.setInterval(ejecutar, segundos * 1000);
    window.addEventListener("focus", ejecutar);
    document.addEventListener("visibilitychange", ejecutar);

    return () => {
      window.clearInterval(temporizador);
      window.removeEventListener("focus", ejecutar);
      document.removeEventListener("visibilitychange", ejecutar);
    };
  }, [segundos]);
}