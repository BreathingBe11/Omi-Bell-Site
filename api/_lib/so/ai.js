'use strict';
// AI suggestions for toolkit tools (the Role Architect's "Help me write this" etc.).
// Off unless ANTHROPIC_API_KEY is set in the deployment's environment (Vercel).
// Only the member's own saved tool data is sent; never their email or account details.
// Callers fall back to the tool's built-in library when this returns null.

const Anthropic = require('@anthropic-ai/sdk');

const MODEL = 'claude-opus-5-5';
let client = null;

function available() { return !!process.env.ANTHROPIC_API_KEY; }

// { system, prompt, schema } → parsed JSON object, or null on any failure.
// Longer jobs (a milestone narrative) pass their own max_tokens and timeout_ms.
async function structured({ system, prompt, schema, max_tokens: maxTokens, timeout_ms: timeoutMs }) {
  if (!available()) return null;
  if (!client) {
    const C = Anthropic.default || Anthropic;
    client = new C({ timeout: 25000, maxRetries: 1 });
  }
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens || 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: prompt }],
    }, timeoutMs ? { timeout: timeoutMs } : undefined);
    if (res.stop_reason !== 'end_turn') return null; // refusal, max_tokens, etc.
    const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
    return JSON.parse(text);
  } catch (e) {
    console.error('ai_suggestion_failed', e && (e.status || e.name), e && e.message);
    return null;
  }
}

module.exports = { available, structured, MODEL };
