# Marketplace page and interaction audit

Audit date: 7 December 2026
Scope: the independent `marketplace/` Next.js application only. The source audit covered the 29 App Router page routes, shared components, route handlers and the global stylesheet. The current UI was also attempted in the preview browser, but the browser could not connect to `127.0.0.1:3100` (`ERR_CONNECTION_TIMED_OUT`). Therefore these are source/layout findings; the final rendered result still needs human/browser visual review.

## Cross-site findings

- `globals.css` had grown into a 55 KB minified stylesheet with repeated breakpoints and a single dark, cool-gray treatment. The homepage grid/orbit hero, the same eyebrow/oversized italic headline, and bordered card grids were reused enough to make separate products feel templated.
- Most type, category, collection and creator directories were uniformly card-based. We now use an editorial masthead, index-like creator list, differentiated category directory, and warmer collection catalogue surfaces.
- The main experience lacked a cohesive surface/material language: navigation, metadata, cards, controls and empty states all used near-identical dark panels. A new visual layer sets a warm mineral canvas, ink hierarchy, dark navigation, teal from the existing mark and limited spectrum accents. The original `logo.png` checksum still matches the repository-root logo.
- The global header always showed “Sign in.” It now observes the marketplace browser session and offers Workspace/Sign out while authenticated. Sign-out reports failures.
- The registry exposed kind and sort but no visible category control although the server query supported `category`. It now loads category options from the marketplace taxonomy and preserves current search/kind/category/sort while changing filters. Search now includes tag terms.
- Listing cards did not surface category or a configured resource image. Both display only when supplied by marketplace data; no generated images or demo statistics were introduced.
- Creator profile pages ignored the configured avatar. They now render it when present and preserve the initials fallback.
- A few client actions silently swallowed failures (bookmark removal, mark-read, saves and logout; comments/reviews were also vulnerable to unhandled network errors). These now show an error/success state and clear busy state.
- Developer content implied an MCP service existed while the API page said it was future work. Copy now explicitly says MCP is not implemented and lists only the available HTTP API handlers.
- No fake counts or seeded creator/release content were found in the main registry and directory empty states. Analytics figures are calculated from database event/review queries; their live accuracy still needs validation once staging data exists.

## Route-by-route audit

