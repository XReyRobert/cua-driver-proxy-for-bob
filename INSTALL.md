# How to Install CuaDriver for IBM Bob

This guide demonstrates the simplest ways to install **CuaDriver** and set up the schema-compliance proxy for **IBM Bob**.

---

## Method A: The Automatic Way (Let Bob Do It!) 🤖

Since IBM Bob has full system execution and file-editing capabilities, the easiest way to install CuaDriver is to **simply ask Bob to do it for you**! 

Just copy and paste the following prompt into your Bob chat:

```text
Please install CuaDriver and configure the schema proxy for me. 
1. Run the official install command: /bin/bash -c "$(curl -fsSL https://cua.ai/driver/install.sh)"
2. Verify its location (~/.local/bin/cua-driver)
3. Check and grant macOS Accessibility and Screen Recording permissions using "cua-driver permissions grant"
4. Clone and configure your custom cua-driver-proxy.js in ~/.local/bin/cua-driver-proxy.js
5. Enable it globally in ~/.bob/settings/mcp.json by setting "disabled": false
```

Bob will execute the script, set up the proxy, and write the global MCP configuration files automatically.

---

## Method B: The Manual Way 🛠️

If you prefer to configure the setup step-by-step yourself, follow these instructions:

### Step 1: Install CuaDriver on macOS
Run the official one-liner script in your terminal:
```bash
/bin/bash -c "$(curl -fsSL https://cua.ai/driver/install.sh)"
```

### Step 2: Grant OS Permissions (Accessibility & Screen Recording)
To allow CuaDriver to capture the screen and control the cursor, run:
```bash
~/.local/bin/cua-driver permissions grant
```
*Note: This launches the native CuaDriver.app to guide you through the macOS system settings prompts.*

### Step 3: Install the Schema Compliance Proxy
Download and install the `cua-driver-proxy.js` script directly into your local binary folder using `curl`:
```bash
# Download the proxy script
curl -fsSL https://raw.githubusercontent.com/XReyRobert/cua-driver-proxy-for-bob/master/cua-driver-proxy.js -o ~/.local/bin/cua-driver-proxy.js

# Make it executable
chmod +x ~/.local/bin/cua-driver-proxy.js
```

### Step 4: Register the Proxy with Bob
Edit your global Bob MCP configuration file at `~/.bob/settings/mcp.json`:
```json
{
  "mcpServers": {
    "cua-driver": {
      "command": "/Users/YOUR_USER_NAME/.local/bin/cua-driver-proxy.js",
      "args": [],
      "disabled": false
    }
  }
}
```
*(Remember to replace `YOUR_USER_NAME` with your actual macOS username!)*

### Step 5: Verify the Setup
Verify that CuaDriver is running and that the proxy script executes without issues:
```bash
# Check CuaDriver daemon status
~/.local/bin/cua-driver status

# Verify the proxy script executes
~/.local/bin/cua-driver-proxy.js --version
```
Start a new Bob session, and you are ready to automate your desktop!
