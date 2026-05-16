# ADR-005: Multi-Stage Docker Container with Integrated Frontend Serving

**Status:** Superseded by [ADR-010](ADR-010-oracle-cloud-deployment.md) (Oracle Cloud deployment)

> **Note:** The single-container Docker approach described here is still valid and used in production. ADR-010 adds the hosting infrastructure (Oracle Cloud VM) and production Docker Compose with PostgreSQL.

## Context

GunVest consists of two distinct build artifacts: a Vite-compiled frontend (static HTML, CSS, JavaScript) and an Express backend (Node.js server). Deployment options ranged from simple (single container) to sophisticated (separate containers with nginx reverse proxy).

For a single-user application, operational simplicity is paramount. Adding service orchestration complexity (Kubernetes, nginx reverse proxy tuning) provides no benefit and creates new failure modes.

The team considered:

1. Two separate Docker containers (frontend on Vercel, backend on Railway) with cross-origin API calls.
2. Single Docker container combining frontend and backend.
3. Bare-metal Node.js deployment with systemd.

Options 1 and 3 added deployment friction. Option 2 was selected for simplicity.

## Decision

Deploy as a single Docker container with multi-stage build:

1. **Build Stage**: Install Node.js, build the Vite frontend, and output static assets to `dist/`.

2. **Production Stage**: Copy the `dist/` folder into the Express backend Docker image. The backend serves both the API (`/api/*` routes) and static frontend files.

3. **Express SPA Fallback**: Configure Express to route all non-API requests to `index.html`, enabling client-side routing (React Router). This allows users to refresh the browser at any route without 404 errors.

4. **Port Binding**: The container listens on a single port (default: 3001) for both API and frontend traffic.

5. **Local Development**: Use Docker Compose to orchestrate the container locally, mirroring production.

6. **CI/CD Pipeline**: GitHub Actions with three parallel jobs:
   - Lint and test the backend.
   - Build and validate the frontend.
   - Build and push the Docker image on successful tests.

## Consequences

**Advantages:**
- Single container means single deployment unit. A release is pushing one image to the registry.
- No nginx configuration, reverse proxy tuning, or CORS headers to debug. Express handles everything.
- Local development with Docker Compose mirrors production perfectly; eliminates "works on my machine" issues.
- Scalability path exists: if needed, split into two containers and add nginx later without refactoring the app.

**Trade-offs:**
- Frontend and backend must be deployed together, even if only the backend changed. This is acceptable for single-user; a full rebuild takes <2 minutes.
- Cannot scale the frontend and backend independently (e.g., run 3 backend replicas and 1 frontend replica). Not required for a personal app.
- If the backend crashes, the frontend becomes unreachable. In practice, Express is rarely a source of downtime; external API failures are more common.

**Mitigation:**
- If deployment cycles become a bottleneck, migrate to a split-container architecture (separate Dockerfiles, nginx reverse proxy) with minimal app changes.
- If availability SLAs demand redundancy, add container orchestration (Docker Swarm or Kubernetes) later.

## Architecture Diagram

```
User Browser
    ↓
Docker Container (Port 3001)
├── Express Server
│   ├── /api/* → Service Layer → External APIs
│   └── /* → Serve dist/index.html (SPA fallback)
├── PostgreSQL (via Docker Compose)
└── dist/ (Vite frontend output)
```

## Notes

This deployment model is intentionally simple. Premature optimization toward complex infra is the enemy of shipping. The architecture allows incremental sophistication: add caching layers, split containers, or introduce load balancing only when metrics demand it.
