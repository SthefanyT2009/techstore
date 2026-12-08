import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ayudaRegla, limpiarEntrada, maxLongitudEntrada, type Regla } from "../services/validacion";

interface OpcionCampo {
  valor: string;
  texto: string;
}

interface PropsCampo {
  etiqueta: string;
  /** Reglas del campo. Si se omite (por ejemplo en un campo bloqueado) no se muestran límites. */
  regla?: Regla;
  valor: string;
  error: string;
  alCambiar: (valor: string) => void;
  alSalir: () => void;
  control?: "input" | "textarea" | "select";
  opciones?: OpcionCampo[];
  textoVacio?: string;
  ancho?: boolean;
  deshabilitado?: boolean;
  placeholder?: string;
  filas?: number;
  autoFocus?: boolean;
  autoComplete?: string;
}

/**
 * Campo de formulario con validación en vivo: filtra lo que se escribe según su tipo,
 * muestra los límites (mínimo y máximo) y el mensaje de error, que se quita al corregir.
 */
export function Campo({
  etiqueta,
  regla,
  valor,
  error,
  alCambiar,
  alSalir,
  control = "input",
  opciones = [],
  textoVacio = "Selecciona...",
  ancho = false,
  deshabilitado = false,
  placeholder,
  filas = 3,
  autoFocus = false,
  autoComplete,
}: PropsCampo) {
  const id = useId();
  const [verClave, setVerClave] = useState(false);

  const tipo = regla?.tipo ?? "texto";
  const maxLen = regla ? maxLongitudEntrada(regla) : undefined;
  const ayuda = regla ? ayudaRegla(regla) : "";
  const mostrarContador = maxLen !== undefined && control !== "select" && tipo !== "entero" && tipo !== "decimal";

  const modo =
    tipo === "entero" || tipo === "digitos" ? "numeric" : tipo === "decimal" ? "decimal" : tipo === "correo" ? "email" : undefined;

  const propsComunes = {
    id,
    value: valor,
    disabled: deshabilitado,
    autoFocus,
    "aria-invalid": Boolean(error),
    "aria-describedby": `${id}-pie`,
    onBlur: alSalir,
  };

  return (
    <div className={`ts-campo ${ancho ? "ts-campo-ancho" : ""} ${error ? "ts-campo-error" : ""}`}>
      <label htmlFor={id}>
        {etiqueta}
        {regla?.requerido && <em className="ts-requerido"> *</em>}
      </label>

      {control === "select" ? (
        <select {...propsComunes} onChange={(e) => alCambiar(e.target.value)}>
          <option value="">{textoVacio}</option>
          {opciones.map((opcion) => (
            <option key={opcion.valor} value={opcion.valor}>
              {opcion.texto}
            </option>
          ))}
        </select>
      ) : control === "textarea" ? (
        <textarea
          {...propsComunes}
          rows={filas}
          maxLength={maxLen}
          placeholder={placeholder}
          onChange={(e) => alCambiar(e.target.value)}
        />
      ) : (
        <div className="ts-campo-control">
          <input
            {...propsComunes}
            type={tipo === "password" && !verClave ? "password" : "text"}
            inputMode={modo}
            maxLength={maxLen}
            placeholder={placeholder}
            autoComplete={autoComplete ?? "off"}
            onChange={(e) => alCambiar(e.target.value)}
          />
          {tipo === "password" && (
            <button
              type="button"
              className="ts-campo-ojo"
              onClick={() => setVerClave((v) => !v)}
              aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
              tabIndex={-1}
            >
              {verClave ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          )}
        </div>
      )}

      <div className="ts-campo-pie" id={`${id}-pie`}>
        <small className={error ? "ts-error-texto" : "ts-ayuda"} role={error ? "alert" : undefined}>
          {error || ayuda}
        </small>
        {mostrarContador && (
          <small className="ts-contador">
            {valor.length}/{maxLen}
          </small>
        )}
      </div>
    </div>
  );
}

interface PropsEntradaNumero {
  valor: string;
  regla: Regla;
  error: string;
  etiquetaAria: string;
  alCambiar: (valor: string) => void;
}

/** Cantidad o costo dentro de una tabla (líneas de venta y de compra), con su mensaje debajo. */
export function EntradaNumero({ valor, regla, error, etiquetaAria, alCambiar }: PropsEntradaNumero) {
  return (
    <div className="ts-entrada-celda">
      <input
        className={`ts-entrada-corta ${error ? "ts-entrada-error" : ""}`}
        type="text"
        inputMode={regla.tipo === "decimal" ? "decimal" : "numeric"}
        maxLength={maxLongitudEntrada(regla)}
        value={valor}
        onChange={(e) => alCambiar(limpiarEntrada(e.target.value, regla))}
        aria-label={etiquetaAria}
        aria-invalid={Boolean(error)}
      />
      {error && (
        <small className="ts-error-texto" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}