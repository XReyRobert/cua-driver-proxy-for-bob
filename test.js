/**
 * test.js
 *
 * Automated test suite to verify the CuaDriver MCP proxy.
 * Tests JSON-RPC handshakes, static schema sanitization rules,
 * and live integration tool calling.
 */

'use strict';

const { spawn } = require('child_process');
const readline = require('readline');
const path = require('path');

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

function runProxy() {
  const proxyPath = path.join(__dirname, 'cua-driver-proxy.js');
  const child = spawn(process.execPath, [proxyPath]);
  
  const rl = readline.createInterface({
    input: child.stdout,
    terminal: false
  });

  child.stderr.on('data', (data) => {
    console.error('[Proxy Stderr]:', data.toString().trim());
  });

  return { child, rl };
}

function sendRequest(child, msg) {
  child.stdin.write(JSON.stringify(msg) + '\n');
}

// ---------------------------------------------------------------------------
// Main test runner
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('🚀 Starting CuaDriver MCP Proxy Test Suite...\n');

  const { child, rl } = runProxy();
  let pendingRequests = new Map();
  let nextId = 1;

  // Wrap line reading in a callback to resolve pending JSON-RPC requests
  rl.on('line', (line) => {
    try {
      const resp = JSON.parse(line);
      if (resp && resp.id !== undefined) {
        const resolve = pendingRequests.get(resp.id);
        if (resolve) {
          pendingRequests.delete(resp.id);
          resolve(resp);
        }
      }
    } catch (e) {
      console.error('Failed to parse proxy response:', e);
    }
  });

  function callMethod(method, params = {}) {
    return new Promise((resolve) => {
      const id = nextId++;
      pendingRequests.set(id, resolve);
      sendRequest(child, {
        jsonrpc: '2.0',
        id,
        method,
        params
      });
    });
  }

  try {
    // -------------------------------------------------------------------------
    // Test 1: JSON-RPC Initialization Handshake
    // -------------------------------------------------------------------------
    console.log('⏳ Running Test 1: MCP Initialize Handshake...');
    const initResponse = await callMethod('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'mcp-proxy-test-suite', version: '1.0' }
    });

    if (initResponse.error) {
      throw new Error(`Initialize failed: ${JSON.stringify(initResponse.error)}`);
    }
    console.log('✅ Test 1 Passed: Initialize handshake succeeded!\n');

    // -------------------------------------------------------------------------
    // Test 2: Tools Listing & Schema Compliance
    // -------------------------------------------------------------------------
    console.log('⏳ Running Test 2: Fetching tools list & validating schemas...');
    const listResponse = await callMethod('tools/list');
    
    if (listResponse.error) {
      throw new Error(`tools/list failed: ${JSON.stringify(listResponse.error)}`);
    }

    const tools = listResponse.result ? listResponse.result.tools : [];
    if (!Array.isArray(tools) || tools.length === 0) {
      throw new Error('No tools returned by the proxy!');
    }

    console.log(`ℹ️ Received ${tools.length} tools. Checking schema constraints...`);

    let totalIssues = 0;

    for (const tool of tools) {
      const name = tool.name;
      const schema = tool.inputSchema;

      if (!schema) {
        console.warn(`⚠️ Warning: Tool '${name}' has no inputSchema.`);
        continue;
      }

      // Constraint 1: No top-level compositions (anyOf, oneOf, allOf) at inputSchema root
      for (const comp of ['anyOf', 'oneOf', 'allOf']) {
        if (schema[comp]) {
          console.error(`❌ Issue: Tool '${name}' has top-level '${comp}' at inputSchema root!`);
          totalIssues++;
        }
      }

      // Check parameter properties
      if (schema.properties) {
        for (const [propName, propSchema] of Object.entries(schema.properties)) {
          // Constraint 2: Every property must declare an explicit "type"
          if (!propSchema.type) {
            console.error(`❌ Issue: Tool '${name}' contains untyped property '${propName}'!`);
            totalIssues++;
          }

          // Constraint 3: The target property must be a clean, flat object schema
          if (propName === 'target') {
            if (propSchema.type !== 'object') {
              console.error(`❌ Issue: Tool '${name}' has target type '${propSchema.type}' (expected 'object')!`);
              totalIssues++;
            }
            if (propSchema.anyOf || propSchema.oneOf || propSchema.allOf) {
              console.error(`❌ Issue: Tool '${name}' has composition (anyOf/oneOf/allOf) nested inside target schema!`);
              totalIssues++;
            }
          }
        }
      }
    }

    if (totalIssues > 0) {
      throw new Error(`Validation failed with ${totalIssues} schema schema violations.`);
    }

    console.log('✅ Test 2 Passed: All tool schemas are 100% compliant with strict validation engines!\n');

    // -------------------------------------------------------------------------
    // Test 3: Live Integration Tool Calling
    // -------------------------------------------------------------------------
    console.log('⏳ Running Test 3: Executing live read-only tool call via proxy (get_screen_size)...');
    
    const callResponse = await callMethod('tools/call', {
      name: 'get_screen_size',
      arguments: {}
    });

    if (callResponse.error) {
      throw new Error(`Live tool call (get_screen_size) failed: ${JSON.stringify(callResponse.error)}`);
    }

    const content = callResponse.result ? callResponse.result.content : null;
    if (!Array.isArray(content) || content.length === 0) {
      throw new Error(`Unexpected tool call response format: ${JSON.stringify(callResponse.result)}`);
    }

    console.log('ℹ️ Screen size output:', content[0].text);
    console.log('✅ Test 3 Passed: Live tool call was successfully proxied and executed!\n');

    console.log('🎉 ALL TESTS PASSED SUCCESSFULLY! The proxy is completely ready for production.');
    child.kill();
    process.exit(0);

  } catch (error) {
    console.error('\n❌ TEST SUITE FAILED:', error.message);
    child.kill();
    process.exit(1);
  }
}

runTests();
