# Docker self-host deployment
- [x] Add a staged installer that prepares both environment files without exposing secrets.
- [x] Wire OAuth and function secrets through a Compose override and run both migration directories.
- [x] Update the guide with data migration limitations, HTTPS startup and checks.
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