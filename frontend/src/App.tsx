import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  Link,
  useNavigate,
  Outlet,
} from "react-router-dom";

import {
  LayoutDashboard,
  Package,
  Tags,
  Users,
  Truck,
  ShoppingCart,
  ClipboardList,
  Warehouse,
  ShieldCheck,
  ScrollText,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Cpu,
  Wallet,
  TriangleAlert,
  Boxes,
  CircleDollarSign,
  ArrowRight,
  Receipt,
  type LucideIcon,
} from "lucide-react";

import Login from "./pages/Login";
import Productos from "./pages/Productos";
import Categorias from "./pages/Categorias";
import Clientes from "./pages/Clientes";
import Proveedores from "./pages/Proveedores";
import Ventas from "./pages/Ventas";
import Compras from "./pages/Compras";
import Inventario from "./pages/Inventario";
import Usuarios from "./pages/Usuarios";
import Auditoria from "./pages/Auditoria";
import { Aviso, Cargando, Indicador, Insignia, Vacio } from "./components/Comunes";
import {
  cerrarSesionLocal,
  haySesion,
  obtenerPerfil,
  usePerfil,
} from "./services/autenticacion";
import type { PerfilUsuario } from "./services/autenticacion";
import { obtenerDashboard } from "./services/dashboard";
import { useAutoRefresco } from "./services/autoRefresco";
import type { DashboardDatos } from "./services/dashboard";
import type { Rol } from "./services/tipos";
import {
  aNumero,
  formatoFechaHora,
  formatoMoneda,
  formatoNumero,
  iniciales,
  mensajeError,
  textoRol,
} from "./services/utilidades";
import "./index.css";
import "./reportes.css";

interface OpcionMenu {
  nombre: string;
  ruta: string;
  Icono: LucideIcon;
  /** Roles que ven la opción. Si no se indica, la ven todos. */
  roles?: Rol[];
}

interface GrupoMenu {
  titulo: string;
  opciones: OpcionMenu[];
}

const ADMIN: Rol = "ADMINISTRADOR";
const VENDEDOR: Rol = "VENDEDOR";
const ENCARGADO: Rol = "ENCARGADO_INVENTARIO";

/** Mismos permisos que aplica el backend en core/constantes.py */
const gruposMenu: GrupoMenu[] = [
  {
    titulo: "General",
    opciones: [{ nombre: "Dashboard", ruta: "/dashboard", Icono: LayoutDashboard }],
  },
  {
    titulo: "Catálogo",
    opciones: [
      { nombre: "Productos", ruta: "/productos", Icono: Package },
      { nombre: "Categorías", ruta: "/categorias", Icono: Tags },
      { nombre: "Inventario", ruta: "/inventario", Icono: Warehouse },
    ],
  },
  {
    titulo: "Operación",
    opciones: [
      { nombre: "Ventas", ruta: "/ventas", Icono: ShoppingCart, roles: [ADMIN, VENDEDOR] },
      { nombre: "Compras", ruta: "/compras", Icono: ClipboardList, roles: [ADMIN, ENCARGADO] },
      { nombre: "Clientes", ruta: "/clientes", Icono: Users, roles: [ADMIN, VENDEDOR] },
      { nombre: "Proveedores", ruta: "/proveedores", Icono: Truck, roles: [ADMIN, ENCARGADO] },
    ],
  },
  {
    titulo: "Administración",
    opciones: [
      { nombre: "Usuarios", ruta: "/usuarios", Icono: ShieldCheck, roles: [ADMIN] },
      { nombre: "Auditoría", ruta: "/auditoria", Icono: ScrollText, roles: [ADMIN] },
    ],
  },
];

function visiblePara(opcion: OpcionMenu, rol: Rol): boolean {
  return !opcion.roles || opcion.roles.includes(rol);
}

/* ---------- Dashboard ---------- */

