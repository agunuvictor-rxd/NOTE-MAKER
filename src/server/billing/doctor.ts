import { getPlanPrice, type BillingCycle } from "@/lib/config";
import { loadDotEnv } from "./load-dot-env";

type Status = "pass" | "fail" | "warn";

interface CheckResult {
  status: Status;
  message: string;
}

const results: CheckResult[] = [];

function pass(message: string): void {
  results.push({ status: "pass", message });
}
function fail(message: string): void {
  results.push({ status: "fail", message });
}
function warn(message: string): void {
  results.push({ status: "warn", message });
}

function checkKey(name: string, expectedPrefix: string, mode: "TEST" | "LIVE"): boolean {
  const value = process.env[name];
  if (!value) {
    fail(`${name} is empty - Dashboard > Settings > API Keys, copy the ${mode} key`);
    return false;
  }
  if (!value.startsWith(expectedPrefix)) {
    fail(`${name} does not start with ${expectedPrefix} - the dashboard may be showing v4 Client ID/Secret instead of v3 API keys`);
    return false;
  }
  const isTest = value.includes("_TEST-");
  const label = isTest ? "TEST" : "LIVE";
  if (mode === "TEST" && !isTest) {
    warn(`${name} is a LIVE key while running ${nodeEnv()} - checkout would charge real money`);
    return true;
  }
  if (mode === "LIVE" && isTest) {
    warn(`${name} is a TEST key while running production - real payments will not work`);
    return true;
  }
  pass(`${name} set (${label})`);
  return true;
}

function nodeEnv(): string {
  return process.env.NODE_ENV ?? "development";
}

function flutterwaveApiBaseUrl(): string {
  return (
    process.env.FLUTTERWAVE_API_BASE_URL ?? "https://api.flutterwave.com"
  ).replace(/\/+$/, "");
}

