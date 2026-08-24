# CuaDriver Schema-Compliance Proxy for IBM Bob

A high-performance Node.js Model Context Protocol (MCP) proxy designed to make the [CuaDriver](https://github.com/trycua/cua) computer-use automation engine completely compatible with **IBM Bob** when routed to advanced language models that enforce strict JSON Schema validation.

> **Note:** This proxy, alongside its automated schema restructuring rules, was authored, tested, and integrated by **IBM Bob** itself to dynamically fix backend validation errors.

> **Disclaimer:** This code is not affiliated with, sponsored by, or endorsed in any way by IBM.

---

## 🚀 Quick Setup & Installation

- **For Humans**: Check out the **[User Installation Guide (INSTALL.md)](INSTALL.md)** to see how you can configure everything manually or set it up in one click by instructing Bob!
- **For AI Agents (like Bob)**: Check out the **[Agent Deployment Guide (AGENTS.md)](AGENTS.md)** for step-by-step instructions on how to safely install, configure, and verify this proxy on a user's machine.

---

## Why This Proxy is Necessary

IBM Bob uses intelligent model routing, meaning your session model can vary automatically depending on the task complexity and context. Certain advanced model backends enforce extremely strict JSON Schema validation rules on all registered MCP tools to guarantee reliable function calling.

Standard implementations of CuaDriver fail this strict validation and trigger `MCP error -32000` due to three specific non-compliant schema patterns:

1. **Untyped Parameter Properties**: The schema validation engine requires that *every* parameter in a tool's `properties` declaration must have an explicit `"type"` field. CuaDriver's `set_config` tool declares its `value` parameter without a type.
2. **Untyped Nested Compositions**: The `target` parameter (used in tools like `click`, `drag`, `scroll`, `type_text`, etc.) is declared using a complex `anyOf` and `oneOf` structure without a top-level `"type": "object"`, which strict parsers reject.
3. **Top-Level Composition Wrappers**: The `browser_prepare` tool declares an `anyOf` constraint block directly at the root level of its `inputSchema` parameters. The validation engine rejects this, expecting a simple flat `"type": "object"` structure at the root of the parameter schema.

This proxy acts as a lightweight middleware that intercepts CuaDriver's tool lists and dynamically sanitizes the JSON schemas on the fly before passing them to the agent client.

## Features

- **Transparent Stdout/Stdin Proxying**: Forwards standard JSON-RPC traffic between Bob and CuaDriver without overhead.
- **On-the-Fly Schema Sanitization**:
  - Automatically flattens complex nested `target` objects into a clean, fully-typed flat parameter schema.
  - Automatically assigns a fallback `"type": "string"` to any untyped properties.
  - Strips top-level `anyOf`/`oneOf`/`allOf` wrappers from root `inputSchema` objects (e.g., in `browser_prepare`).
- **Standard Node.js Implementation**: Standalone, dependencies-free executable script.

## Setup & Configuration

### 1. Place the Proxy Script
Save the `cua-driver-proxy.js` script in your local binary path (e.g., `~/.local/bin/cua-driver-proxy.js`) and make it executable:

```bash
chmod +x ~/.local/bin/cua-driver-proxy.js
```

### 2. Configure global MCP settings
Update your global Bob MCP configuration file at `~/.bob/settings/mcp.json` to point to the proxy wrapper rather than the direct native binary:

```json
{
  "mcpServers": {
    "cua-driver": {
      "command": "/Users/xav/.local/bin/cua-driver-proxy.js",
      "args": [],
      "disabled": false
    }
  }
}
```

Once saved, Bob will immediately hot-reload the configuration and load all CuaDriver tools with perfect, fully-typed, completely compliant schemas!

## Running Tests

An automated test suite (`test.js`) is included to verify JSON-RPC handshake initialization, test strict schema sanitization rules on all 50+ tools, and perform a live read-only tool execution through the active daemon.

To run the tests:

```bash
npm test
```

## License

This project is open-source and available under the MIT License.