function Dashboard({ perfil }: { perfil: PerfilUsuario }) {
  const [datos, setDatos] = useState<DashboardDatos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const esAdmin = perfil.rol === ADMIN;
  const veVentas = esAdmin || perfil.rol === VENDEDOR;
  const veCompras = esAdmin || perfil.rol === ENCARGADO;

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) {
      setCargando(true);
      setError("");
    }

    try {
      setDatos(await obtenerDashboard(perfil.rol));
    } catch (errorApi: unknown) {
      if (!silencioso) setError(mensajeError(errorApi));
    } finally {
      setCargando(false);
    }
  }, [perfil.rol]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Se actualiza solo cada 30 segundos y al volver a la pestaña.
  useAutoRefresco(() => void cargar(true));

  const accionPrincipal =
    perfil.rol === VENDEDOR
      ? { texto: "Registrar venta", ruta: "/ventas" }
      : perfil.rol === ENCARGADO
        ? { texto: "Registrar compra", ruta: "/compras" }
        : { texto: "Ver ventas", ruta: "/ventas" };

  const accionSecundaria =
    perfil.rol === VENDEDOR
      ? { texto: "Ver clientes", ruta: "/clientes" }
      : perfil.rol === ENCARGADO
        ? { texto: "Ver inventario", ruta: "/inventario" }
        : { texto: "Ver productos", ruta: "/productos" };

  return (
    <div className="ts-pagina">
      <section className="ts-bienvenida">
        <div className="ts-bienvenida-texto">
          <span className="ts-etiqueta">{textoRol(perfil.rol).toUpperCase()}</span>
          <h1>Hola, {perfil.nombres.split(" ")[0]}</h1>
          <p>Este es el resumen de tu tienda. Los datos se muestran según los permisos de tu rol.</p>

          <div className="ts-acciones-rapidas">
            <Link to={accionPrincipal.ruta} className="ts-accion-rapida">
              {accionPrincipal.texto}
              <ArrowRight size={17} />
            </Link>
            <Link to={accionSecundaria.ruta} className="ts-accion-rapida ts-accion-neutra">
              {accionSecundaria.texto}
            </Link>
            <button
              type="button"
              className="ts-accion-rapida ts-accion-neutra"
              onClick={() => void cargar()}
              disabled={cargando}
            >
              <RefreshCw size={16} className={cargando ? "ts-girando" : ""} />
              Actualizar
            </button>
          </div>
        </div>

        <div className="ts-bienvenida-arte" aria-hidden="true">
          <div className="ts-chip-fondo">
            <Cpu size={64} strokeWidth={1.3} />
          </div>
        </div>
      </section>

      <Aviso tipo="error" texto={error} alCerrar={() => setError("")} />

      {cargando && !datos ? (
        <Cargando texto="Cargando el resumen" />
      ) : (
        datos && (
          <>
            <section className="ts-indicadores">
              <Indicador
                etiqueta="Productos activos"
                valor={formatoNumero(datos.productosActivos)}
                detalle="En el catálogo"
                Icono={Boxes}
                tono="azul"
              />
              <Indicador
                etiqueta="Stock bajo"
                valor={formatoNumero(datos.stockBajo.length)}
                detalle={datos.stockBajo.length === 0 ? "Todo en orden" : "Productos por reponer"}
                Icono={TriangleAlert}
                tono={datos.stockBajo.length === 0 ? "verde" : "ambar"}
              />
              {esAdmin && datos.inventario && (
                <Indicador
                  etiqueta="Valor del inventario"
                  valor={formatoMoneda(datos.inventario.valor_a_costo)}
                  detalle={`${formatoNumero(datos.inventario.unidades_en_stock)} unidades en stock`}
                  Icono={CircleDollarSign}
                  tono="cian"
                />
              )}
              {esAdmin && (
                <Indicador
                  etiqueta="Ventas de hoy"
                  valor={formatoMoneda(datos.ventasHoy?.total ?? 0)}
                  detalle={`${formatoNumero(datos.ventasHoy?.num_ventas ?? 0)} ventas registradas`}
                  Icono={Wallet}
                  tono="violeta"
                />
              )}
            </section>

            <section className="ts-paneles">
              <article className="ts-panel">
                <header className="ts-panel-cabecera">
                  <h2>Productos con stock bajo</h2>
                  <Link to="/inventario" className="ts-enlace">
                    Ver inventario <ArrowRight size={15} />
                  </Link>
                </header>

                {datos.stockBajo.length === 0 ? (
                  <Vacio
                    Icono={Boxes}
                    titulo="Sin alertas de stock"
                    texto="Ningún producto está por debajo de su stock mínimo."
                  />
                ) : (
                  <ul className="ts-lista">
                    {datos.stockBajo.slice(0, 6).map((p) => (
                      <li key={p.id_producto}>
                        <div>
                          <strong>{p.nombre}</strong>
                          <span>
                            {p.codigo} · {p.categoria}
                          </span>
                        </div>
                        <Insignia tono={p.stock === 0 ? "rojo" : "ambar"}>
                          {p.stock} / {p.stock_minimo}
                        </Insignia>
                      </li>
                    ))}
                  </ul>
                )}
              </article>

              {veVentas && (
                <article className="ts-panel">
                  <header className="ts-panel-cabecera">
                    <h2>Ventas recientes</h2>
                    <Link to="/ventas" className="ts-enlace">
                      Ver ventas <ArrowRight size={15} />
                    </Link>
                  </header>

                  {datos.ventasRecientes.length === 0 ? (
                    <Vacio Icono={Receipt} titulo="Sin ventas" texto="Aún no hay ventas registradas." />
                  ) : (
                    <ul className="ts-lista">
                      {datos.ventasRecientes.map((v) => (
                        <li key={v.id_venta}>
                          <div>
                            <strong>Venta #{v.id_venta}</strong>
                            <span>{formatoFechaHora(v.fecha)}</span>
                          </div>
                          <strong>{formatoMoneda(v.total)}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              )}

              {veCompras && (
                <article className="ts-panel">
                  <header className="ts-panel-cabecera">
                    <h2>Compras recientes</h2>
                    <Link to="/compras" className="ts-enlace">
                      Ver compras <ArrowRight size={15} />
                    </Link>
                  </header>

                  {datos.comprasRecientes.length === 0 ? (
                    <Vacio
                      Icono={ClipboardList}
                      titulo="Sin compras"
                      texto="Aún no hay compras registradas."
                    />
                  ) : (
                    <ul className="ts-lista">
                      {datos.comprasRecientes.map((c) => (
                        <li key={c.id_compra}>
                          <div>
                            <strong>Compra #{c.id_compra}</strong>
                            <span>{formatoFechaHora(c.fecha)}</span>
                          </div>
                          <strong>{formatoMoneda(aNumero(c.total))}</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              )}
            </section>
          </>
        )
      )}
    </div>
  );
}

/* ---------- Estructura general (menú lateral + contenido) ---------- */

function Estructura() {
  const navegar = useNavigate();
  const perfil = usePerfil();
  const [menuAbierto, setMenuAbierto] = useState(false);

  // Refresca el perfil con el servidor: si el rol cambió o el usuario fue inhabilitado, se nota aquí.
  useEffect(() => {
    if (!haySesion()) return;
    obtenerPerfil().catch(() => {
      /* el interceptor de api.ts ya cierra la sesión si el token venció */
    });
  }, []);

  if (!haySesion()) {
    return <Navigate to="/" replace />;
  }

  if (!perfil) {
    return (
      <main className="ts-pantalla-carga">
        <Cargando texto="Cargando tu sesión" />
      </main>
    );
  }

  function cerrarSesion() {
    cerrarSesionLocal();
    navegar("/", { replace: true });
  }

  return (
    <div className="ts-app">
      <aside className={`ts-lateral ${menuAbierto ? "ts-lateral-abierto" : ""}`}>
        <div className="ts-lateral-marca">
          <span className="marca-icono">
            <Cpu size={22} />
          </span>
          <span>
            Tech<span className="marca-cian">Store</span>
          </span>
        </div>

        <nav className="ts-nav" aria-label="Menú principal">
          {gruposMenu.map((grupo) => {
            const opciones = grupo.opciones.filter((o) => visiblePara(o, perfil.rol));
            if (opciones.length === 0) return null;

            return (
              <div key={grupo.titulo} className="ts-nav-grupo">
                <span className="ts-nav-titulo">{grupo.titulo}</span>
                {opciones.map(({ nombre, ruta, Icono }) => (
                  <NavLink
                    key={ruta}
                    to={ruta}
                    className={({ isActive }) =>
                      `ts-nav-enlace ${isActive ? "ts-nav-activo" : ""}`
                    }
                    onClick={() => setMenuAbierto(false)}
                  >
                    <Icono size={19} />
                    {nombre}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="ts-lateral-pie">
          <div className="ts-usuario">
            <span className="ts-avatar">{iniciales(`${perfil.nombres} ${perfil.apellidos}`)}</span>
            <div>
              <strong>
                {perfil.nombres.split(" ")[0]} {perfil.apellidos.split(" ")[0]}
              </strong>
              <span>{textoRol(perfil.rol)}</span>
            </div>
          </div>
          <button type="button" className="ts-salir" onClick={cerrarSesion}>
            <LogOut size={18} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {menuAbierto && (
        <button
          type="button"
          className="ts-velo"
          aria-label="Cerrar menú"
          onClick={() => setMenuAbierto(false)}
        />
      )}

      <div className="ts-principal">
        <div className="ts-barra-movil">
          <button type="button" onClick={() => setMenuAbierto((v) => !v)} aria-label="Abrir menú">
            {menuAbierto ? <X size={22} /> : <Menu size={22} />}
          </button>
          <span>
            Tech<span className="marca-cian">Store</span>
          </span>
        </div>

        <main className="ts-contenido">
          <Outlet context={perfil} />
        </main>
      </div>
    </div>
  );
}

/** Protege una ruta por rol. El backend también lo valida (403), esto solo evita pantallas vacías. */
function RutaRol({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const perfil = usePerfil();

  if (!perfil) return <Cargando texto="Verificando permisos" />;

  if (!roles.includes(perfil.rol)) {
    return (
      <div className="ts-pagina">
        <Vacio
          Icono={ShieldCheck}
          titulo="No tienes permiso para ver esta sección"
          texto="Tu rol no incluye acceso a este módulo. Si crees que es un error, consulta al administrador."
        />
      </div>
    );
  }

  return <>{children}</>;
}

function InicioDashboard() {
  const perfil = usePerfil();
  return perfil ? <Dashboard perfil={perfil} /> : <Cargando texto="Cargando" />;
}

function PaginaLogin() {
  // Si ya hay sesión, no tiene sentido mostrar el login.
  return haySesion() ? <Navigate to="/dashboard" replace /> : <Login />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PaginaLogin />} />

        <Route element={<Estructura />}>
          <Route path="/dashboard" element={<InicioDashboard />} />
          <Route path="/productos" element={<Productos />} />
          <Route path="/categorias" element={<Categorias />} />
          <Route path="/inventario" element={<Inventario />} />
          <Route
            path="/ventas"
            element={
              <RutaRol roles={[ADMIN, VENDEDOR]}>
                <Ventas />
              </RutaRol>
            }
          />
          <Route
            path="/compras"
            element={
              <RutaRol roles={[ADMIN, ENCARGADO]}>
                <Compras />
              </RutaRol>
            }
          />
          <Route
            path="/clientes"
            element={
              <RutaRol roles={[ADMIN, VENDEDOR]}>
                <Clientes />
              </RutaRol>
            }
          />
          <Route
            path="/proveedores"
            element={
              <RutaRol roles={[ADMIN, ENCARGADO]}>
                <Proveedores />
              </RutaRol>
            }
          />
          <Route
            path="/usuarios"
            element={
              <RutaRol roles={[ADMIN]}>
                <Usuarios />
              </RutaRol>
            }
          />
          <Route
            path="/auditoria"
            element={
              <RutaRol roles={[ADMIN]}>
                <Auditoria />
              </RutaRol>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to={haySesion() ? "/dashboard" : "/"} replace />} />
      </Routes>
    </BrowserRouter>
  );
}