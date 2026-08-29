import { getPlanPrice, PLANS, type BillingCycle } from "@/lib/config";
import { loadDotEnv } from "./load-dot-env";

const PAID_TIERS = ["PLUS", "UNLIMITED"] as const;
const CYCLES = ["MONTHLY", "YEARLY"] as const;

const INTERVALS: Record<BillingCycle, "monthly" | "annually"> = {
  MONTHLY: "monthly",
  YEARLY: "annually",
};

interface FlutterwavePlan {
  id: number;
  name: string;
}

function planName(tier: (typeof PAID_TIERS)[number], cycle: BillingCycle): string {
  return `notescan-${tier.toLowerCase()}-${cycle.toLowerCase()}`;
}

function envVarName(tier: (typeof PAID_TIERS)[number], cycle: BillingCycle): string {
  return `FLUTTERWAVE_PLAN_${tier}_${cycle}`;
}

function flutterwaveApiBaseUrl(): string {
  return (
    process.env.FLUTTERWAVE_API_BASE_URL ??
    "https://api.flutterwave.com"
  ).replace(/\/+$/, "");
}

async function flutterwaveRequest(
  path: string,
  init?: RequestInit
): Promise<Record<string, unknown>> {
  const secretKey = process.env.FLUTTERWAVE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "FLUTTERWAVE_SECRET_KEY is not configured. Set it in .env before provisioning plans."
    );
  }
  const response = await fetch(`${flutterwaveApiBaseUrl()}/v3/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await response.json()) as Record<string, unknown>;
  if (!response.ok || body.status !== "success") {
    throw new Error(
      `Flutterwave ${path} failed (${response.status}): ${JSON.stringify(body)}`
    );
  }
  return body;
}

async function listAllPlans(): Promise<FlutterwavePlan[]> {
  const plans: FlutterwavePlan[] = [];
  for (let page = 1; page <= 10; page++) {
    const body = await flutterwaveRequest(`payment-plans?page=${page}`);
    const data = Array.isArray(body.data) ? (body.data as FlutterwavePlan[]) : [];
    if (data.length === 0) break;
    plans.push(...data);
    if (data.length < 20) break;
  }
  return plans;
}

export async function provisionPaymentPlans(): Promise<void> {
  loadDotEnv();
  console.log("Fetching existing Flutterwave payment plans...");
  const existingPlans = await listAllPlans();
  const existingNames = new Set(existingPlans.map((plan) => plan.name));

  const envLines: string[] = [];

  for (const tier of PAID_TIERS) {
    for (const cycle of CYCLES) {
      const name = planName(tier, cycle);
      const envVar = envVarName(tier, cycle);

      if (existingNames.has(name)) {
        const existing = existingPlans.find((plan) => plan.name === name);
        console.log(`= ${name} already exists (id: ${existing?.id})`);
        envLines.push(`${envVar}=${existing?.id ?? ""}`);
        continue;
      }

      const amountInSmallestUnit = getPlanPrice(tier, cycle);
      if (amountInSmallestUnit <= 0) {
        throw new Error(`Configured price for ${tier}/${cycle} must be positive.`);
      }

      const created = await flutterwaveRequest("payment-plans", {
        method: "POST",
        body: JSON.stringify({
          amount: amountInSmallestUnit / 100,
          name,
          interval: INTERVALS[cycle],
          currency: PLANS[tier].currency,
        }),
      });

      const data = created.data as FlutterwavePlan | undefined;
      console.log(`+ Created ${name} (id: ${data?.id})`);
      envLines.push(`${envVar}=${data?.id ?? ""}`);
    }
  }

  console.log("");
  console.log("Add the following to your .env and restart the app:");
  for (const line of envLines) {
    console.log(line);
  }
}

const invokedDirectly =
  !!process.argv[1] &&
  process.argv[1].replace(/\\/g, "/").endsWith("provision-plans.ts");

if (invokedDirectly) {
  provisionPaymentPlans().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
