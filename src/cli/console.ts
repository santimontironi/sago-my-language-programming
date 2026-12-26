import type { SagoIO } from "../builtins.js";
import { formatError, SagoError } from "../errors.js";
import { readLine } from "./input.js";

// Conecta say y ask con la consola.
export const consoleIO: SagoIO = {
  write(text) {
    process.stdout.write(text);
  },
  read(prompt) {
    process.stdout.write(prompt);
    return readLine();
  },
};

// Muestra un error del programa que está en source.
export function showError(error: unknown, source: string): void {
  // Si no es un SagoError, la falla es del propio Sago y no del programa.
  console.error(
    error instanceof SagoError
      ? formatError(error, source)
      : "Something went wrong inside Sago. It's not a mistake in your program.",
  );
}
