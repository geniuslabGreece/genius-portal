# Docker self-host deployment
- [x] Add a staged installer that prepares both environment files without exposing secrets.
- [x] Wire OAuth and function secrets through a Compose override and run both migration directories.
- [x] Update the guide with data migration limitations, HTTPS startup and checks.
- [x] Refresh the step-by-step Docker guide for WatchGuard company connections, devices/IP, both global admins and optional VM MCP.
- [x] Test env generation and migration discovery locally; real containers/OAuth require the user's VM and credentials.

# Login and VM agent connections
- [x] Check Google/Microsoft login and registration return paths and fix identified defects.
- [x] Add separate VM MCP issuer configuration, staging instructions and automated checks.
- [ ] Verify agent connection on the real VM (blocked: API health and OAuth discovery return HTTP 502).

# WatchGuard Cloud onboarding
- [x] Show the customer-scoped WatchGuard credential form immediately after explicit login, with a skip option.
- [x] Add the WatchGuard connection panel to organization and portal administration.
- [x] Deploy the connection function and test skip, encrypted save and admin read-back with a temporary customer.
- [ ] Verify real WatchGuard authentication (blocked: the user's private Access ID password and API Key must be entered in the portal).

# WatchGuard devices by company
- [x] Add an Admin view of real WatchGuard devices and IP addresses using each company's encrypted connection.
- [x] Test device response handling and the signed-in Admin flow, including fixture-only device rendering, IP search and refresh.
- [ ] Verify live WatchGuard device retrieval (blocked: a valid company connection and WatchGuard Account ID must be entered in the portal).
# Company registration and customer cleanup
- [ ] Keep only the five requested companies (blocked until gastarde/davou are identified; verify exact deletion scope first).
- [x] Add verified corporate-domain company registration and mandatory company details, with optional ERP/serial/WatchGuard number.
- [ ] Verify company onboarding in the signed-in preview with a real corporate account (SoftOne sync code unchanged).