async function probeApi(secretKey: string): Promise<boolean> {
  try {
    const response = await fetch(
      `${flutterwaveApiBaseUrl()}/v3/payment-plans?page=1`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    if (response.status === 401 || response.status === 403) {
      fail("Flutterwave API rejected FLUTTERWAVE_SECRET_KEY (HTTP 401/403) - wrong or revoked key");
      return false;
    }
    if (!response.ok) {
      fail(`Flutterwave API probe returned HTTP ${response.status}`);
      return false;
    }
    pass("FLUTTERWAVE_SECRET_KEY accepted by api.flutterwave.com");
    return true;
  } catch (err) {
    fail(`Could not reach api.flutterwave.com: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

async function fetchPlan(secretKey: string, planId: number): Promise<{ name?: string; amount?: number; currency?: string; interval?: string } | null> {
  try {
    const response = await fetch(
      `${flutterwaveApiBaseUrl()}/v3/payment-plans/${planId}`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as { data?: { name?: string; amount?: number; currency?: string; interval?: string } };
    return body.data ?? null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  loadDotEnv();

  console.log("NoteScan Flutterwave configuration doctor");
  console.log(`NODE_ENV=${nodeEnv()}\n`);

  const expectLive = nodeEnv() === "production";
  const mode: "TEST" | "LIVE" = expectLive ? "LIVE" : "TEST";

  checkKey("FLUTTERWAVE_PUBLIC_KEY", "FLWPUBK", mode);
  const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;
  const secretOk = checkKey("FLUTTERWAVE_SECRET_KEY", "FLWSECK", mode);

  const secretHash = process.env.FLUTTERWAVE_SECRET_HASH;
  if (!secretHash) {
    fail("FLUTTERWAVE_SECRET_HASH is empty - generate one (openssl rand -hex 24) and paste the same value into Dashboard > Settings > Webhooks");
  } else if (secretHash.length < 32) {
    warn("FLUTTERWAVE_SECRET_HASH is short (<32 chars); prefer a long random value");
  } else {
    pass("FLUTTERWAVE_SECRET_HASH configured");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) {
    fail("NEXT_PUBLIC_APP_URL is empty - post-checkout redirect will break");
  } else if (appUrl.endsWith("/")) {
    warn("NEXT_PUBLIC_APP_URL has a trailing slash");
  } else {
    pass(`NEXT_PUBLIC_APP_URL set (${appUrl})`);
  }

  let apiReachable = false;
  if (secretOk && secretKey) {
    apiReachable = await probeApi(secretKey);
  }

  const planVars: Array<[string, "PLUS" | "UNLIMITED", BillingCycle]> = [
    ["FLUTTERWAVE_PLAN_PLUS_MONTHLY", "PLUS", "MONTHLY"],
    ["FLUTTERWAVE_PLAN_PLUS_YEARLY", "PLUS", "YEARLY"],
    ["FLUTTERWAVE_PLAN_UNLIMITED_MONTHLY", "UNLIMITED", "MONTHLY"],
    ["FLUTTERWAVE_PLAN_UNLIMITED_YEARLY", "UNLIMITED", "YEARLY"],
  ];

  for (const [envVar, tier, cycle] of planVars) {
    const raw = process.env[envVar];
    if (!raw) {
      warn(`${envVar} not set - ${tier}/${cycle} checkout degrades to a one-time charge`);
      continue;
    }
    const planId = Number.parseInt(raw, 10);
    if (!Number.isInteger(planId) || planId <= 0) {
      fail(`${envVar}="${raw}" is not a valid plan ID`);
      continue;
    }
    if (!apiReachable) {
      warn(`${envVar}=${planId} set, but skipped remote validation (API unavailable)`);
      continue;
    }
    const remote = await fetchPlan(secretKey as string, planId);
    if (!remote) {
      fail(`${envVar}=${planId}: Flutterwave has no payment plan with this ID`);
      continue;
    }
    const expectedAmount = getPlanPrice(tier, cycle) / 100;
    const expectedInterval = cycle === "YEARLY" ? "annually" : "monthly";
    const problems: string[] = [];
    if (remote.amount !== undefined && Math.abs(remote.amount - expectedAmount) > 0.01) {
      problems.push(`amount is ${remote.amount}, config expects ${expectedAmount}`);
    }
    if (remote.currency && remote.currency !== "NGN") {
      problems.push(`currency is ${remote.currency}, expected NGN`);
    }
    if (remote.interval && remote.interval !== expectedInterval) {
      problems.push(`interval is ${remote.interval}, expected ${expectedInterval}`);
    }
    if (problems.length > 0) {
      fail(`${envVar}=${planId} mismatched: ${problems.join("; ")}. Re-run billing:provision-plans.`);
    } else {
      pass(`${envVar}=${planId} matches pricing config (${tier}/${cycle})`);
    }
  }

  console.log("");
  for (const r of results) {
    const icon = r.status === "pass" ? "[PASS]" : r.status === "warn" ? "[WARN]" : "[FAIL]";
    console.log(`${icon} ${r.message}`);
  }

  const failures = results.filter((r) => r.status === "fail").length;
  const warnings = results.filter((r) => r.status === "warn").length;
  console.log(`\n${failures} failure(s), ${warnings} warning(s)`);

  if (failures > 0) {
    console.log("\nNext steps:");
    console.log("1. Dashboard > Settings > API Keys - use the v3 view (Public/Private/Encryption keys). If you see Client ID + Secret only, that is v4; switch views to copy v3 keys.");
    console.log("2. Paste TEST keys into .env for development.");
    console.log("3. Dashboard > Settings > Webhooks - set URL https://<your-host>/api/webhooks/flutterwave and paste the exact FLUTTERWAVE_SECRET_HASH value.");
    console.log("4. Run npm run billing:provision-plans, then paste the printed IDs into .env.");
    process.exitCode = 1;
  }
}

const invokedDirectly =
  !!process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("doctor.ts");

if (invokedDirectly) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
