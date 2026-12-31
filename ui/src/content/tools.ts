export interface ToolEntry {
  name: string;
  version: string;
  category: 'Backend' | 'Database' | 'Agent and workflow' | 'Testing' | 'Frontend' | 'Build and runtime';
  role: string;
  /** Source of the version: pyproject.toml, ui/package.json, ui/package-lock.json or a Dockerfile / compose file. */
  source: string;
}

/** Every tool, library or framework this project uses. Versions are the pins in the repository. */
export const TOOLS: ToolEntry[] = [
  { name: 'Python', version: '3.12', category: 'Backend', role: 'Language of the API, the agent and the MCP server (requires-python >=3.12).', source: 'pyproject.toml; Dockerfile (python:3.12-slim)' },
  { name: 'FastAPI', version: '0.169.0', category: 'Backend', role: 'REST routes, request validation, Swagger UI at /docs and OpenAPI at /openapi.json.', source: 'pyproject.toml' },
  { name: 'Uvicorn', version: '0.38.0', category: 'Backend', role: 'ASGI server that runs app.main:app in the container.', source: 'pyproject.toml; Dockerfile' },
  { name: 'Pydantic', version: '2.14.4', category: 'Backend', role: 'Request and response models (TemplateIn, RunStartIn, DecisionIn and the *Out models).', source: 'pyproject.toml' },
  { name: 'pydantic-settings', version: '2.10.1', category: 'Backend', role: 'Settings class in app/config.py, read from WORKFLOW_ environment variables.', source: 'pyproject.toml' },
  { name: 'LangGraph', version: '1.3.6', category: 'Agent and workflow', role: 'StateGraph per template, interrupt() at approval gates, Command(resume=...) to continue, InMemorySaver checkpointer.', source: 'pyproject.toml' },
  { name: 'MCP Python SDK (FastMCP)', version: '1.30.0', category: 'Agent and workflow', role: 'Exposes five workflow tools over stdio in app/mcp_server.py.', source: 'pyproject.toml' },
  { name: 'psycopg (binary)', version: '3.3.11', category: 'Database', role: 'PostgresStore connects to PostgreSQL and keeps records as JSONB in one table.', source: 'pyproject.toml' },
  { name: 'PostgreSQL with pgvector image', version: '16 (pgvector/pgvector:pg16)', category: 'Database', role: 'Database service in docker-compose.yml. The records table uses JSONB; no vector column is used by this project.', source: 'docker-compose.yml' },
  { name: 'boto3', version: '1.40.0', category: 'Backend', role: 'Used only by BedrockSummarizer when WORKFLOW_MODEL_PROVIDER=bedrock. That branch is not exercised by tests.', source: 'pyproject.toml; app/llm.py' },
  { name: 'pytest', version: '8.4.1', category: 'Testing', role: 'Unit tests in tests/unit (60 tests, no network, no AWS credentials).', source: 'pyproject.toml [test]' },
  { name: 'httpx', version: '0.29.0', category: 'Testing', role: 'Installed for FastAPI TestClient in tests/unit/test_api.py, which uses it internally.', source: 'pyproject.toml [test]' },
  { name: 'pytest-cov', version: '6.2.1', category: 'Testing', role: 'Line coverage of app/.', source: 'pyproject.toml [test]' },
  { name: 'React', version: '18.3.1', category: 'Frontend', role: 'UI components and pages in ui/src.', source: 'ui/package-lock.json' },
  { name: 'React Router', version: '7.18.8', category: 'Frontend', role: 'Client-side routes for the left menu.', source: 'ui/package-lock.json' },
  { name: 'Vite', version: '7.3.8', category: 'Build and runtime', role: 'Dev server and build. Proxies /v1, /health, /openapi.json and /docs to the API.', source: 'ui/package-lock.json; ui/vite.config.ts' },
  { name: 'TypeScript', version: '5.9.3', category: 'Frontend', role: 'Type checking of the UI before the build.', source: 'ui/package-lock.json' },
  { name: 'Vitest and Testing Library', version: '3.2.7', category: 'Testing', role: 'Offline UI tests (jsdom); no backend is needed.', source: 'ui/package-lock.json' },
  { name: 'Docker and Docker Compose', version: 'Compose specification (no version key)', category: 'Build and runtime', role: 'Runs the API, PostgreSQL and the UI together on ports 19020, 25020 and 18020.', source: 'docker-compose.yml' },
  { name: 'Node.js', version: '22 (node:22-alpine)', category: 'Build and runtime', role: 'Builds and serves the UI in its container.', source: 'ui/Dockerfile' },
];
