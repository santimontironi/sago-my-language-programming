import { createInterface } from "node:readline";
import { ReadStream } from "node:tty";
import { workerData, type MessagePort } from "node:worker_threads";

// Hilo que lee el teclado. Manda cada línea al programa y lo despierta.
const { port, linesRead } = workerData as { port: MessagePort; linesRead: Int32Array };

function send(line: string | undefined): void {
  port.postMessage(line);
  Atomics.add(linesRead, 0, 1);
  Atomics.notify(linesRead, 0);
}

const lines = createInterface({ input: new ReadStream(0), terminal: false });
lines.on("line", send);
lines.on("close", () => send(undefined));
