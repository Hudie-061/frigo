// Collects Colruyt and Delhaize prices through Apify, within a hard money limit.
//   node catalog/collect.mjs <round> --dry-run   plan and cost only, no network
//   node catalog/collect.mjs <round>             paid run of one round from queries.mjs
//   node catalog/collect.mjs --settle            free: read final run costs and the month's usage
// Raw results go to catalog/data/ (git-ignored). A saved run is never paid for again.
// The token is read as in the price probe and only ever goes into the Authorization header.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadToken, StopError } from "../probe/prices/probe.mjs";
import { ROUNDS } from "./queries.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(HERE, "data");
const API = "https://api.apify.com/v2";

export const BUDGET_USD = 3;
export const KEEP_USD = 1.5; // never leave less than this of the monthly free credit
export const PLACE_ID = 471; // Colruyt Etterbeek
export const CONCURRENCY = 4;
const EPS = 1e-9;

export const SHOPS = {
  colruyt: { actor: "studio-amba~colruyt-scraper", memoryMb: 1024, startUsd: 0.005, resultUsd: 0.002, minCapUsd: 0.1 },
  delhaize: { actor: "ratatoskr~delhaize-scraper", memoryMb: 512, startUsd: 0.00005, resultUsd: 0.0017, minCapUsd: 0.05 },
};

/** A run as described in queries.mjs, completed with input, cost estimate and hard cap. */
export function describeRun(run) {
  const shop = SHOPS[run.shop];
  const results = run.shop === "colruyt" ? run.max : run.max * run.terms.length;
  const expectedUsd = shop.startUsd + results * shop.resultUsd;
  const capUsd = Math.max(shop.minCapUsd, Math.ceil(expectedUsd * 110) / 100);
  const input =
    run.shop === "colruyt"
      ? {
          searchQuery: run.q,
          maxResults: run.max,
          language: "fr",
          placeId: PLACE_ID,
          proxyConfiguration: { useApifyProxy: true, apifyProxyGroups: ["RESIDENTIAL"], apifyProxyCountry: "BE" },
        }
      : { searchTerms: run.terms, maxItems: run.max, language: "fr", sendErrorReports: false };
  return {
    ...run,
    input,
    expectedUsd,
    capUsd,
    params: {
      maxTotalChargeUsd: capUsd,
      maxItems: results,
      memory: shop.memoryMb,
      timeout: 600,
      restartOnError: false,
      waitForFinish: 60,
    },
  };
}

// ---------- saved records ----------

export function readRecords(dir = DATA_DIR) {
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
  return names
    .filter((n) => n.endsWith(".json") && n !== "account.json")
    .map((n) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, n), "utf8"));
      } catch {
        // A damaged record must never look like "not run yet": that could pay twice.
        throw new StopError(`Damaged record ${n}: check Apify Console before any new run.`);
      }
    });
}

/** Settled cost, or the full cap while the cost is unknown. */
export const committedUsd = (r) => (r.phase === "rejected" ? 0 : Number.isFinite(r.costUsd) ? r.costUsd : r.capUsd);
export const spentUsd = (records) => records.reduce((sum, r) => sum + committedUsd(r), 0);

function save(record) {
  const file = path.join(DATA_DIR, `${record.key}.json`);
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(record, null, 1));
  fs.renameSync(`${file}.tmp`, file);
}

// ---------- API ----------

function client(token) {
  const redact = (t) => String(t).split(token).join("***");
  return async function api(method, pathname, { query, body } = {}) {
    const url = new URL(API + pathname);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, String(v));
    let response, json;
    try {
      response = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(100_000),
      });
      json = await response.json();
    } catch (e) {
      throw Object.assign(new Error(redact(`${method} ${pathname}: ${e.message}`)), { status: response?.status });
    }
    if (!response.ok) {
      const { type = "", message = "" } = json?.error ?? {};
      throw Object.assign(new Error(redact(`${method} ${pathname}: HTTP ${response.status} ${type} ${message}`)), {
        status: response.status,
      });
    }
    return json;
  };
}

