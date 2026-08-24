#!/usr/bin/env node

/**
 * cua-driver-proxy.js
 *
 * A lightweight MCP stdio proxy that sanitizes CuaDriver's tool schemas to comply
 * with advanced language models that enforce strict JSON Schema validation.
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
 * which strict parsers reject. Replace it with a plain, fully-typed object schema.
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
 * Intelligent JSON Schema type inferencing for untyped properties.
 * Instead of blindly defaulting to "string", it checks structure clues:
 *  - properties / additionalProperties / patternProperties -> "object"
 *  - items -> "array"
 *  - minimum / maximum / multipleOf -> "integer"
 *  - otherwise -> "string"
 */
function inferType(schema) {
  if (!schema || typeof schema !== 'object') return 'string';
  if (schema.type) return schema.type;

  if (schema.properties || schema.additionalProperties !== undefined || schema.patternProperties) {
    return 'object';
  }
  if (schema.items) {
    return 'array';
  }
  if (schema.minimum !== undefined || schema.maximum !== undefined || schema.multipleOf !== undefined) {
    return 'integer';
  }
  return 'string';
}

/**
 * Sanitize a single tool's inputSchema so it passes strict validation:
 *
 *  1. Remove top-level anyOf / oneOf / allOf from the root of inputSchema.
 *     Advanced validation engines require root parameters to be a simple {"type":"object"}.
 *
 *  2. Replace the `target` parameter with a clean, flat object schema.
 *
 *  3. Ensure every property has an explicit "type" field (strict parsers reject
 *     untyped properties). Uses the `inferType` function to detect the best type.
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

    // Rule 3: ensure every property has an explicit "type" (with intelligent inference)
    for (const [name, schema] of Object.entries(properties)) {
      if (schema && typeof schema === 'object' && !schema.type) {
        properties[name] = { ...schema, type: inferType(schema) };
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
