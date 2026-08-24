#!/usr/bin/env node

/**
 * cua-driver-proxy.js
 *
 * A lightweight MCP stdio proxy that sanitizes CuaDriver's tool schemas to comply
 * with Google Cloud Vertex AI / Gemini strict function-calling validation rules.
 *
 * See README.md for the full explanation of why this proxy is necessary.
 */

'use strict';

const { spawn, execSync } = require('child_process');
const readline = require('readline');

// Resolve the cua-driver binary: prefer an env override, then PATH lookup.
function resolveBinary() {
  if (process.env.CUA_DRIVER_BIN) {
    return process.env.CUA_DRIVER_BIN;
  }
  try {
    return execSync('which cua-driver', { encoding: 'utf8' }).trim();
  } catch (_) {
    // Fallback to common install location
    return `${process.env.HOME}/.local/bin/cua-driver`;
  }
}

const CUA_DRIVER = resolveBinary();

// ---------------------------------------------------------------------------
// Schema sanitization
// ---------------------------------------------------------------------------

/**
 * Flatten the `target` parameter used by click, drag, scroll, type_text, etc.
 * The original schema uses a oneOf/anyOf composition without a top-level type,
 * which Vertex AI rejects. Replace it with a plain, fully-typed object schema.
 */
const FIXED_TARGET_SCHEMA = {
  type: 'object',
  description: 'Exact capture/input target selected independently for each action.',
  properties: {
    kind: {
      type: 'string',
      enum: ['window', 'desktop'],
      description: 'The type of target.',
    },
    pid: {
      type: 'integer',
      description: 'Target process ID.',
    },
    window_id: {
      type: 'integer',
      description: 'Target window ID.',
    },
    display_id: {
      type: 'string',
      description: 'Display ID.',
    },
  },
  required: ['kind'],
};

/**
 * Sanitize a single tool's inputSchema so it passes Vertex AI validation:
 *
 *  1. Remove top-level anyOf / oneOf / allOf from the root of inputSchema.
 *     Vertex AI requires the parameters object to be a simple {"type":"object"}.
 *
 *  2. Replace the `target` parameter with a clean, flat object schema.
 *
 *  3. Ensure every property has an explicit "type" field (Vertex AI rejects
 *     untyped properties). Falls back to "string" when the type is unknown.
 */
function sanitizeTool(tool) {
  if (!tool.inputSchema) return tool;

  let changed = false;
  const inputSchema = { ...tool.inputSchema };

  // Rule 1: strip top-level compositions
  for (const key of ['anyOf', 'oneOf', 'allOf']) {
    if (inputSchema[key]) {
      delete inputSchema[key];
      changed = true;
    }
  }

  if (inputSchema.properties) {
    const properties = { ...inputSchema.properties };

    // Rule 2: replace target parameter
    if (properties.target) {
      properties.target = FIXED_TARGET_SCHEMA;
      changed = true;
    }

    // Rule 3: ensure every property has an explicit "type"
    for (const [name, schema] of Object.entries(properties)) {
      if (schema && typeof schema === 'object' && !schema.type) {
        properties[name] = { ...schema, type: 'string' };
        changed = true;
      }
    }

    if (changed) {
      inputSchema.properties = properties;
    }
  }

  return changed ? { ...tool, inputSchema } : tool;
}

/**
 * Intercept a tools/list JSON-RPC response and sanitize every tool schema.
 */
function maybeRewriteResponse(line) {
  try {
    const msg = JSON.parse(line);
    if (msg && msg.result && Array.isArray(msg.result.tools)) {
      msg.result.tools = msg.result.tools.map(sanitizeTool);
      return JSON.stringify(msg);
    }
  } catch (_) {
    // Not a JSON-RPC message; pass through as-is.
  }
  return line;
}

// ---------------------------------------------------------------------------
// Proxy stdio <-> cua-driver mcp
// ---------------------------------------------------------------------------

const child = spawn(CUA_DRIVER, ['mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });

child.on('error', (err) => {
  process.stderr.write(`cua-driver-proxy: failed to start ${CUA_DRIVER}: ${err.message}\n`);
  process.exit(1);
});

child.on('close', (code) => {
  process.exit(code ?? 0);
});

// stdin → child
const rlIn = readline.createInterface({ input: process.stdin, terminal: false });
rlIn.on('line', (line) => { if (line.trim()) child.stdin.write(line + '\n'); });
rlIn.on('close', () => child.stdin.end());

// child stdout → stdout (with schema rewriting)
const rlOut = readline.createInterface({ input: child.stdout, terminal: false });
rlOut.on('line', (line) => {
  if (line.trim()) process.stdout.write(maybeRewriteResponse(line) + '\n');
});

// child stderr → stderr (passthrough)
child.stderr.on('data', (data) => process.stderr.write(data));
