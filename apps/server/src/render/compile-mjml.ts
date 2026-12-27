import { createRequire } from "node:module";
import { Worker } from "node:worker_threads";

// MJML compiles on a thread of its own, with a time and memory limit.
// Compiling is synchronous work whose cost depends on the markup and CSS
// it's given, and a hand-written design can be anything: on the main
// thread, one that takes long would hold up every other request, and the
// scheduler, until it finished.

/** How long one design may take. An ordinary one takes well under a second,
 * so this only ever stops one that wouldn't have been usable, even on a
 * small NAS. */
export const MJML_TIME_LIMIT_MS = 30_000;
const MJML_MEMORY_LIMIT_MB = 512;

export interface MjmlResult {
  html: string;
  /** MJML's own validation messages. */
  errors: { line: number; message: string }[];
}

export class DesignTooComplexError extends Error {
  constructor() {
    super("This design is too complex to render. Try fewer CSS rules and less nesting.");
    this.name = "DesignTooComplexError";
  }
}

// Plain JavaScript in a string, not a file of its own, so that it runs the
// same from src (tsx, Vitest) and from dist. Resolved from here because an
// eval'd worker resolves packages from the working directory.
//
// "soft" validation still returns best-effort HTML for malformed markup.
// ignoreIncludes (MJML 5's default, pinned here) stops a code design's
// <mj-include> reading files off the server.
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const loaded = require(workerData.mjmlPath);
const mjml2html = loaded.default ?? loaded;
parentPort.on("message", async (source) => {
  try {
    const { html, errors } = await mjml2html(source, { validationLevel: "soft", ignoreIncludes: true });
    parentPort.postMessage({ html, errors: errors.map((e) => ({ line: e.line, message: e.message })) });
  } catch (err) {
    parentPort.postMessage({ failure: err instanceof Error ? err.message : String(err) });
  }
});
`;

const mjmlPath = createRequire(import.meta.url).resolve("mjml");

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();

function startWorker(): Worker {
  const started = new Worker(WORKER_SOURCE, {
    eval: true,
    workerData: { mjmlPath },
    resourceLimits: { maxOldGenerationSizeMb: MJML_MEMORY_LIMIT_MB },
  });
  const forget = () => {
    if (worker === started) worker = null;
  };
  // Also keeps a failure between jobs from being an uncaught exception.
  started.on("error", forget);
  started.on("exit", forget);
  return started;
}

function compileNow(source: string, timeLimitMs: number): Promise<MjmlResult> {
  const current = (worker ??= startWorker());
  return new Promise((resolve, reject) => {
    const settle = (finish: () => void) => {
      clearTimeout(timer);
      current.off("message", onMessage);
      current.off("error", onError);
      current.off("exit", onExit);
      // An idle worker shouldn't keep the process (or a CLI command) open.
      current.unref();
      finish();
    };
    const onMessage = (reply: MjmlResult | { failure: string }) =>
      settle(() => ("failure" in reply ? reject(new Error(reply.failure)) : resolve(reply)));
    const onError = (err: Error & { code?: string }) =>
      settle(() => reject(err.code === "ERR_WORKER_OUT_OF_MEMORY" ? new DesignTooComplexError() : err));
    const onExit = () => settle(() => reject(new Error("The design renderer stopped unexpectedly")));
    const timer = setTimeout(() => {
      worker = null;
      settle(() => reject(new DesignTooComplexError()));
      void current.terminate();
    }, timeLimitMs);
    current.on("message", onMessage);
    current.on("error", onError);
    current.on("exit", onExit);
    current.ref();
    current.postMessage(source);
  });
}

/**
 * Compiles MJML to HTML, one design at a time. Rejects with MJML's own
 * error for markup it can't render at all, or a DesignTooComplexError past
 * the time or memory limit.
 */
export function compileMjml(source: string, timeLimitMs = MJML_TIME_LIMIT_MS): Promise<MjmlResult> {
  const result = queue.then(() => compileNow(source, timeLimitMs));
  queue = result.catch(() => undefined);
  return result;
}
