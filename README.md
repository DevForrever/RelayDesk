# RelayDesk

RelayDesk is a multi-tenant customer support application. Companies operate their own team inbox and customer portal. A new workspace starts empty. Tickets, conversations, notifications, delivery jobs and analytics are backed by PostgreSQL.

## Local development

Use Bun 1.4.5, Node.js 24 or newer and a Neon PostgreSQL database. The Nest CLI project stays at the repository root. Next.js lives in the `web` Bun workspace. Run the following commands from the repository root.

1. Run `bun install --frozen-lockfile`.
2. On a fresh checkout, copy `.env.example` to `.env` and generate `BETTER_AUTH_SECRET` with `openssl rand -hex 32`. In the Neon console, select **Connect**, choose the development branch and database, then paste the PostgreSQL connection string into `DATABASE_URL` in the root `.env`. Keep the TLS options. Never put database credentials in the web workspace.
3. For an empty database or pending migrations, run `bun run db:migrate`. The API does not run migrations at startup. Switching databases does not copy existing records.
4. Run `bun run dev:api` to build and start NestJS with Node. For watch mode, run `bun run start:dev`.
5. In a second terminal run `bun run dev:web`. Open [RelayDesk](http://localhost:3100). The frontend defaults to `http://localhost:4100`. To use a different API origin, set only `NEXT_PUBLIC_API_ORIGIN` in `web/.env.local`.
6. Register with an email and password. Without `SMTP_URL`, development messages are saved in `.local/mail/`. Open the newest text file and follow the verification link. These files contain private links. Delete them when finished. To deliver real mail, set `SMTP_URL` and `MAIL_FROM`.
7. Create a workspace. Open **Team** to invite an agent. Open **Customers** to copy the customer portal link. A separate browser profile lets you use the portal as the customer while keeping the agent inbox open.

The API listens on port 4100. [GET /health](http://localhost:4100/health) executes a PostgreSQL query. The webhook worker polls every two seconds, so stop the development API when idle to let Neon suspend the compute.

## Application structure

| Directory                                         | Responsibility                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/identity`                                    | Better Auth, verified email, password recovery, cookie sessions and Nest access guards     |
| `src/workspaces`                                  | Tenant creation, customer portal enrollment, role assignment and invitations               |
| `src/tickets`                                     | Searchable inbox, thread visibility, assignment, lifecycle, history and reporting          |
| `src/events`                                      | Persisted notifications, authenticated Socket.IO connections and signed webhook deliveries |
| `src/db`, `drizzle/`                              | Drizzle schema, PostgreSQL pool and versioned SQL migrations                               |
| `web/src/app`                                     | Next App Router entry points and client providers                                          |
| `web/src/views`, `features`, `entities`, `shared` | FSD pages, support workflows, domain contracts, API client and accessible UI primitives    |

TanStack Query owns server state. Native fetch sends credentialed requests to the API. The theme preference is stored in localStorage. Workspace, ticket, filters, sorting and pagination have shareable URLs. The light and dark themes use local fonts. The inbox offers 30 tickets per page. The notification center shows the most recent 100 notifications and can mark all as read.

## Tenancy and permissions

| Role     | Access                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------- |
| Owner    | All workspace settings, integrations, invitation roles, member roles and access revocation        |
| Admin    | Workspace settings and integrations, invitations for agents and customers, all support operations |
| Agent    | Workspace inbox, customer directory, team, analytics, replies, notes and assignments              |
| Customer | Own tickets, public replies, status, own notifications and profile                                |

The server identifies the actor from the Better Auth session. Workspace routes resolve membership from the database. Customer ticket queries add the requester ID. Customer thread responses contain public replies only. The database enforces composite foreign keys from tickets to workspace members, including the assignee. Invitations use a 256-bit random token, a stored SHA-256 digest, a seven-day expiry and the recipient email. Acceptance consumes the invitation transactionally. The invitation token is in the URL fragment.

Ticket mutations lock the ticket when updating shared state. A message or property change, its audit or conversation entry, notification rows and webhook jobs commit in one transaction. Revoking workspace access retains authored messages, removes assignments and prevents rejoining through the public portal. A new personal invitation can restore access.

A successful commit triggers a WebSocket invalidation for the relevant users. Clients refetch authorized REST resources. Socket handshakes check the browser origin and session. Reconnects refetch data, and disconnected clients refresh every 20 seconds.

## REST and events

Better Auth owns `/api/auth/*`. List and create spaces at `/api/workspaces`. `POST /api/workspaces/accept` accepts a staff invitation. `POST /api/workspaces/:wid/join` enrolls the active user as a customer through a portal link.

The following paths are relative to `/api/workspaces/:wid`.

| Method and path                                  | Operation                                                       |
| ------------------------------------------------ | --------------------------------------------------------------- |
| PATCH /                                          | Rename workspace or enable/disable new portal enrollment        |
| GET /members · PATCH, DELETE /members/:id        | List people, change roles and revoke access                     |
| GET, POST /invitations · DELETE /invitations/:id | List, issue and revoke invitations                              |
| GET, POST /tickets                               | List and create tickets                                         |
| GET, PATCH /tickets/:id                          | Read conversation and change ticket properties                  |
| POST /tickets/:id/messages                       | Add a public reply or staff note                                |
| GET /analytics                                   | Totals, first response, resolution, workload and daily activity |
| GET /notifications · PATCH /notifications/read   | Read notifications and mark them read                           |
| GET, POST /webhooks · DELETE /webhooks/:id       | Manage outgoing integrations                                    |

Inbox query parameters include `q`, `status`, `priority`, `category`, `tag`, `assignee`, `sort` and `page`. Search matches a subject or ticket number. Sort accepts `recent`, `oldest` or `priority`. DTOs use strict Zod schemas. Missing membership and inaccessible ticket IDs return 404. Forbidden operations within a workspace return 403.

First response measures the time to the first public staff reply from someone other than the requester. Resolution time measures creation to the latest resolution of currently resolved tickets. Reopening a ticket clears its resolution timestamp. Averages omit tickets without a measurement. The activity chart counts creation and latest resolution by database day for the last 14 days. Workload counts assigned open and pending tickets.

### Webhook consumer contract

Create an endpoint in **Settings → Webhooks** and copy the signing secret when shown. The receiver must use public HTTPS on port 443. DNS is checked at registration and at delivery. The sender pins a validated public IP for each request, verifies TLS for the original hostname and does not follow redirects.

Events are `ticket.created`, `ticket.updated`, `ticket.reply` and `ticket.note`. The JSON body contains `event`, `workspaceId`, `ticketId`, `number`, `status` and `occurredAt`. Message and note contents stay in RelayDesk. Each request includes:

- `X-RelayDesk-Id` — stable delivery ID for receiver-side deduplication.
- `X-RelayDesk-Timestamp` — Unix seconds. Reject timestamps outside your accepted replay window.
- `X-RelayDesk-Signature` — hexadecimal HMAC-SHA256 using the secret as a UTF-8 string and signing `timestamp + "." + rawBody`. Compare equal-length signatures in constant time before parsing the JSON.

A 2xx acknowledges delivery. The database worker uses row locks and a lease to recover abandoned jobs. It retries unsuccessful deliveries with exponential backoff and records a terminal failure after six attempts. Deliveries can repeat after a process crash. The settings page shows the most recent delivery status.

## Deployment

**Neon.** Use the pooled TLS connection string as `DATABASE_URL`. Drizzle uses the [Neon serverless driver](https://neon.com/docs/serverless/serverless-driver) over WebSockets for interactive transactions. Both migration commands derive the direct endpoint by removing `-pooler` from the Neon endpoint name. To override it, set `DIRECT_DATABASE_URL` to the direct connection string for the same branch and database.

**Backend.** Use a host that supports a long-running Node.js process and WebSocket upgrades. Run `bun install --frozen-lockfile` and `bun run build:api`. Configure runtime secrets on the host. Set `NODE_ENV=production`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (public HTTPS API origin), `WEB_ORIGIN` (exact HTTPS frontend origin), `SMTP_URL` and `MAIL_FROM`. Use an authenticated SMTP relay with TLS and a verified sender. Ship the `drizzle/` folder with the application. Execute `node dist/db/migrate.js` as a release job before starting the new version with `bun run start:prod`. The API listens on `PORT` (4100 by default). For schema changes, review the SQL generated by `bun run db:generate`.

**Frontend.** In Vercel import the repository with Root Directory `web`, Next.js preset and Bun workspace installation. Enable access to files outside the root directory for the workspace lockfile. Use the workspace build command `bun run build` from `web`. Set `NEXT_PUBLIC_API_ORIGIN` before building. Only the public API origin belongs in frontend configuration. [Vercel monorepos](https://vercel.com/docs/monorepos)

**Domains and scaling.** Use same-site custom domains such as `app.example.com` and `api.example.com`. Better Auth issues host-only secure cookies in production. A frontend on `vercel.app` and an unrelated API domain will encounter browser third-party cookie restrictions. Set `TRUSTED_PROXY_CIDRS` to the actual ingress proxy IPs or CIDRs when the API sits behind a trusted reverse proxy. The proxy must overwrite the forwarded client IP. This keeps auth rate limits keyed to the client. Set the reverse proxy to forward WebSocket upgrades to `/socket.io/`. Start with one API replica. Multiple API replicas require a shared Socket.IO adapter for immediate cross-instance fan-out and shared rate-limit storage. PostgreSQL delivery workers already coordinate via `SKIP LOCKED`. [Better Auth Express integration](https://better-auth.com/docs/integrations/express) · [NestJS gateways](https://docs.nestjs.com/websockets/gateways)

## Development commands

Run `bun run typecheck` for both TypeScript projects and `bun run lint` for Biome diagnostics, imports and formatting. Use `bun run format` to format code and `bun run build` for the production build. Next.js uses the Tailwind CSS loader for Turbopack.

## Asset attribution

The local button primitive follows the MIT-licensed [shadcn/ui](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md). Icons are Lucide (ISC). Manrope and DM Sans are distributed through Fontsource under SIL Open Font License. The sign-in handset illustration in `web/public/relay-handset.jpg` was generated for RelayDesk.
