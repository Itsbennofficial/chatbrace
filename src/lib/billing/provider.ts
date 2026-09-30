/**
 * The seam. Everything above this file talks in these types, so replacing
 * Paystack — with a merchant of record for EU VAT, say — is one new file.
 */

export type ChargeOutcome = "success" | "failed" | "pending";

export type SavedCard = {
  /** Reusable authorization. Only ever charged with `email` below. */
  code: string;
  /** Paystack: only the email that created an authorization can charge it. */
  email: string;
  brand: string | null;
  last4: string | null;
  exp: string | null;
};

export type ChargeResult = {
  outcome: ChargeOutcome;
  reference: string;
  amountCents: number;
  currency: string;
  /** Present only when the card can be charged again without the customer. */
  card: SavedCard | null;
  customerRef: string | null;
  /** Shown to the customer on failure. Never includes provider internals. */
  message: string | null;
  /** Our own metadata, echoed back — used to check a payment is who it claims. */
  metadata: Record<string, unknown>;
};

/**
 * An opened checkout. The browser completes it in Paystack's inline popup
 * with `accessCode` (amount and currency were fixed here, server-side, and
 * can't be changed from the page), or on the hosted page at `authorizationUrl`
 * if the popup script can't load.
 */
export type CheckoutStart = { authorizationUrl: string; accessCode: string; reference: string };

export interface BillingProvider {
  readonly id: "paystack";
  /** False when no secret key is configured. Checkout then refuses honestly. */
  readonly configured: boolean;
  startCheckout(input: {
    email: string;
    amountCents: number;
    currency: string;
    reference: string;
    callbackUrl: string;
    metadata: Record<string, unknown>;
  }): Promise<CheckoutStart>;
  /** Ask the provider what actually happened. The only source of truth. */
  verify(reference: string): Promise<ChargeResult>;
  chargeSavedCard(input: {
    card: Pick<SavedCard, "code" | "email">;
    amountCents: number;
    currency: string;
    reference: string;
    metadata: Record<string, unknown>;
  }): Promise<ChargeResult>;
  /** Over the exact bytes received — never a re-serialised JSON body. */
  verifyWebhook(rawBody: Buffer | string, signature: string | null): boolean;
}

export class BillingError extends Error {
  constructor(
    message: string,
    /** True when the request may or may not have reached the provider. */
    readonly retryable: boolean,
    readonly httpStatus: number | null = null,
    /** The provider has no transaction under this reference: nothing was charged. */
    readonly notFound = false
  ) {
    super(message);
    this.name = "BillingError";
  }
}
