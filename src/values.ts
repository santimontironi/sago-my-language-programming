// Valores que puede tener una variable mientras el programa se ejecuta.
export type Value = number | boolean;

// Convierte un valor en el texto que se le muestra a la persona.
export function toText(value: Value): string {
  return String(value);
}
