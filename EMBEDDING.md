# WoodBlock embedding v1

## Decision

Use an iframe for the first integration. The header persists and the tool owns its code, styles, releases and standalone operation. A shared custom element would simplify native history, printing and dialogs. A versioned vendored copy would avoid a live dependency but require upgrades in each consuming repository. Choose that model if native top-level navigation becomes more important than a persistent shell.

Same-origin frames share a trust boundary, including storage. Only enroll trusted Town applications. Source and origin checks prevent unrelated windows from steering the shell. They cannot sandbox malicious same-origin code. Do not send credentials, local notes or report contents in messages. External applications remain ordinary links.

## Discovery and routes

[tools.json](tools.json) is the one list of tools. Run node scripts/tools.cjs after changing it to rewrite the menu, homepage tiles and site/tools.js. The links stay in the HTML, so the directory still works when scripts fail. A tool without a shell entry opens at its own address and shows an outward arrow. A shell entry opts a tool into framing and supplies its root, fallback sections and, for a repository that publishes several tools, the mount folder that comes before the stage. Use short for a brief name on phones. Fetch woodblock.json from the tool root without credentials, redirects or a blocking dependency. Reject malformed manifests, mismatched IDs, duplicate section IDs and changes between single and multiple sections. After 2.5 seconds use the static list. Trusted roots, logos and standalone destinations stay under shell control.

[Manifest schema](woodblock.schema.json) uses JSON Schema 2020-12. Section IDs must also be unique. An empty list means single screen. Otherwise the first section is home. Optional descriptions and keywords enrich nonempty search queries. A section can specify a relative subdirectory such as ./kit/ or a page such as ./models.html with its own document. Root sections use their ID as a fragment. A subdirectory uses the remaining path as its fragment. An embedded document receives ?embed=woodblock&layout=v1 and forces a light canvas. Standalone URLs omit that parameter and retain local controls.

| WoodBlock directory | Design System root |
| --- | --- |
| /woodblock/development/ | /design-system/development/ |
| /woodblock/staging/ | /design-system/staging/ |
| /woodblock/ | /design-system/ |

Both paths use the current origin. The same build runs on loopback. To use a different local path, set localStorage key woodblock.mount.design-system to a directory such as /fixtures/design-system/ and reload. The override is ignored off loopback. Serve the tools on one port because v1 accepts same-origin messages only.

Canonical URLs use /woodblock/#/design-system, /woodblock/#/design-system/motion and /woodblock/#/design-system/motion/water. Old Design System query links are normalized with replaceState. The shell owns history. It replaces the frame element on document changes, and reuses it for section changes. A tool can apply a local selection immediately with replaceState, then report one user action. The shell changes its fragment once. On Back or Forward it sends the requested route to the existing document or loads a fresh frame at that route.

## Home page preloading

After the shell loads, `site/home-cache.js` starts two idle workers that warm the public Home URLs from the registry. It checks for updates every five minutes while the page is open. Browsers can pause timers in sleeping tabs. The next visibility, page restore or online event catches up on overdue work. A refresh never navigates the active tool. A new version takes effect on the next document load.

Embedded tools use the same stage-aware URL as the active iframe. A temporary hidden frame loads the public entry with scripts, forms and popups disabled. This warms the browser’s subframe HTTP cache without starting the application. The browser may load static dependencies and log blocked script messages during this step. The shell removes the frame after loading or after ten seconds. On refresh, a cached document gets a conditional reload. Tools must serve static public HTML at the registered root and vary responses appropriately. Normal same-origin frame requests can include cookies. Local mount overrides are skipped.

Standalone links use low-priority requests without credentials or referrers. Keep public entry URLs free of query parameters and fragments. Host cache rules, redirects and cross-site cache partitioning determine whether a later navigation reuses the response. The shell keeps no application-managed copies, fetches no user routes and does not poll tool data APIs. A service worker scoped to /woodblock/ cannot handle navigations to sibling tool directories.

Run `CHROMIUM_EXECUTABLE=/usr/bin/chromium node scripts/home-cache-test.cjs` to test both types of destination against local HTTP servers with an accelerated browser clock. Leave the browser cache enabled when measuring repeat navigation.

## Messages

Every message has version 1, tool equal to the registered ID and type as below. Use the exact origin for postMessage. Check origin, source window, version, tool and payload before acting. Paths are slash-separated alphanumeric or hyphen segments, at most three segments and 2000 characters. A request is a shell-issued integer.

