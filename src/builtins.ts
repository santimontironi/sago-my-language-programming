import { toText, type Value } from "./values.js";

// Salida del programa. El intérprete la recibe de afuera para no depender de la
// consola: así se puede testear y usar en una página web.
export interface SagoIO {
  write(text: string): void;
}

// Función que ya viene con Sago: cuántos valores necesita y qué hace.
// Si no devuelve ningún valor, run da undefined.
interface Builtin {
  params: number;
  run(args: Value[], io: SagoIO): Value | undefined;
}

// Funciones incluidas, según el nombre con el que se llaman.
export const builtins = new Map<string, Builtin>([
  [
    "say",
    {
      params: 1,
      run([value], io) {
        io.write(toText(value) + "\n");
        return undefined;
      },
    },
  ],
]);
