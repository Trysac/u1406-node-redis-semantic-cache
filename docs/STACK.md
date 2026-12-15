# Stack

## Used

| Tool | Purpose | Why |
|---|---|---|
| TypeScript (strict) | Language and type checking | Typed public API and declarations for consumers. |
| Node.js 20+ | Runtime | Native ES modules; the package requires Node.js 20 or newer. |
| Vitest + `@vitest/coverage-v8` | Tests and coverage | Runs the TypeScript test suites in `test/` and reports V8 coverage of `src/`. |
| ioredis (>=5, <6) | Real-Redis test only | The only allowed dependency; the library core does not import it. |

## Discarded

| Tool | Why not |
|---|---|
| None recorded | No rejected tools are recorded for this project yet. |

Add a row whenever a dependency or tool is added or rejected.
