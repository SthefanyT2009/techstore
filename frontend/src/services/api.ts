import axios from "axios";

export const CLAVE_TOKEN = "techstore_token";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000",
  timeout: 10000,
  headers: {
    Accept: "application/json",
  },
});

api.interceptors.request.use((configuracion) => {
  const token = sessionStorage.getItem(CLAVE_TOKEN);

  if (token) {
    configuracion.headers.Authorization = `Bearer ${token}`;
  }

  return configuracion;
});

api.interceptors.response.use(
  (respuesta) => respuesta,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const esLogin = error.config?.url?.includes("/auth/login");

      // Token vencido o inválido: se limpia la sesión y se vuelve al login.
      if (error.response?.status === 401 && !esLogin) {
        sessionStorage.removeItem(CLAVE_TOKEN);
        if (window.location.pathname !== "/") {
          window.location.href = "/";
        }
      }

      console.error("Error de comunicación con TechStore:", {
        url: error.config?.url,
        baseURL: error.config?.baseURL,
        estadoHTTP: error.response?.status,
        respuesta: error.response?.data,
        mensaje: error.message,
      });
    } else {
      console.error("Error inesperado en TechStore:", error);
    }

    return Promise.reject(error);
  }
);

export default api;