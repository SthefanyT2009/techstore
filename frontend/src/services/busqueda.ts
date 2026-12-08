/**
 * Búsqueda en cualquier campo.
 *
 * `coincide` recibe lo que escribió la persona y todos los valores de un registro (nombre,
 * código, precio, estado...). Ignora mayúsculas y tildes, y si se escriben varias palabras
 * deben aparecer todas, aunque estén en campos distintos ("laptop activo", "juan 2026").
 */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function coincide(busqueda: string, valores: unknown[]): boolean {
  const palabras = normalizar(busqueda.trim()).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;

  const contenido = normalizar(
    valores
      .filter((valor) => valor !== null && valor !== undefined && valor !== "")
      .map((valor) => String(valor))
      .join(" ")
  );

  return palabras.every((palabra) => contenido.includes(palabra));
}