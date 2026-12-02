import assert from 'node:assert/strict';
import test from 'node:test';
import { extractJsonObject, resolveAiConfig } from '../src/lib/slip-parser.ts';

test('resolveAiConfig defaults to Groq and auto-detects provider keys cleanly', () => {
  const empty = resolveAiConfig({});
  assert.equal(empty.provider, 'groq');
  assert.equal(empty.configured, false);
  assert.equal(empty.model, 'qwen/qwen3.8-27b');
  assert.equal(empty.baseUrl, 'https://api.groq.com/openai/v1');

  const groq = resolveAiConfig({ GROQ_API_KEY: 'gsk_test123' });
  assert.equal(groq.provider, 'groq');
  assert.equal(groq.configured, true);
  assert.equal(groq.apiKey, 'gsk_test123');

  const openrouter = resolveAiConfig({ OPENROUTER_API_KEY: 'sk-or-test' });
  assert.equal(openrouter.provider, 'openrouter');
  assert.equal(openrouter.configured, true);
  assert.equal(openrouter.model, 'openrouter/free');
  assert.equal(openrouter.baseUrl, 'https://openrouter.ai/api/v1');

  const custom = resolveAiConfig({
    AI_BASE_URL: 'http://localhost:11434/v1',
    AI_API_KEY: 'ollama',
    AI_MODEL: 'llama3.2-vision',
  });
  assert.equal(custom.provider, 'openai_compatible');
  assert.equal(custom.baseUrl, 'http://localhost:11434/v1');
  assert.equal(custom.model, 'llama3.2-vision');

  const gemini = resolveAiConfig({ GEMINI_API_KEY: 'gem_test' });
  assert.equal(gemini.provider, 'gemini');
  assert.equal(gemini.configured, true);
  assert.equal(gemini.model, 'gemini-2.5-flash');
});

test('extractJsonObject parses plain JSON, fenced JSON, and JSON wrapped in prose', () => {
  const plain = extractJsonObject('{"isSlip":true,"amount":145}');
  assert.equal(plain.isSlip, true);
  assert.equal(plain.amount, 145);

  const fenced = extractJsonObject('```json\n{"isSlip":true,"amount":250.5}\n```');
  assert.equal(fenced.amount, 250.5);

  const wrapped = extractJsonObject('นี่คือข้อมูลจากสลิปครับ:\n{"isSlip":false,"amount":0}\nขอบคุณครับ');
  assert.equal(wrapped.isSlip, false);

  const withThink = extractJsonObject('<think>analyzing slip...</think>\n{"isSlip":true,"amount":99}');
  assert.equal(withThink.isSlip, true);
  assert.equal(withThink.amount, 99);
});
