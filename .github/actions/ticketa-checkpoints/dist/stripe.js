import { createHmac } from 'node:crypto';
/**
 * The webhook signing secret the verifier gives the reference app
 * (`STRIPE_WEBHOOK_SECRET`). Learners run their API with the same value,
 * or export their own secret as STRIPE_WEBHOOK_SECRET before running the
 * checkpoints, so both sides sign and verify with one secret.
 */
export const DEFAULT_WEBHOOK_SECRET = 'whsec_ticketa_checkpoint';
export function webhookSecret() {
    return process.env.STRIPE_WEBHOOK_SECRET || DEFAULT_WEBHOOK_SECRET;
}
/**
 * A `Stripe-Signature` header for `payload`, built the way Stripe signs
 * webhooks: `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<payload>">`,
 * keyed with the whole endpoint secret (including its `whsec_` prefix).
 */
export function signStripePayload(payload, secret, timestamp = Math.floor(Date.now() / 1000)) {
    const signature = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
    return `t=${timestamp},v1=${signature}`;
}
