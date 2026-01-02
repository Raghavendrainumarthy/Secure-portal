# MySecurePortal v2.0

A professional SaaS demonstration of **Web Cache Deception** and **Web Cache Poisoning**.

## Quick Start
1.  **Vulnerable App**: Double-click `run_vulnerable.bat`.
    -   URL: `http://localhost:3000`
    -   Login: `admin` / `password`
2.  **Secure App**: Double-click `run_secure.bat`.
    -   URL: `http://localhost:3001`

## Vulnerabilities (Demo)

### 1. Web Cache Deception (WCD)
-   **Goal**: Steal the "Activity Log" containing IP addresses.
-   **Attack**:
    1.  Login to the app.
    2.  Visit `/account/activity/style.css`.
    3.  The server renders the HTML page (ignoring the extension).
    4.  The mock CDN caches it as a CSS file.
    5.  An attacker accessing that URL gets the cached HTML with your data.

### 2. Web Cache Poisoning (WCP)
-   **Goal**: Inject XSS into the search bar.
-   **Attack**:
    1.  Search for `<script>alert(1)</script>` using the top search bar.
    2.  The server reflects the input.
    3.  The mock cache stores the response for `/search` (ignoring the query).
    4.  Anyone else visiting `/search` gets the alerted page.

## Fixes (Secure Version)
-   **WCD**: Strict routing (404 for invalid extensions) + `Cache-Control: no-store`.
-   **WCP**: Input sanitization + Cache key includes query parameters.

## How to Transfer to Another Computer
1.  **Zip the folder**: Use the `package_project.bat` script to create a small zip file.
2.  **Copy**: Send the zip file to the new computer.
3.  **Extract**: Unzip the folder.
4.  **Install**:
    -   Open the folder.
    -   Double-click `run_vulnerable.bat`.
    -   If it asks to install dependencies, let it run.
    -   (Or run `npm install` manually if needed).
