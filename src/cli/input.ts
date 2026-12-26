import { readSync } from "node:fs";
import { isatty } from "node:tty";
import { MessageChannel, receiveMessageOnPort, Worker, type MessagePort } from "node:worker_threads";

const STDIN = 0;

// Conexión con el hilo que lee el teclado. Se crea recién con el primer ask.
let keyboard: { port: MessagePort; linesRead: Int32Array } | undefined;

// Espera una línea de la entrada y la devuelve. Da undefined si ya no hay más.
export function readLine(): string | undefined {
  return isatty(STDIN) ? readKeyboardLine() : readPipedLine();
}

// Con teclado lee otro hilo, porque readSync rompe las tildes en Windows.
function readKeyboardLine(): string | undefined {
  keyboard ??= startKeyboard();
  const { port, linesRead } = keyboard;
  while (true) {
    const seen = Atomics.load(linesRead, 0);
    const received = receiveMessageOnPort(port);
    if (received) return received.message;
    // Este hilo se queda quieto hasta que el otro avise que hay una línea nueva.
    Atomics.wait(linesRead, 0, seen);
  }
}

function startKeyboard() {
  const { port1, port2 } = new MessageChannel();
  const linesRead = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(new URL("./keyboard.js", import.meta.url), {
    workerData: { port: port2, linesRead },
    transferList: [port2],
  });
  // Al terminar el programa, el comando se cierra sin esperar a este hilo.
  worker.unref();
  return { port: port1, linesRead };
}

// Cuando la entrada es un archivo u otro programa, lee de a un byte para no
// llevarse parte de la línea siguiente.
function readPipedLine(): string | undefined {
  const bytes: number[] = [];
  const byte = Buffer.alloc(1);
  while (readByte(byte)) {
    if (byte[0] === "\n".charCodeAt(0)) return decodeLine(bytes);
    bytes.push(byte[0]);
  }
  return bytes.length > 0 ? decodeLine(bytes) : undefined;
}

// Devuelve false cuando la entrada se terminó.
function readByte(byte: Buffer): boolean {
  try {
    return readSync(STDIN, byte) > 0;
  } catch (error) {
    // En Windows, el final de la entrada puede llegar como un error.
    if ((error as NodeJS.ErrnoException).code === "EOF") return false;
    throw error;
  }
}

function decodeLine(bytes: number[]): string {
  return Buffer.from(bytes).toString("utf8").replace(/\r$/, "");
}
