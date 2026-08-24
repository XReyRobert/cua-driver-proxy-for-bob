# Agent Deployment Guide for CuaDriver Compliance Proxy

This guide is written specifically for **AI Agents** (such as **IBM Bob**, **Claude Code**, or other LLM-based software engineering assistants) that have been tasked with installing or configuring this CuaDriver schema compliance proxy on a user's local machine.

---

## Instructions for the AI Agent

If you are an AI agent, follow these sequential steps to safely deploy, configure, and verify the proxy wrapper on the user's system. **Do not blind-overwrite or perform destructive actions.**

### Step 1: Detect the CuaDriver Installation
Verify if `cua-driver` is already installed on the system and find its path:
1. Run `which cua-driver` or check standard locations like `~/.local/bin/cua-driver`.
2. If it is missing, advise the user, or execute the official installer script:
   ```bash
   /bin/bash -c "$(curl -fsSL https://cua.ai/driver/install.sh)"
   ```

### Step 2: Deploy the Proxy Script
1. Extract the contents of `cua-driver-proxy.js` from this repository.
2. Write the file to the user's local binary directory (usually `~/.local/bin/cua-driver-proxy.js` or `~/.bob/settings/cua-driver-proxy.js`).
3. Make the script executable using:
   ```bash
   chmod +x <path-to-proxy-script>
   ```

### Step 3: Check and Grant macOS TCC Permissions
CuaDriver requires Accessibility and Screen Recording permissions to interact with and inspect the OS:
1. Check the active permission status:
   ```bash
   cua-driver permissions status
   ```
2. If permissions are missing, execute the grant trigger to prompt the user (this launches the app so that permissions are registered under CuaDriver's identity instead of your terminal client):
   ```bash
   cua-driver permissions grant
   ```

### Step 4: Configure the Agent's Global MCP Settings
Merge the proxy server configuration into the agent's global settings:
1. Locate the global MCP settings file. For IBM Bob, this is typically located at:
   `~/.bob/settings/mcp.json`
2. **Read the file first** to preserve other existing server configurations.
3. Add or update the `cua-driver` key inside the `mcpServers` object:
   ```json
   {
     "mcpServers": {
       "cua-driver": {
         "command": "/Users/<username>/.local/bin/cua-driver-proxy.js",
         "args": [],
         "disabled": false
       }
     }
   }
   ```
   *Note: Always resolve `<username>` to the user's actual home directory path (do not write literal `~` as some runtime parsers do not expand it).*
4. Write the merged JSON content back to the settings file.

### Step 5: Verify the Deployment
Validate that the proxy is executing successfully and that its schema sanitization is operating correctly:
1. Run the test suite:
   ```bash
   npm test
   ```
2. Check that the output confirms successful JSON-RPC initialization, 100% compliant schemas for all 50+ tools, and a successful live screen size read call.

---

## Agent Verification Checklist
Before completing your task, verify the following:
- [ ] `cua-driver` is installed and reachable on the path.
- [ ] `cua-driver-proxy.js` is placed, has a valid `#!/usr/bin/env node` shebang, and is executable (`chmod +x`).
- [ ] Global `mcp.json` points to the proxy script with absolute paths and `"disabled": false`.
- [ ] No existing MCP configurations for other servers were lost during the merge.
- [ ] `npm test` passes successfully.
