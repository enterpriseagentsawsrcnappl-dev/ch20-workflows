import type { OpenApiOperation, OpenApiSchemaRef } from '../api/types';

function schemaLabel(schema: OpenApiSchemaRef): string {
  if (schema.$ref) return schema.$ref.split('/').pop() ?? 'object';
  if (schema.type === 'array' && schema.items) return `${schemaLabel(schema.items)}[]`;
  return schema.type ?? 'object';
}

/** Model name of the first 2xx response, e.g. "RunOut" or "TemplateOut[]". Null when there is none. */
export function responseSchemaName(op: OpenApiOperation): string | null {
  const responses = op.responses ?? {};
  const code = Object.keys(responses).find((c) => c.startsWith('2'));
  if (!code) return null;
  const content = responses[code]?.content;
  const schema = content?.['application/json']?.schema ?? (content ? Object.values(content)[0]?.schema : undefined);
  return schema ? schemaLabel(schema) : null;
}