| Direction | Type | Payload and effect |
| --- | --- | --- |
| Tool to shell | tool.ready | path after initial render. Required for a multi-section tool. |
| Shell to tool | tool.navigate | path and request. Replace internal state and render. |
| Tool to shell | tool.location | path and mode push for a new user selection, replace for detail changes within the section, or ack with the matching request for a shell navigation. Never push an ack. |
| Tool to shell | tool.shortcut | action search on Command K or Control K. Prevent browser default. |
| Tool to shell | tool.interact | No payload. Sent on pointerdown or focusin to close shell menus and results. |

No child DOM reads, height messages or shared header scripts are required. The header consumes its intrinsic height and the iframe fills the rest of 100dvh. The tool owns scrolling and dialogs. Its title and the shell heading identify the pane. For full-document printing or bookmarking outside the shell, use Open directly. Review links identify a capture but cannot restore a private report file. Load that file again when needed.

A ready or navigation timeout of nine seconds exposes the standalone escape link. A passive single-screen document uses load plus a same-origin HEAD reachability check. This checks HTTP availability only. A silent client-side rendering failure cannot be detected without a bridge. The direct link stays available in the menu.

## Verification and rollout

Run node scripts/check.cjs, bash scripts/pages.sh test and bash scripts/request_test.sh. With Playwright installed, set TEST_ORIGIN to a loopback server serving both sites at the paths above, including the environment aliases. Run node scripts/embedded.cjs and node scripts/resilience.cjs. Set CHROMIUM_EXECUTABLE to select a headless executable. The tests use synthetic faults and never publish.

Release the Design System first and verify its standalone pages, manifest and embedded views at every stage before enabling the shell. Preserve direct destinations for other tools. At review, both apps are Alpha, governed by Town standard 48a0e6cd417ec7588fdac519b7d886482bc64e4e. Both release automatically from development through staging to production. Recheck the current standard and runbooks before a release. Before making WoodBlock the operational entry point for GA tools, seek human approval for reclassification based on outage impact. Keep GA code and approvals in the owning repository.

## Shared page templates

Design System supplies /design-system/system.js, /design-system/kit/v1/shell.css for WoodBlock itself and /design-system/shared.css for tools. Publish and verify the compatible Design System first. The shell provides the outer white page and responsive padding. The layout=v1 parameter tells enrolled documents to omit their legacy outer padding. Use the home template for the directory and content for About. Tool home is automatic for the home section. Any section may declare template as content, workspace, tool-home or full. Full removes the padding for a map or 3D view. The default is content.

An embedded tool should load the Design System settings and shared CSS and use the appropriate data-slot attributes for headings, features, prose, or workspace and rail. Browser edits are scoped by environment. Shared defaults change through Design System source review. The homepage updates list is curated for major releases only.

## Add a tool

