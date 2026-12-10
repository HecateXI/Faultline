/**
 * AI model choice per purpose and the price table used for the hard budget.
 *
 * Models and prices: docs/growth/PROVIDERS.md section D (claude-api skill, cached 2026-11-03, re-checked against the
 * public pricing page on 2026-12-10). Prices are USD per million tokens. The budget is in EUR: the conversion rate
 * is AI_USD_TO_EUR when set, otherwise 1.0 (deliberately conservative: it over-states EUR cost while 1 USD < 1 EUR).
 * A model without a price here is refused (we never call something we cannot budget).
 */
import type { AiPurpose } from '../types';

export const PRICE_VERSION = 'anthropic-2026-12-10';

export interface ModelPrice { input: number; output: number; cacheWrite: number; cacheRead: number }
export const MODEL_PRICES_USD: Readonly<Record<string, ModelPrice>> = Object.freeze({
  'claude-haiku-5-5': { input: 0.10, output: 0.50, cacheWrite: 0.125, cacheRead: 0.01 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheWrite: 2.50, cacheRead: 0.10 },
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.20 },
});

export interface PurposeConfig { model: string; effort: 'low' | 'medium' | 'high'; maxTokens: number; timeoutMs: number }
/** PROVIDERS.md D.2/D.3: Haiku for classification, Sonnet for drafts; explicit effort and max_tokens per task. */
const DEFAULTS: Record<AiPurpose, PurposeConfig> = {
  qualify: { model: 'claude-haiku-5-5', effort: 'low', maxTokens: 1500, timeoutMs: 60_000 },
  draft_message: { model: 'claude-sonnet-5-5', effort: 'medium', maxTokens: 4000, timeoutMs: 120_000 },
  classify_reply: { model: 'claude-haiku-5-5', effort: 'low', maxTokens: 512, timeoutMs: 45_000 },
  draft_reply: { model: 'claude-sonnet-5-5', effort: 'medium', maxTokens: 3000, timeoutMs: 120_000 },
};

/**
 * Per-purpose config. GROWTH_AI_MODEL_<PURPOSE> (e.g. GROWTH_AI_MODEL_DRAFT_MESSAGE=claude-opus-5-5) may switch the
 * model, but only to one in the price table.
 */
export function purposeConfig(purpose: AiPurpose): PurposeConfig {
  const base = DEFAULTS[purpose];
  const override = process.env[`GROWTH_AI_MODEL_${purpose.toUpperCase()}`]?.trim();
  return override && MODEL_PRICES_USD[override] ? { ...base, model: override } : base;
}

export function usdToEur(): number {
  const v = Number.parseFloat(process.env.AI_USD_TO_EUR ?? '');
  return Number.isFinite(v) && v > 0 && v < 5 ? v : 1;
}

export interface TokenUsage { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number }
export function costEur(model: string, u: TokenUsage): number {
  const p = MODEL_PRICES_USD[model];
  if (!p) throw new Error(`No price for model ${model}`);
  const usd = (u.inputTokens * p.input + u.outputTokens * p.output + u.cacheWriteTokens * p.cacheWrite + u.cacheReadTokens * p.cacheRead) / 1_000_000;
  return Math.round(usd * usdToEur() * 1e6) / 1e6;
}

/** Worst case before the call: input estimated at 1 token per 3 characters (as cache writes), output = max_tokens. */
export function estimateCostEur(model: string, inputChars: number, maxTokens: number): number {
  const inputTokens = Math.ceil(inputChars / 3) + 50;
  const p = MODEL_PRICES_USD[model];
  if (!p) throw new Error(`No price for model ${model}`);
  const usd = (inputTokens * Math.max(p.input, p.cacheWrite) + maxTokens * p.output) / 1_000_000;
  return Math.round(usd * usdToEur() * 1e6) / 1e6;
}
