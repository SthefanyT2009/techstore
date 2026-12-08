import { useEffect, useState } from "react";
import api, { CLAVE_TOKEN } from "./api";
import type { Usuario } from "./tipos";

/** El perfil que devuelve el backend en /auth/login y /auth/me. */
export type PerfilUsuario = Usuario;

interface RespuestaLogin {
  access_token: string;
  token_type: string;
  usuario: PerfilUsuario;
}

const CLAVE_PERFIL = "techstore_perfil";

export function haySesion(): boolean {
  return Boolean(sessionStorage.getItem(CLAVE_TOKEN));
}

/** Perfil guardado al iniciar sesión (evita pedirlo al servidor en cada pantalla). */
export function perfilGuardado(): PerfilUsuario | null {
  if (!haySesion()) return null;

  try {
    const texto = sessionStorage.getItem(CLAVE_PERFIL);
    return texto ? (JSON.parse(texto) as PerfilUsuario) : null;
  } catch {
    return null;
  }
}

export function cerrarSesionLocal(): void {
  sessionStorage.removeItem(CLAVE_TOKEN);
  sessionStorage.removeItem(CLAVE_PERFIL);
}

/** POST /auth/login. Guarda el token y el perfil en sessionStorage. */
export async function iniciarSesion(usuario: string, password: string): Promise<PerfilUsuario> {
  const { data } = await api.post<RespuestaLogin>("/auth/login", { usuario, password });

  sessionStorage.setItem(CLAVE_TOKEN, data.access_token);
  sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(data.usuario));

  return data.usuario;
}

/** GET /auth/me. Refresca el perfil guardado con lo que hay en el servidor. */
export async function obtenerPerfil(): Promise<PerfilUsuario> {
  const { data } = await api.get<PerfilUsuario>("/auth/me");
  sessionStorage.setItem(CLAVE_PERFIL, JSON.stringify(data));
  return data;
}

/**
 * Devuelve el usuario autenticado (o null mientras se carga / si no hay sesión).
 * Si hay token pero no perfil guardado, lo pide a /auth/me.
 */
export function usePerfil(): PerfilUsuario | null {
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(perfilGuardado);

  useEffect(() => {
    if (perfil || !haySesion()) return;

    let activo = true;
    obtenerPerfil()
      .then((datos) => {
        if (activo) setPerfil(datos);
      })
      .catch(() => {
        // El interceptor de api.ts ya limpia la sesión si el token venció (401).
      });

    return () => {
      activo = false;
    };
  }, [perfil]);

  return perfil;
}