1. Copy the [starter](https://github.com/Town-of-Provincetown/design-system/tree/production/kit/starter) or add the kit script to an existing page. The script handles every message in the table above.
2. Publish the tool with its woodblock.json and verify it at its own address.
3. Add its shell entry to tools.json and run node scripts/tools.cjs. Set `"direct": false` in the entry when the tool only opens in WoodBlock, so WoodBlock never offers its own address. Release this step last. Until the tool is live, WoodBlock would show its loading error.

With WoodBlock, Design System and Tools served at their live paths on one port, node scripts/tools-test.cjs checks the starter and Agents at three widths.

## Retire a tool

Follow [Retiring a tool](https://github.com/Town-of-Provincetown/.github/blob/production/CI-CD-standard.md#retiring-a-tool) in the Town standard. In this repository:

1. Remove the entry from tools.json, its logo and any schema in `publicSchemas`. Run node scripts/tools.cjs and update the count in scripts/check.cjs.
2. Add the ID to `retired` in scripts/updates.cjs. The ledger keeps its old notes and the homepage leaves them out.
3. Append a WoodBlock note that names the replacement. Old WoodBlock links to the tool open the homepage.

## Data Catalog

Use `#/data-catalog` for Explore, then `/datasets`, `/stations`, `/tools` and `/providers`. A second segment names a subject, data type or provider, such as `#/data-catalog/datasets/weather`. A third names the list or subject selected within a provider. The catalog builds these addresses in its own [routes.js](https://github.com/Town-of-Provincetown/data-catalog/blob/production/browser/explore/routes.js). Publish the catalog release that answers these sections before listing them in tools.json. An earlier catalog never reports ready, so WoodBlock would show its loading error.

Serve this site, the Design System and the catalog's browser folder at their live paths on one port. Then run `node scripts/data-catalog.cjs`.

## Bid Manager

Use `#/bid-manager` for the bids, then `/vendors` and `/users`. The unlisted `/bid` and `/team` sections open from inside the tool, such as `#/bid-manager/bid/bid-ptwn-2026-014/qa`. The tool builds these addresses in [links.ts](https://github.com/Town-of-Provincetown/tools/blob/production/bid-manager/src/utils/links.ts). Its own address forwards here.

Serve this site, the Design System and the built tool at their live paths on one port. Then run `node scripts/bid-manager.cjs`.

## Digital Twin

Use `#/digital-twin` for the 3D town. It was named MacMillan Pier, so its repository and own address are still `macmillan`. `#/digital-twin/ferry-barge` opens the close-up of the Steel Ferry Barge. `#/digital-twin/scenarios` opens the scenarios. The address follows the settings, such as `#/digital-twin/scenarios/level950-rain20-ryder` for 9.50 ft NAVD88 and 2 inches of rain an hour with the Ryder project. The unlisted `/asset` section opens one asset, such as `#/digital-twin/asset/elec-panel-thead`. The unlisted `/focus` section keeps older close-up links working. Opening or closing one of these inside the tool changes the address here. The tool turns these into its own `?asset=`, `?focus=` and `?scenarios=` addresses in [index.html](https://github.com/Town-of-Provincetown/macmillan/blob/production/index.html). Its plain address and these three forward here. The barge's address also follows its flooding and damage marks, such as `#/digital-twin/ferry-barge/wet14` for containers 1 and 4 flooded. Notes on marks are in that address, so a shared link shows them. Older barge links with marks after # forward here too. Old `?view=` links keep the tool's own address.

Serve this site, the Design System and the built tool at their live paths on one port. Then run `node scripts/digital-twin.cjs`. Software rendering is slow, so allow two minutes.

## Lex

Use `#/lex` for Home and `#/lex/catalog` for the Library, with `/review` and `/lab` for the other public sections. The unlisted `/structure` route preserves staff bookmarks. Static Pages displays a staff sign-in notice. A same-origin hosted installation can load the private editor after Lex authorizes the session. The shell does not handle credentials. Run `node scripts/structure-test.cjs` to check public denials. Set LEX_STAFF_TEST_STATE only for a disposable authenticated test account on an isolated hosted server. Lex renders Home before its reader loads. WoodBlock waits one second before showing its Lex loading notice.

A passage, a topic and a search each have an address here, such as `#/lex/catalog/p-2026-11-09/4-10-3`, `#/lex/catalog/z/zoning-map` and `#/lex/catalog/find/ryder-street`. Lex builds them in [links.js](https://github.com/Town-of-Provincetown/lex/blob/production/prototype/src/links.js). Copy citation gives the address of a passage. Lex has no public address of its own: `/lex/` and `/lex/Lex.html` forward old links to the same place in WoodBlock.

From Lex’s prototype directory, run `python src/build.py --pages-dir /path/to/empty/site`. Serve the resulting directory under /lex/, this site's files under /woodblock/ and Design System under /design-system/ on the same loopback origin. Run `TEST_ORIGIN=http://127.0.0.1:8474 CHROMIUM_EXECUTABLE=/usr/bin/chromium node scripts/lex-test.cjs` and `node scripts/lex-startup.cjs` with the same environment. For development or staging previews, mount the matching Lex artifact under /lex/development/ or /lex/staging/ as well.

Under Town standard 7ef85bd both projects use Direct Alpha. Verify the Lex production PR and Pages publication first, including the manifest, kit handshake and forwarded links. Only then release the WoodBlock production PR. Lex Lean remains independent.

## Public views, optional and disabled by default

[Design System #5](https://github.com/Town-of-Provincetown/design-system/pull/5) defines the public-state-v1 capability. WoodBlock loads its module only for a matching tool and section in the local publicSchemas registry. Register a section after verifying its standalone decoder and embedded child with the published kit. Neither a remote manifest nor an iframe can register a codec.

No tool uses public views today. Harbormaster Forecast was the only one, and it is retired. To add one, register its fields in `publicSchemas` as `tool/section` with the allowed values, or `time` for `now` or an ISO UTC second.

The embedded frame receives the view only through the kit after section navigation. A user selection pushes history, adjustments replace it, and restoring history changes neither. Unknown or repeated fields revert to the plain section when validated. Without the kit, v1 navigation and the plain direct link remain available. Keep private reports, device coordinates, local labels, credentials and preferences out of URLs. Never send the full local storage record.

Run node scripts/public-state.cjs with the loopback TEST_ORIGIN above and the Design System #5 checkout mounted at /design-system/. The test registers a synthetic tool through browser interception. Check the real tool on mobile and desktop, including direct opening and old clients, before adding a production entry.

## Directory color and motion

Set `family` in tools.json to `water`, `land`, `services` or `all` for the Design System. This controls directory accents and selection feedback. The original logo and destination stay with the tool. Shared colors and timing come from /design-system/tokens.css. Embedded tools opt into their own control treatments using the Tool Kit.
