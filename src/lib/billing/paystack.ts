import { createHmac, timingSafeEqual } from "node:crypto";
import {
  BillingError,
  type BillingProvider, type ChargeResult, type SavedCard,
} from "./provider";

/**
 * The only module that reads PAYSTACK_SECRET_KEY.
 *
 * Paystack signs webhooks with that same secret key — there is no separate
 * webhook secret, whatever an env template might suggest. Base URL is
 * overridable so the whole billing path can run against a stub in tests.
 */
const BASE = (process.env.PAYSTACK_BASE_URL || "https://api.paystack.co").replace(/\/+$/, "");

type PaystackEnvelope<T> = { status: boolean; message: string; data: T };

type PaystackTransaction = {
  status?: string;
  reference?: string;
  amount?: number;
  currency?: string;
  gateway_response?: string;
  metadata?: unknown;
  customer?: { customer_code?: string; email?: string };
  authorization?: {
    authorization_code?: string;
    reusable?: boolean;
    brand?: string;
    last4?: string;
    exp_month?: string;
    exp_year?: string;
  };
};

/**
 * Only an explicit "success" is money received. The docs do not enumerate
 * every status, so anything unrecognised is PENDING — verified again before
 * any new attempt. Treating an unknown status as failed and retrying with a
 * fresh reference is how a customer gets charged twice.
 */
export function classify(status: string | undefined): ChargeResult["outcome"] {
  if (status === "success") return "success";
  if (status === "failed" || status === "abandoned" || status === "reversed") return "failed";
  return "pending";
}

function parseMetadata(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object") return raw as Record<string, unknown>;
  if (typeof raw === "string") {
    try {
      const v = JSON.parse(raw);
      return v && typeof v === "object" ? v : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function toResult(tx: PaystackTransaction, fallbackRef: string): ChargeResult {
  const auth = tx.authorization;
  const email = tx.customer?.email ?? null;
  // Store a card only when Paystack says it can be charged again AND we know
  // the email it is bound to. Otherwise renewal would fail months later.
  const card: SavedCard | null =
    auth?.reusable && auth.authorization_code && email
      ? {
          code: auth.authorization_code,
          email,
          brand: auth.brand ?? null,
          last4: auth.last4 ?? null,
          exp: auth.exp_month && auth.exp_year ? `${auth.exp_month}/${auth.exp_year}` : null,
        }
      : null;

  const outcome = classify(tx.status);
  return {
    outcome,
    reference: tx.reference ?? fallbackRef,
    amountCents: typeof tx.amount === "number" ? tx.amount : Number(tx.amount ?? 0),
    currency: (tx.currency ?? "").toUpperCase(),
    card,
    customerRef: tx.customer?.customer_code ?? null,
    message: outcome === "success" ? null : (tx.gateway_response ?? null),
    metadata: parseMetadata(tx.metadata),
  };
}

export class PaystackProvider implements BillingProvider {
  readonly id = "paystack" as const;
  #key: string;

  constructor(key = process.env.PAYSTACK_SECRET_KEY ?? "") {
    this.#key = key;
  }

  get configured() {
    return this.#key.length > 0;
  }

  async #call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    if (!this.configured) throw new BillingError("Payments aren't switched on yet.", false);
    let res: Response;
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.#key}`,
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      // Network failure or timeout: the charge MAY have happened. Retryable,
      // and every caller verifies the reference before trying anything new.
      throw new BillingError(`Payment provider unreachable: ${(err as Error).name}`, true);
    }

    const json = (await res.json().catch(() => null)) as PaystackEnvelope<T> | null;
    if (!res.ok || !json?.status) {
      // Logged in full server-side, never returned to a customer.
      console.error("[paystack]", method, path, res.status, json?.message);
      const message = json?.message ?? `Payment provider returned ${res.status}`;
      throw new BillingError(
        message,
        res.status >= 500 || res.status === 429,
        res.status,
        // Paystack answers an unknown reference with 400/404 "Transaction
        // reference not found". Only a verify can produce this, and it means
        // the charge never reached them.
        (res.status === 400 || res.status === 404) && /not found/i.test(message)
      );
    }
    return json.data;
  }

  async startCheckout(input: Parameters<BillingProvider["startCheckout"]>[0]) {
    const data = await this.#call<{ authorization_url: string; access_code: string; reference: string }>("POST", "/transaction/initialize", {
      email: input.email,
      // Subunit (cents), sent as a string as the API documents.
      amount: String(input.amountCents),
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
      // Card only: a reusable authorization is the whole point of checkout,
      // and bank/USSD payments do not produce one.
      channels: ["card"],
      metadata: JSON.stringify(input.metadata),
    });
    return { authorizationUrl: data.authorization_url, accessCode: data.access_code, reference: input.reference };
  }

  async verify(reference: string): Promise<ChargeResult> {
    const tx = await this.#call<PaystackTransaction>(
      "GET", `/transaction/verify/${encodeURIComponent(reference)}`
    );
    return toResult(tx, reference);
  }

  async chargeSavedCard(input: Parameters<BillingProvider["chargeSavedCard"]>[0]) {
    const tx = await this.#call<PaystackTransaction>("POST", "/transaction/charge_authorization", {
      authorization_code: input.card.code,
      email: input.card.email,
      amount: String(input.amountCents),
      currency: input.currency,
      reference: input.reference,
      metadata: JSON.stringify(input.metadata),
    });
    return toResult(tx, input.reference);
  }

  verifyWebhook(rawBody: Buffer | string, signature: string | null): boolean {
    if (!this.configured || !signature) return false;
    const expected = createHmac("sha512", this.#key).update(rawBody).digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature.trim().toLowerCase(), "utf8");
    // Constant-time, and the length check first — timingSafeEqual throws on
    // a length mismatch, which would turn a forged header into a 500.
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

let cached: PaystackProvider | null = null;
export function getBilling(): BillingProvider {
  cached ??= new PaystackProvider();
  return cached;
}
