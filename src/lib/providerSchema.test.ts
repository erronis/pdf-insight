import { describe, expect, it } from 'vitest';
import { toProviderJsonSchema } from './providerSchema';
import { AiExtractionSchema, FinalizeResultSchema } from './schema';

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Collects every schema node (objects reachable through properties, items and anyOf). */
function allNodes(node: unknown): JsonObject[] {
  if (!isObject(node)) return [];
  const nodes = [node];
  if (isObject(node.properties)) {
    for (const child of Object.values(node.properties)) nodes.push(...allNodes(child));
  }
  nodes.push(...allNodes(node.items));
  if (Array.isArray(node.anyOf)) {
    for (const option of node.anyOf) nodes.push(...allNodes(option));
  }
  return nodes;
}

const FORBIDDEN = [
  '$schema',
  '$ref',
  '$defs',
  'pattern',
  'format',
  'minItems',
  'maxItems',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'const',
];

describe.each([
  ['AiExtractionSchema', AiExtractionSchema],
  ['FinalizeResultSchema', FinalizeResultSchema],
])('toProviderJsonSchema(%s)', (_name, schema) => {
  const jsonSchema = toProviderJsonSchema(schema);
  const nodes = allNodes(jsonSchema);

  it('has no keywords that structured-output engines reject', () => {
    for (const node of nodes) {
      for (const keyword of FORBIDDEN) expect(node).not.toHaveProperty(keyword);
    }
  });

  it('closes every object and lists all its properties as required', () => {
    const objects = nodes.filter((node) => isObject(node.properties));
    expect(objects.length).toBeGreaterThan(0);
    for (const node of objects) {
      expect(node.additionalProperties).toBe(false);
      expect(node.required).toEqual(Object.keys(node.properties as JsonObject));
    }
  });

  it('keeps the field descriptions for the model', () => {
    expect(nodes.some((node) => typeof node.description === 'string')).toBe(true);
  });
});

describe('toProviderJsonSchema details', () => {
  const jsonSchema = toProviderJsonSchema(AiExtractionSchema);
  const properties = jsonSchema.properties as JsonObject;
  const document = (properties.document as JsonObject).properties as JsonObject;

  it('expresses nullable fields as anyOf with null', () => {
    expect(document.title).toMatchObject({ anyOf: [{ type: 'string' }, { type: 'null' }] });
  });

  it('keeps the document type enum', () => {
    expect(document.type).toMatchObject({
      enum: ['faktura', 'umowa', 'oferta', 'raport', 'inne'],
    });
  });

  it('describes the top-level fields of the brief', () => {
    expect(Object.keys(properties)).toEqual([
      'document',
      'summary',
      'keyPoints',
      'entities',
      'amounts',
      'dates',
      'keywords',
    ]);
  });
});
