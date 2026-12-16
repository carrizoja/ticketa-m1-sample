/**
 * The webhook signing secret the verifier gives the reference app
 * (`STRIPE_WEBHOOK_SECRET`). Learners run their API with the same value,
 * or export their own secret as STRIPE_WEBHOOK_SECRET before running the
 * checkpoints, so both sides sign and verify with one secret.
 */
export declare const DEFAULT_WEBHOOK_SECRET = "whsec_ticketa_checkpoint";
export declare function webhookSecret(): string;
/**
 * A `Stripe-Signature` header for `payload`, built the way Stripe signs
 * webhooks: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<payload>">`,
 * keyed with the whole endpoint secret (including its `whsec_` prefix).
 */
export declare function signStripePayload(payload: string, secret: string, timestamp?: number): string;
