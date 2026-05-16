# ADR-011: SSL and Secure Exposure via Cloudflare Tunnel

**Status:** Accepted
**Date:** 2026-03-31

## Context

GunVest needs to be accessible over HTTPS (`https://gunvest.givewgun.com`). Traditionally, this requires opening port 80 and 443, obtaining certificates via Let's Encrypt (Certbot/Caddy), and managing automated renewals. Oracle Cloud's networking adds complexity with both VCN and OS-level firewalls.

## Decision

Use **Cloudflare Tunnel (Zero Trust)** to expose the application.

1. **Outbound Connection**: The VM runs a `cloudflared` Docker container that establishes an outbound-only connection to Cloudflare.
2. **Gateway Container**: A dedicated `gateway` service sits on a shared Docker network (`tunnel-gateway`).
3. **DNS & SSL**: Cloudflare manages the DNS CNAME and provides managed SSL certificates automatically.
4. **Internal Routing**: Cloudflare routes traffic to `gunvest-app:3001` over the secure tunnel.

## Consequences

### Advantages
- **No Open Ports**: Drastically reduces attack surface. The server does not listen for incoming connections from the internet.
- **Managed SSL**: No need to manage Certbot, Caddy, or certificate expiry.
- **Bypass NAT/Firewalls**: Works even if the VM is behind a restrictive firewall or CGNAT.
- **Unified Gateway**: A single tunnel can route traffic to multiple local services (e.g., `osint.givewgun.com`, `db-admin.givewgun.com`).

### Trade-offs
- **Dependency on Cloudflare**: If Cloudflare has an outage, the app is inaccessible.
- **Latency**: Minor overhead added by routing through Cloudflare's edge network (negligible for this use case).

### Implementation
- Implemented via `gateway/docker-compose.yml` and integrated into `scripts/oracle-vm-setup.sh`.
- Application containers join the `tunnel-gateway` network but do not publish ports to the host.

## Notes

See `docs/SSL.md` for the step-by-step configuration of the Cloudflare Zero Trust dashboard.