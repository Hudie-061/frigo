// npm run worker: the Worker on this computer, with a KV that lives in memory.
// npm run worker -- --fake adds fake Apify, Lidl and Gemini. Then each visit to
// http://localhost:8787/__scheduled is one cron tick; ?days=15 moves the jobs' clock ahead.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { makeCode } from "./codes.mjs";
import { fakeUpstreams } from "./fake.mjs";
import { readSources, targetsBlock } from "./targets.mjs";
import worker, { createWorker } from "./worker.js";

const PORT = Number(process.env.PORT) || 8787;
const VARS = process.env.DEV_VARS || join(import.meta.dirname, ".dev.vars");
const ORIGINS = "http://localhost:5180,http://localhost:4173";
const FAKE = process.argv.includes("--fake");

if (!existsSync(VARS)) {
  writeFileSync(VARS, `ACCESS_CODES=${makeCode()}\nALLOWED_ORIGINS=${ORIGINS}\n`, { flag: "wx" });
  console.log(`Created ${VARS} with a test access code.`);
}

const data = new Map();
const STORE = {
  async get(key) {
    const entry = data.get(key);
    return entry && entry.expires > Date.now() ? entry.value : null;
  },
  async put(key, value, { expirationTtl } = {}) {
    data.set(key, { value: String(value), expires: expirationTtl ? Date.now() + expirationTtl * 1000 : Infinity });
  },
  async delete(key) {
    data.delete(key);
  },
};

// Read on every request, so removing a code can be tried without a restart.
function readEnv() {
  const env = { ALLOWED_ORIGINS: ORIGINS, STORE };
  for (const line of readFileSync(VARS, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (match) env[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  // Fake upstreams never see a real key.
  if (FAKE) Object.assign(env, { APIFY_TOKEN: "fake-token", GEMINI_API_KEY: "fake-key" });
  return env;
}

// With --fake the Worker takes the targets straight from the files and a clock that can be moved.
let ahead = 0;
let app = worker;
if (FAKE) {
  const block = targetsBlock(readSources());
  const targets = JSON.parse(block.slice(block.indexOf("{"), block.lastIndexOf("}") + 1));
  const now = () => Date.now() + ahead;
  const world = fakeUpstreams({ targets, now, recipeDelayMs: 1500 }); // long enough to see the app's loading state
  app = createWorker(undefined, { targets, now, fetch: world.fetch });
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (FAKE && url.pathname === "/__scheduled") {
      if (url.searchParams.has("days")) ahead = Number(url.searchParams.get("days")) * 86400000;
      const env = readEnv();
      await app.scheduled({}, env);
      const state = JSON.parse((await STORE.get("prices")) || "{}");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ status: state.status, updated: state.updated, round: state.round?.batches.length ?? null }));
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      if (size <= 1024 * 1024) chunks.push(chunk); // enough for the Worker to see it is too large
      size += chunk.length;
    }
    const headers = new Headers(Object.entries(req.headers).filter(([, value]) => typeof value === "string"));
    headers.set("CF-Connecting-IP", req.socket.remoteAddress || "");
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks);
    if (body) headers.set("Content-Length", String(body.length));
    const request = new Request(url, { method: req.method, headers, body });
    const response = await app.fetch(request, readEnv());
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error("dev worker:", error.message);
    res.writeHead(500).end();
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Worker on http://localhost:${PORT}${FAKE ? " (fake upstreams)" : ""}`));
