# ADR-002: Vite + React 18 + Tailwind CSS + React Router v6

**Status:** Accepted

## Context

The initial GunVest prototype was a single monolithic HTML file served with React via CDN. This approach allowed rapid iteration but created maintenance issues: tight coupling between components, no modular code splitting, and difficulty testing individual views. The frontend was inseparable from the backend.

The team evaluated three refactoring strategies:

1. Keep the CDN approach but split into multiple HTML files with Webpack bundling.
2. Migrate to Next.js for SSR, built-in API routes, and file-based routing.
3. Build a modern SPA with Vite and client-side routing.

For a personal finance dashboard (no SEO requirements, client-side data fetching), SSR adds unnecessary complexity and server load.

## Decision

Adopt a Vite-based single-page application with the following technology choices:

1. **Build Tool**: Vite 5 with its native ES module support and sub-100ms HMR.

2. **UI Framework**: React 18 with strict mode enabled during development. No global state manager initially; pages own their data fetching via a shared `useApi` hook.

3. **Styling**: Tailwind CSS 3 with postcss. Utility-first approach for rapid component development. Custom theme colors mapped to financial sentiment (red/green for loss/gain).

4. **Routing**: React Router v6 with layout routes and outlet pattern. Enables layout nesting without repeated header/nav code.

5. **Charts**: Recharts for performance data visualization. Lightweight alternative to heavy libraries like Chart.js.

6. **Real-Time**: socket.io-client for WebSocket communication, allowing server to push price updates without polling.

7. **Import Convention**: Path alias `@/` resolves to `src/`, enabling clean relative-path-free imports (`import Button from '@/components/Button'`).

## Consequences

**Advantages:**
- Industry-standard tool chain with strong community support and documentation.
- Vite's instant HMR creates an excellent developer experience. Changes to a component are visible in the browser within 100ms.
- Decoupled pages reduce coupling and make single-page changes safer; modifying the portfolio page doesn't risk breaking the watchlist.
- React Router v6 outlet pattern eliminates layout duplication.
- Easy to add state management later (Zustand, Jotai, or Redux) without refactoring the entire app.

**Trade-offs:**
- No server-side rendering means the initial page load is a blank screen until React hydrates. For a private dashboard, this is acceptable.
- No built-in file-based routing like Next.js. Routes must be defined explicitly.
- Single-page architecture means all pages are bundled into a single JavaScript file unless code splitting is configured. This is fine for a small app but will require optimization at scale.

**Mitigation:**
- If SEO becomes necessary (unlikely for a private tool), migrate to Next.js while keeping React Router's component structure.
- If the bundle size grows beyond 500kb, implement route-based code splitting with `React.lazy` and `Suspense`.

## Notes

This stack is optimized for fast development velocity and code maintainability, not for public-facing SEO or maximum performance. The choice of Vite over Webpack is based on superior developer experience, not raw production performance (both are negligible at this scale).
