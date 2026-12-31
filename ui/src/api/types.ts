// Types for the subset of the OpenAPI 3.1 document that the API reference renders.

export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface OpenApiSchemaRef {
  $ref?: string;
  type?: string;
  items?: OpenApiSchemaRef;
}

export interface OpenApiMediaType {
  schema?: OpenApiSchemaRef;
}

export interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  description?: string;
}

export interface OpenApiResponse {
  description?: string;
  content?: Record<string, OpenApiMediaType>;
}

export interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  description?: string;
  parameters?: OpenApiParameter[];
  requestBody?: { content?: Record<string, OpenApiMediaType> };
  responses?: Record<string, OpenApiResponse>;
}

export type OpenApiPathItem = Partial<Record<HttpMethod, OpenApiOperation>>;

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string; description?: string };
  paths?: Record<string, OpenApiPathItem>;
  tags?: { name: string; description?: string }[];
  components?: { schemas?: Record<string, unknown> };
}