async function readAccount(api) {
  const me = (await api("GET", "/users/me")).data;
  const limits = (await api("GET", "/users/me/limits")).data;
  const plan = me?.plan ?? {};
  if (String(plan.tier ?? plan.id ?? "").toUpperCase() !== "FREE" || plan.monthlyBasePriceUsd !== 0 || me?.isPaying) {
    throw new StopError("Stop: the account is not confirmed to be on the FREE plan.");
  }
  const caps = [plan.monthlyUsageCreditsUsd, limits?.limits?.maxMonthlyUsageUsd].filter(Number.isFinite);
  const usedUsd = limits?.current?.monthlyUsageUsd;
  if (!caps.length || !Number.isFinite(usedUsd)) throw new StopError("Stop: monthly limit or usage unknown.");
  // Only numbers are kept: the account answer also holds the e-mail and proxy password.
  return { allowanceUsd: Math.min(...caps), usedUsd };
}

const TERMINAL = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"]);

function chargedUsd(data, shop, items) {
  const fromItems = shop.startUsd + items * shop.resultUsd;
  return Math.max(fromItems, Number.isFinite(data?.usageTotalUsd) ? data.usageTotalUsd : 0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Free reads only: wait for the run, fetch its items, note the cost. */
async function collect(api, record) {
  let data;
  for (let i = 0; i < 15 && !TERMINAL.has(data?.status); i++) {
    data = (await api("GET", `/actor-runs/${record.runId}`, { query: { waitForFinish: 60 } })).data;
    if (!TERMINAL.has(data?.status)) await sleep(2000);
  }
  if (!TERMINAL.has(data?.status)) throw new Error(`${record.key}: still running, start the script again later.`);
  const items = await api("GET", `/datasets/${data.defaultDatasetId}/items`, { query: { clean: true, format: "json" } });
  await sleep(3000);
  data = (await api("GET", `/actor-runs/${record.runId}`)).data;
  Object.assign(record, {
    phase: "complete",
    runStatus: data.status,
    statusMessage: data.statusMessage ?? null,
    costUsd: chargedUsd(data, SHOPS[record.shop], items.length),
    usageTotalUsd: data.usageTotalUsd ?? null,
    items,
  });
  save(record);
  console.log(`  ${record.key}: ${data.status}, ${items.length} items, $${record.costUsd.toFixed(4)}`);
  if (data.status !== "SUCCEEDED") console.log(`  ${data.statusMessage ?? ""}`);
}

async function runRound(api, runs) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const queue = [];
  for (const run of runs) {
    const saved = readRecords().find((r) => r.key === run.key);
    if (!saved || saved.phase === "rejected") queue.push({ run });
    else if (saved.phase === "running") queue.push({ run, saved });
    else if (saved.phase === "starting") console.log(`! ${run.key}: unknown whether it started; not repeated.`);
  }
  console.log(`${queue.length} of ${runs.length} runs to do`);
  let stopped = false;
  let active = 0;

  async function start(run) {
    for (;;) {
      const account = await readAccount(api);
      // From here to save() there is no await, so parallel workers cannot both slip under the limit.
      const records = readRecords();
      const spent = spentUsd(records);
      const inFlight = spentUsd(records.filter((r) => r.phase === "running" || r.phase === "starting"));
      const fitsTask = spent + run.capUsd <= BUDGET_USD + EPS;
      const fitsAccount = account.allowanceUsd - account.usedUsd - inFlight - run.capUsd >= KEEP_USD - EPS;
      if (fitsTask && fitsAccount) {
        const record = {
          key: run.key, shop: run.shop, ids: run.ids, input: run.input, capUsd: run.capUsd,
          phase: "starting", startedAt: new Date().toISOString(), usedBeforeUsd: account.usedUsd,
        };
        fs.writeFileSync(path.join(DATA_DIR, `${run.key}.json`), JSON.stringify(record), { flag: "wx" });
        return record;
      }
      // Runs still in flight are counted at their full cap: wait for them to settle.
      if (inFlight === 0) {
        throw new StopError(
          `Stop: $${spent.toFixed(4)} counted, cap $${run.capUsd}, account used $${account.usedUsd.toFixed(4)}.`,
        );
      }
      await sleep(5000);
    }
  }

  async function execute({ run, saved }) {
    let record = saved;
    if (!record) {
      const file = path.join(DATA_DIR, `${run.key}.json`);
      if (fs.existsSync(file)) fs.rmSync(file); // only a "rejected" record reaches this point
      record = await start(run);
      try {
        const data = (await api("POST", `/actors/${SHOPS[run.shop].actor}/runs`, { query: run.params, body: run.input })).data;
        Object.assign(record, { phase: "running", runId: data.id, datasetId: data.defaultDatasetId });
        save(record);
      } catch (e) {
        const notStarted = e.status >= 400 && e.status < 500;
        save({ ...record, phase: notStarted ? "rejected" : "starting", error: e.message });
        if ([401, 402, 403].includes(e.status)) throw new StopError(e.message);
        throw e;
      }
    }
    await collect(api, record);
  }

  let failures = 0;
  async function worker() {
    while (!stopped && queue.length) {
      const job = queue.shift();
      active++;
      try {
        await execute(job);
        failures = 0;
      } catch (e) {
        console.log(`! ${job.run.key}: ${e.message}`);
        // No automatic retries; several failures in a row mean something is wrong.
        if (e instanceof StopError || ++failures >= 4) stopped = true;
      }
      active--;
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`Counted for this task: $${spentUsd(readRecords()).toFixed(5)} of $${BUDGET_USD}${stopped ? " (stopped)" : ""}`);
}

async function settle(api) {
  for (const record of readRecords().filter((r) => r.runId && r.phase === "complete")) {
    const data = (await api("GET", `/actor-runs/${record.runId}`)).data;
    record.usageTotalUsd = data.usageTotalUsd ?? null;
    record.chargedEventCounts = data.chargedEventCounts ?? null;
    record.costUsd = chargedUsd(data, SHOPS[record.shop], record.items.length);
    save(record);
  }
  const account = await readAccount(api);
  const records = readRecords();
  for (const shop of Object.keys(SHOPS)) {
    const own = records.filter((r) => r.shop === shop);
    console.log(`${shop}: ${own.length} runs, $${spentUsd(own).toFixed(5)}`);
  }
  console.log(`task: $${spentUsd(records).toFixed(5)}; account month usage: $${account.usedUsd.toFixed(5)} of $${account.allowanceUsd}`);
  fs.writeFileSync(path.join(DATA_DIR, "account.json"), JSON.stringify({ readAt: new Date().toISOString(), ...account }));
}

async function main(argv) {
  if (argv[0] === "--settle") return settle(client(loadToken()));
  const [round, flag] = argv;
  if (!ROUNDS[round] || (flag && flag !== "--dry-run") || argv.length > 2) {
    console.log(`Usage: node catalog/collect.mjs <${Object.keys(ROUNDS).join("|")}> [--dry-run] | --settle`);
    process.exitCode = 2;
    return;
  }
  const runs = ROUNDS[round].map(describeRun);
  if (flag === "--dry-run") {
    const saved = readRecords();
    const done = new Set(saved.filter((r) => r.phase !== "rejected").map((r) => r.key));
    let sum = 0;
    for (const r of runs) {
      if (done.has(r.key)) continue;
      sum += r.expectedUsd;
      const what = r.shop === "colruyt" ? `"${r.q}"` : r.terms.join("; ");
      console.log(`${r.key} max=${r.max} $${r.expectedUsd.toFixed(4)} (cap $${r.capUsd}) ${what}`);
    }
    const spent = spentUsd(saved);
    console.log(`\nAlready counted $${spent.toFixed(4)} + this round at most $${sum.toFixed(4)} = $${(spent + sum).toFixed(4)} (limit $${BUDGET_USD})`);
    if (spent + sum > BUDGET_USD) process.exitCode = 1;
    return;
  }
  await runRound(client(loadToken()), runs);
}

if (import.meta.main) {
  try {
    await main(process.argv.slice(2));
  } catch (e) {
    console.log(`! ${e.message}`);
    process.exitCode = 1;
  }
}