| Route | Source-level finding | Current treatment / remaining evidence |
|---|---|---|
| `/` | Decorative orbit and grid illustration felt generic; taxonomy duplicated as hardcoded text. | Hero recomposed as editorial entry plus field-note rail; homepage categories now come from database taxonomy. Runtime appearance awaits browser review. |
| `/registry` | Category was not visible; tab/search navigation discarded some filters; search omitted tags. | Category selector added, filters retained across refinements, tag matching added. Live query behavior awaits the migration and staging data. |
| `/listing/[slug]` | Useful detail content but same color language as cards, with community sections packed into one column. | Styled as a release dossier with facts rail, creator context and distinct community sections. Real package/download behavior requires staging tests. |
| `/categories` | Uniform category tile grid with a generic heading. | Kept taxonomy as a structured index and styled with the new visual language. Counts are not invented. |
| `/collections` | Repeated generic collection-card treatment; content relies on real public collections. | More contextual collection surfaces; empty state remains data-backed. |
| `/collections/[slug]` | Listing grid repeated on a collection detail page. | Page retains the relationship between collection context and its resources; still needs populated browser review. |
| `/creators` | Repetitive creator cards and no strong alphabetical/index hierarchy. | Creator directory is now a denser index/list on desktop, responsive stack on phones. Empty state is data-backed. |
| `/creators/[handle]` | Avatar URL was queried indirectly for listing cards but profile masthead showed only initials. | Avatar is queried and rendered; releases remain linked to creator. Live avatar storage URL handling needs staging validation. |
| `/developers` | Resource cards repeated directory patterns; MCP description implied an available endpoint. | Resource directory retained, copy corrected to roadmap status for MCP. |
| `/publish` | Long form risked reading as a generic form page. | Styled as creator-studio form with a release guidance rail and clear free/moderation steps. Upload needs authenticated storage test. |
| `/sign-in` | Shared auth composition used for all account tasks. | Retained a consistent authentication shell with more deliberate contrast and form states. Session behavior not live-tested. |
| `/sign-up` | Same shell and account creation form. | Same auth system; registration requires configured auth and manual test account. |
| `/forgot-password` | Same shell, recovery form. | Recovery UI retained; email delivery/settings not verifiable here. |
| `/account/reset-password` | Recovery confirmation state shares auth shell. | Form retained; needs one-time recovery link flow test. |
| `/dashboard` | Overview had only four navigation destinations unlike subpages, creating inconsistent navigation. | Replaced with the shared full dashboard navigation. Data panels remain source-backed, not mock metrics. |
| `/dashboard/agents` | Release management list/table reused dashboard conventions. | Styled as release-management surface. Owner edit/approval flows need two-account test. |
| `/dashboard/agents/[id]` | Edit form is long and similar to publishing. | Retained release-specific edit/version workflow; save and storage states await live test. |
| `/dashboard/analytics` | Metric cards can read as fake dashboard stats if no context. | Real event/review query basis is disclosed on-page; needs count/volume accuracy check with seeded staging data. |
| `/dashboard/bookmarks` | Repeated release card grid. | Saved state remains data-backed and remove action now reports errors. |
| `/dashboard/collections` | Collection creation and management form. | Styled as creator workspace form; visibility/listing permissions require RLS verification. |
| `/dashboard/notifications` | Notification feed was visually close to generic data rows. | Feed states and mark-read feedback remain distinct; realtime subscription requires staging Realtime setup. |
| `/dashboard/searches` | Saved searches use a plain list. | Retains actionable saved filters; deletion/run behavior needs browser verification. |
| `/dashboard/settings` | Profile and key controls shared generic input styles. | Restyled for readable profile/API-key controls. API key issuance remains dependent on live auth and server secret configuration. |
| `/admin` | Moderation queue layout used the same heading system as generic directories. | Restyled as an operations queue; staff claim and moderation policy are server/RPC-controlled in source, but live authorization is untested. |
| `/report` | Split report form was distinct but low contrast. | High-contrast private report form retained; RLS and notification flow need a moderator test. |
| `/api` | Documentation advertised an unimplemented versions endpoint and a draft contract. | Corrected to describe the current public read + owned draft handlers; MCP explicitly unavailable. |
| `/about` | Shared editorial reading layout. | Kept the editorial format, with a stronger reading measure and site palette. |
| `/guidelines` | Shared editorial reading layout. | Kept as long-form guidance; no fake interactive controls. |
| `/privacy` | Legal page uses editorial layout; operator-specific legal details are not inferable from code. | Visual treatment improved; owner/legal review and final privacy disclosures remain required before public release. |
| `/not-found` | Separate route fallback. | Existing not-found route preserved; rendered review is outstanding. |

## What source inspection cannot establish

- Actual rendering at the eight requested widths; the local browser service did not connect, and source CSS alone cannot certify typography, clipping, sticky behavior or device interaction.
- Supabase schema, RLS, storage buckets, realtime publication, auth email/OAuth settings, or availability. No remote Supabase operation was performed.
- Registration/recovery email delivery, session persistence across browser restarts, upload and download authorization, moderator permissions, or realtime notifications against real accounts.
- Real marketplace search quality and analytics completeness without staging catalog/events.
- Whether the configured external avatar/media URLs are reachable from deployment.

## Design direction used

The refinement follows a task-first information hierarchy: quieter navigation, clear editorial titles, denser metadata, and controls adjacent to the content they change. It uses a semantic set of surfaces and type/input/table components rather than adding glow/shadow effects. This is informed by principles described in [Linear's interface redesign](https://linear.app/now/how-we-redesigned-the-linear-ui) and the [Vercel Design System inventory](https://thedesignsystems.vercel.app/systems/vercel-design), while keeping Synthsynd colors, logo, layout and identity original.
