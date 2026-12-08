import { useState, type FormEvent } from "react";
import {
  Cpu,
  Eye,
  EyeOff,
  Headphones,
  Laptop,
  LockKeyhole,
  Smartphone,
  ShieldCheck,
  User,
  Watch,
} from "lucide-react";
import axios from "axios";
import { iniciarSesion } from "../services/autenticacion";
import { mensajeError } from "../services/utilidades";

export default function Login() {
  const [usuario, setUsuario] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [mostrarContrasena, setMostrarContrasena] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  async function manejarIngreso(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError("");

    if (!usuario.trim() || !contrasena) {
      setError("Ingresa tu usuario y contraseña.");
      return;
    }

    setCargando(true);

    try {
      await iniciarSesion(usuario.trim(), contrasena);
      window.location.href = "/dashboard";
    } catch (errorApi: unknown) {
      // 401 usuario o clave incorrectos, 403 usuario inactivo: el backend ya manda el texto.
      setError(
        axios.isAxiosError(errorApi) && errorApi.response
          ? mensajeError(errorApi)
          : "No fue posible conectar con el servidor. Verifica que FastAPI esté funcionando."
      );
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="login-pagina">
      <section className="login-presentacion">
        <div className="marca">
          <span className="marca-icono">
            <Cpu size={26} />
          </span>
          <span>
            Tech<span className="marca-cian">Store</span>
          </span>
        </div>

        <div className="presentacion-contenido">
          <span className="etiqueta">GESTIÓN DE TIENDA TECNOLÓGICA</span>
          <h1>
            Tu inventario,
            <br />
            siempre <span className="texto-degradado">actualizado.</span>
          </h1>
          <p>
            Controla productos, ventas, compras y existencias desde una sola
            plataforma, con permisos según el rol de cada persona.
          </p>

          <div className="presentacion-figura" aria-hidden="true">
            <div className="figura-malla" />
            <div className="figura-nucleo">
              <Cpu size={74} strokeWidth={1.2} />
            </div>
            <span className="figura-satelite sat-uno">
              <Laptop size={26} />
            </span>
            <span className="figura-satelite sat-dos">
              <Smartphone size={24} />
            </span>
            <span className="figura-satelite sat-tres">
              <Headphones size={24} />
            </span>
            <span className="figura-satelite sat-cuatro">
              <Watch size={22} />
            </span>
          </div>
        </div>

        <p className="presentacion-pie">Ventas · Compras · Inventario · Reportes</p>
      </section>

      <section className="login-acceso">
        <form className="login-tarjeta" onSubmit={manejarIngreso} noValidate>
          <div className="login-tarjeta-cabecera">
            <span className="login-tarjeta-icono">
              <ShieldCheck size={24} />
            </span>
            <h2>Iniciar sesión</h2>
            <p>Accede con tu usuario y contraseña de TechStore.</p>
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <label className="login-campo">
            <span>Usuario</span>
            <div className="login-entrada">
              <User size={18} />
              <input
                type="text"
                value={usuario}
                onChange={(evento) => setUsuario(evento.target.value)}
                placeholder="Tu nombre de usuario"
                autoComplete="username"
                autoFocus
                maxLength={50}
              />
            </div>
          </label>

          <label className="login-campo">
            <span>Contraseña</span>
            <div className="login-entrada">
              <LockKeyhole size={18} />
              <input
                type={mostrarContrasena ? "text" : "password"}
                value={contrasena}
                onChange={(evento) => setContrasena(evento.target.value)}
                placeholder="Tu contraseña"
                autoComplete="current-password"
                maxLength={64}
              />
              <button
                type="button"
                className="login-ojo"
                onClick={() => setMostrarContrasena((valor) => !valor)}
                aria-label={mostrarContrasena ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                {mostrarContrasena ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          <button type="submit" className="login-boton" disabled={cargando}>
            {cargando ? "Ingresando..." : "Ingresar"}
          </button>

          <p className="login-ayuda">
            Si no tienes acceso, pídele al administrador que cree tu usuario.
          </p>
        </form>
      </section>
    </main>
  );
}