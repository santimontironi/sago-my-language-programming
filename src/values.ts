// Valores que puede tener una variable mientras el programa se ejecuta.
// Una lista es un Array y un diccionario es un Map.
export type Value = number | string | boolean | Value[] | Map<string, Value>;

// Convierte un valor en el texto que se le muestra a la persona.
export function toText(value: Value): string {
  if (Array.isArray(value)) return `[${value.map(toInnerText).join(", ")}]`;
  if (value instanceof Map) {
    const entries = [...value].map(([key, item]) => `${toInnerText(key)}: ${toInnerText(item)}`);
    return `{${entries.join(", ")}}`;
  }
  return String(value);
}

// Igual que toText, pero los textos llevan comillas. Se usa dentro de las listas
// y los diccionarios, y para mostrar un valor en la consola interactiva.
export function toInnerText(value: Value): string {
  return typeof value === "string" ? JSON.stringify(value) : toText(value);
}

// Crea la copia que guarda un seal, que ya no se puede modificar. Se copia para
// que sellar una lista no afecte a la caja de donde salió.
export function sealedCopy(value: Value): Value {
  if (typeof value !== "object" || isSealed(value)) return value;
  if (Array.isArray(value)) return Object.freeze(value.map(sealedCopy)) as Value[];
  const entries = [...value].map(([key, item]): [string, Value] => [key, sealedCopy(item)]);
  return Object.freeze(new Map(entries));
}

// Dice si una lista o un diccionario está sellado. En un Map, freeze no impide
// los cambios: sirve como marca, y por eso hay que preguntar antes de modificar.
export function isSealed(container: Value[] | Map<string, Value>): boolean {
  return Object.isFrozen(container);
}

// Dice si existe esa posición de la lista o esa clave del diccionario.
export function hasItem(container: Value[] | Map<string, Value>, key: Value): boolean {
  if (container instanceof Map) return container.has(key as string);
  return Number.isInteger(key) && (key as number) >= 0 && (key as number) < container.length;
}
