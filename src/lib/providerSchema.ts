// Turns a Zod schema into the JSON Schema we send to the AI provider (SPEC §5.4).
// Structured-output engines support only a subset of JSON Schema, so we keep that subset and
// drop limits like pattern/minItems. Zod still enforces every limit after the response arrives.
import { z } from 'zod';

type JsonObject = Record<string, unknown>;

/** JSON Schema keywords that both Gemini and Anthropic structured output accept. */
const ALLOWED_KEYWORDS = new Set([
  'type',
  'properties',
  'required',
  'items',
  'enum',
  'anyOf',
  'description',
  'additionalProperties',
]);

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitize(node: unknown): unknown {
  if (!isObject(node)) return node;
  const result: JsonObject = {};

  for (const [key, value] of Object.entries(node)) {
    if (!ALLOWED_KEYWORDS.has(key)) continue;

    if (key === 'properties' && isObject(value)) {
      // Keys here are field names, not keywords: keep them all and sanitize each field's schema.
      const properties: JsonObject = {};
      for (const [name, child] of Object.entries(value)) properties[name] = sanitize(child);
      result.properties = properties;
    } else if (key === 'items') {
      result.items = sanitize(value);
    } else if (key === 'anyOf' && Array.isArray(value)) {
      result.anyOf = value.map(sanitize);
    } else {
      result[key] = value;
    }
  }

  // Anthropic strict mode needs every object closed and every property required.
  // Optional values are expressed as nullable (anyOf with null) instead.
  if (isObject(result.properties)) {
    result.required = Object.keys(result.properties);
    result.additionalProperties = false;
  }
  return result;
}

export function toProviderJsonSchema(schema: z.ZodType): JsonObject {
  const sanitized = sanitize(z.toJSONSchema(schema));
  if (!isObject(sanitized)) {
    throw new Error('Expected z.toJSONSchema() to return an object');
  }
  return sanitized;
}
