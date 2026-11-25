export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { ensureWorkers } = await import("./src/server/jobs/queue");
      await ensureWorkers();
    } catch (err) {
      console.error("[instrumentation] Failed to start pg-boss workers:", err);
    }
  }
}
