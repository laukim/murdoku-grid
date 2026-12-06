# Murdoku Grid Helper

A browser grid for working [Murdoku](https://murdoku.com) puzzles with the same marking flow as the official site: pencil marks, placements, X cells, furniture, obstacles, and room walls.

The app is a Cloudflare Worker. Static files are Workers assets, and saved layouts live in a D1 database named `murdoku-layouts`. There is no puzzle catalog in this repo — you draw or load your own layouts.

**Live app:** https://murdoku-grid.mocholate.workers.dev

GitHub Pages (`https://laukim.github.io/murdoku-grid/`) stops once the GitHub repo is private. That is expected; Cloudflare is the host. The D1 database is `murdoku-layouts`. Workers Builds deploys automatically on a push or merge to `main`. `npm run deploy` remains a manual fallback from a machine logged in with Wrangler.

## What it does

Set the grid size, then mark the puzzle as you work:

- **Pencil marks** — click or drag to note which characters could go in a cell
- **Place a person** — long-press a cell to confirm someone’s position; row and column cross-outs apply automatically
- **Mark X** — block a whole cell when no one can go there
- **Obstacles and furniture** — tables, shelves, cash registers, trees, boulders, rubble, crates, barrels, bushes, cows, boars, chairs, horses, ships, and the other map objects. A horse is furniture: people can be placed on it, and it stays one cell. A ship is furniture too: people can stand on it, and it stretches like a bed, including across a room border. A one-cell ship is the longboat icon. A straight row or column has rounded ends, slats in the end bays, and one thwart on the leading cell. A two-cell block, including a 2×2, is one capsule with bows on the longer axis. A thicker filled rectangle is one rounded hull whose border runs across every cell: bows on the left and right when it is wider or square, and on the top and bottom when it is taller. An L-shaped ship keeps one outline with rounded outer corners. A wall or window keeps the drawing in separate pieces, the same way a bed does. A ship, bed, carpet, or oil slick may share a cell with one obstacle. The obstacle is drawn on top, that cell is blocked, and the stretchable drawing stays whole, including the covered cell. People can still stand on the other cells of that piece. A ship may also have one chair or one bed on top. The ship stays the base, and the merged ship drawing stays whole on the covered cells. The chair icon, or the merged bed, is drawn on top of that ship. A cell with a chair or bed on a ship stays open, because people follow the top item. An obstacle on a ship still blocks that cell. A bed on a ship can stretch across several ship cells and onto empty cells, the same way a bed already stretches. One top item per ship cell, so a chair, a bed, and an obstacle do not pile into a third layer. A chair does not stack on a bed, carpet, or oil slick. A chair, car, or horse still does not stack when it is the only object on a cell: placing something else still replaces that cell. Editors can place or stretch a chair or bed onto a ship, and can stretch a ship under a chair, bed, or obstacle. Erase removes the top item first, whether that is a chair, a bed, or an obstacle. A second erase removes the ship, bed, carpet, or oil slick. A wall or window still splits a ship the same way it splits a bed. A crate, barrel, bush, cow, or boar blocks the cell and does not stretch. Library editors place or change every object, including ships, chairs, beds, and barrels. Unsigned visitors get a legend instead of the tool buttons. A signed-in guest gets that legend plus a Ship control, and can place, stretch, and remove ships on empty cells or under a layout chair, bed, or obstacle. The guest cannot place or change a chair, bed, barrel, or any other map drawing.
- **Room walls and windows** — click an internal edge to cycle wall, window, and open. Drag draws or clears solid walls. A window is a wall with a gap in the middle. Library editors edit them.
- **Character colors** — A–Z (and V for the victim) each have their own color
- **Create grid / Open a board** — set a size, paste a playground board, or import JSON. Library editors use these
- **Saved puzzles** — the list of every saved layout is visible without an account. Titles such as Vol1 #5 come before Vol1 #11. Unsigned visitors and signed-in guests see titles only, in a searchable list with volume filters. Previous and next, including the left and right arrow keys, move through that order and stop at the ends. A guest can save solve progress for each puzzle. The two library editors can create a grid, open a board, edit walls, windows, furniture, and obstacles, and save or update layouts. Delete stays with the account that owns the row.

Keyboard shortcuts: letter keys select a character for an unsigned visitor and for a signed-in guest. The guest Ship control is a button, so those letters are not taken by the ship. A library editor, in map-edit mode, uses the letter on each furniture or obstacle to select that tool. Horse is `Y`, ship is `L` (longboat — S is Shelf), barrel is `Q` (B is Bed and L is Ship), crate is `N`, bush is `F`, cow is `K`, and boar is `J`. `X` marks a cell and `E` erases. Undo is `Ctrl`/`Cmd`+`Z`. Redo is `Ctrl`/`Cmd`+`Shift`+`Z`, or `Ctrl`/`Cmd`+`Y` (Y alone still selects Horse). A new edit clears redo. On a ship, bed, carpet, or oil slick that also has an obstacle, the first erase removes only the obstacle. On a ship that has a chair or bed, the first erase removes only that chair or bed.

Clear all removes pencil marks, placements, and X cells. Room walls and objects stay, so a loaded layout can be marked again.

## Auth

Anyone can list and open saved puzzles. There are three ways to use the page.

**Unsigned.** The page is load-and-view: the library is a searchable list of titles with volume filters, the board sits in front, and a legend shows furniture and obstacle icons, including the ship and the barrel. Previous and next (and the arrow keys) open the neighboring puzzle in that sorted list and stop at the first and last titles. Create grid, Open a board, and the wall, furniture, and obstacle tools stay hidden. There is no Ship control. Clicking the grid does not add or remove rooms or objects. Pencil marks, placements, and X cells still work on this browser only. Nothing is stored for that visitor.

**Guest.** A guest is any Google account that is not one of the two library editors. Sign-in keeps the unsigned layout: Create grid, Open a board, import, and the wall tools stay hidden, and so do the furniture and obstacle tools other than Ship. The legend stays, and letter keys still select characters. The Ship button places a ship on an empty cell, or underneath a chair, bed, or obstacle that is already on the shared puzzle. Drag stretches it, including across a room wall and across those cells, the same way a bed stretches. The ship is stored in that account’s `ships_json` and is drawn under the layout chair, bed, or obstacle. A chair or bed on that ship stays open. An obstacle on that ship stays blocked. Click a ship that guest added to remove it. Erase removes that guest’s ship and restores the layout chair, bed, or obstacle. A guest cannot erase or change a layout object. A ship that is already part of the shared puzzle stays put, and a chair, bed, barrel, or any other map drawing cannot be placed or changed. **Save progress** writes pencil marks, placements, X cells, and that guest’s ships immediately, and edits also save on their own a moment later. Opening that puzzle again, including on a later visit or another device, puts those marks and ships back on the board. The save is tied to the session `sub` and the puzzle id. Marks and ships are stored in `solve_progress`, not on the shared layout row, so walls, windows, objects, title, and anyone else’s marks and ships stay as they were. An empty save is kept, so a cleared board comes back cleared instead of showing marks that were stored on the layout. Unsigned visitors never get a progress row.

**Library editors.** `mocholateio@gmail.com` and `kim.lau817@gmail.com`, listed in `worker/library-editors.js`, keep the full editor. Signed in as either of them, the page shows Create grid, Open a board, the map tools, Save current, and Update saved. The session can `PUT` any saved layout, including one created by the other account. The row keeps its original `user_sub`. Letter keys select furniture and obstacles, including ship (`L`) and barrel (`Q`). A ship they place is a layout object, saved with Save current or Update saved, not with solve progress. A chair or bed on that ship is stored on the same cell. Delete stays owner-only for these accounts too: it only removes a row whose `user_sub` is the session `sub`.

A new puzzle is stored under the Google account `sub`. An owner can still `PUT` or `DELETE` their own row from the API. Other Google accounts cannot update someone else’s layout. A `user_sub` field in the JSON body is ignored, and responses do not include `sub`. The list puts numbered titles first, in numeric order, then other titles newest first. Deleting a layout also removes every account’s saved progress for that puzzle.

The page still uses Google Identity Services for the sign-in button, with the same public OAuth client as `laukim/cube-learning` (`3x3coach`). The client id lives in `js/google-client.js`. There is no client secret. Sign-in itself is not allowlisted. The only email check is the two library editors above, and it applies to `PUT` only. `auto_select` stays false. Google is only the first identity check: the browser posts the ID token once to `POST /api/session`. The Worker checks it with Google’s published keys (RS256, `accounts.google.com`, `email_verified`), then forgets it.

After that check the Worker sets its own session cookie, `murdoku_session`. The cookie is HttpOnly, Secure, and SameSite=Lax, and it lasts 30 days. It is an HMAC-SHA256 JWT signed with the `SESSION_SECRET` Worker secret. The payload is the Google `sub`, the email from the ID token (used for the account bar and the library-editor check), and `exp`. Layout list, read, create, update, and delete calls authenticate from this cookie. A Google ID token in `Authorization` does not authenticate those calls. Reloading the page calls `GET /api/session` and stays signed in until the cookie expires or the user clicks Sign out. Sign out calls `POST /api/session/logout`, which clears the cookie. The old `localStorage` key `murdoku-grid.google-id-token` is deleted on boot and is not the session.

`GET /api/layouts` and `GET /api/layouts/:id` do not require a session. A valid session cookie may be sent on those reads; matching rows then include `mine: true`. A missing or invalid session on `POST`, `PUT`, or `DELETE` returns `401` `{ "error": "Sign in required" }`. An expired or tampered cookie is cleared. Changing someone else’s row returns `404`, except a library editor’s `PUT`, which saves and leaves `user_sub` as it was. `DELETE` stays owner-only for those accounts too. `mine: true` still means the session’s `sub` owns the row, so Delete stays on the owner’s puzzles.

### Session secret

Generate a secret of at least 32 characters and store it as a Worker secret. Do not commit it, and do not put it in `wrangler.jsonc`.

```bash
openssl rand -base64 32 | npx wrangler secret put SESSION_SECRET
```

For local Wrangler (`npm run dev`), copy `.dev.vars.example` to `.dev.vars` and set `SESSION_SECRET` there. `.dev.vars` is gitignored. `npm run dev:local` reads `.dev.vars` when `SESSION_SECRET` is not already in the environment. Unsigned play works without the secret. Sign-in returns `{ "error": "Session signing is not configured" }` until it is set.

The cookie is `Secure`, so the browser stores it on `https://` and on `http://localhost`. Local sign-in should use `http://localhost:8787`.

Sign-in from the deployed host needs this authorized JavaScript origin on that same OAuth client in Google Cloud:

- `https://murdoku-grid.mocholate.workers.dev`
- `http://127.0.0.1:8787` and `http://localhost:8787` for local use

This repo cannot change the Google Cloud console. Add the origin there before the button can finish sign-in.

## API

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| `GET` | `/api/session` | | `{ signedIn, email?, canUpdateAny? }` from the session cookie. No Google token. `signedIn: false` when the cookie is missing, expired, or invalid; an unusable cookie is cleared. `canUpdateAny: true` when the email is a library editor |
| `POST` | `/api/session` | `{ "credential": "<Google ID token>" }` | Verifies the Google token once, sets the 30-day session cookie, `{ signedIn: true, email, canUpdateAny? }`. `401` when the token is rejected. `500` when `SESSION_SECRET` is missing |
| `POST` | `/api/session/logout` | | Clears the session cookie when the request sent one. `{ signedIn: false }` |
| `GET` | `/api/layouts` | | `{ layouts: [{ id, title, width, height, created_at, updated_at, mine? }] }` for every saved layout. No auth. `mine: true` when the session cookie owns that row |
| `POST` | `/api/layouts` | layout | `201 { layout }`. Session cookie required |
| `GET` | `/api/layouts/:id` | | `{ layout }` for any saved id. No auth. `mine: true` when the session cookie owns it. Marks here are the shared layout’s marks, not a guest’s progress |
| `PUT` | `/api/layouts/:id` | layout | `{ layout }`. Session cookie required. The account must own the row, or its email must be one of the two library editors. An editor update leaves `user_sub` unchanged |
| `DELETE` | `/api/layouts/:id` | | `{ ok: true }`. Session cookie required, and only for that account’s row. Also deletes every `solve_progress` row for that puzzle |
| `GET` | `/api/layouts/:id/progress` | | `{ progress: { marks, ships, updated_at } }` or `{ progress: null }`. Session cookie required. Only that account’s marks and ships. `401` without a usable session. `404` when the layout does not exist |
| `PUT` | `/api/layouts/:id/progress` | `{ "marks": [ ... ], "ships": [ { "r": 1, "c": 0, "id": "ship" } ] }` | `{ progress }`. Session cookie required. Writes `solve_progress` for that `sub` and puzzle. `ships` may be omitted and then stores `[]`. Each ship is `{ r, c, id: "ship" }` on a cell of the puzzle. Any other id, including `barrel`, is `400` and does not write. Title, walls, windows, objects, characters, and `user_sub` in the body are ignored. The `layouts` row is not updated, so a guest ship is not added to `objects_json`. `400` when marks or ships do not fit the puzzle. `404` when the layout does not exist |
| `DELETE` | `/api/layouts/:id/progress` | | `{ ok: true }`. Session cookie required. Removes that account’s progress for the puzzle. `404` when the layout does not exist |

`width` is the column count and `height` is the row count (2–20). A layout body:

```json
{
  "title": "Manor study",
  "width": 9,
  "height": 9,
  "characters": ["A", "B", "C", "D", "E", "F", "G", "H", "V"],
  "walls": ["h,0,1", "v,2,3"],
  "windows": ["h,1,2"],
  "objects": [{ "r": 1, "c": 2, "id": "table" }],
  "marks": [{ "r": 0, "c": 0, "confirmed": null, "blocked": false, "pencil": [0, 1] }]
}
```

- `walls` are internal borders. `h,r,c` is the horizontal line under row `r` at column `c`. `v,r,c` is the vertical line to the right of column `c` in row `r`.
- `windows` uses the same keys. A window is drawn with a gap and is not also stored as a solid wall. Omit it, or send `[]`, when the board has none.
- `objects` is optional. Each entry is a furniture or obstacle id on a cell (`table`, `tree`, `chair`, `cash-register`, …). A cell usually has one object. It may have two when one id is `ship`, `bed`, `carpet`, or `oil-slick` and the other is an obstacle, or when one id is `ship` and the other is `chair` or `bed`: the ship, bed, carpet, or oil slick is the base and the other object sits on that cell. Save current and Update saved write both. Any other pair on the same cell keeps the later object. An empty array is a room-only layout; load it and add objects later. Object ids are lowercase slugs, so new kinds can be stored without a schema change. `register` and `cashRegister` are stored as `cash-register`.
- `marks` on a layout is optional solving state stored with that shared row: pencil indexes, a confirmed character index, or an X (`blocked`). Library editors uncheck “Save pencil marks and placements” to store only the rooms and objects. A guest’s solve progress uses the same mark shape, plus a `ships` list, but it is saved with `PUT /api/layouts/:id/progress` and is not written onto this row. A ship in `ships` belongs to that account. A ship in `objects` belongs to the shared puzzle.

## Import a layout file

The page’s **Import JSON** button is on Open a board, which is shown to library editors. It reads a local file and draws it with the same room walls, cells, and object tools. Nothing is downloaded. After import, add obstacles or marks. **Save current** is on the signed-in puzzle list and stores the layout in D1 for that Google account.

`examples/garden-path.json` is a small handmade sample, not a puzzle catalog:

```json
{
  "title": "Garden path",
  "characters": ["A", "B", "C", "V"],
  "rooms": ["AABB", "AABB", "CCCB"],
  "obstacles": [{ "r": 0, "c": 2, "id": "tree" }]
}
```

That room map is 4 columns by 3 rows. Cells that share a letter are one room. A different letter next door becomes a wall: `v,0,1`, `v,1,1`, `v,2,2`, `h,1,0`, `h,1,1`, and `h,1,2`.

A file can describe rooms in any of these ways:

- `rooms`, `zones`, `roomMap`, or `zoneMap`: a grid of room ids. Each row is an array (`[1, 1, 2, 2]`), a character string (`"AABB"`), or comma-separated ids (`"living room,study"`). A flat list of one id per cell is row-major and needs `width` and `height`. Adjacent cells with different ids become walls.
- `walls`, `wallSegments`, or `edges`: internal borders, with or without a room map. Extra walls are added on top of a map. Each entry can be `"h,r,c"` / `"v,r,c"`, `{ "dir": "h", "r": 0, "c": 1 }`, `{ "from": [0, 0], "to": [0, 1] }`, or `[[0, 0], [1, 0]]`. `h,r,c` is the line under row `r` at column `c`. `v,r,c` is the line to the right of column `c` in row `r`.
- `width` and `height` (columns and rows, 2–20). Optional when a room map sets the size. A wall-only file needs both.

Optional objects use `obstacles`, `objects`, `features`, or a grid in `obstacleMap` / `objectMap`. A cell is `{ "r": 0, "c": 2, "id": "tree" }` (`row`/`col`/`x`/`y` and `type` work too). Two entries may share `r` and `c` when one is `ship`, `bed`, `carpet`, or `oil-slick` and the other is an obstacle, or when one is `ship` and the other is `chair` or `bed`. Other duplicates on one cell keep the later object. Import JSON draws the file on the board. It does not update an existing saved layout id. In a grid, `""`, `"-"`, and `"."` are empty. Ids drawn by the picker: `chair`, `bed`, `carpet`, `car`, `oil-slick`, `horse`, `ship`, `table`, `bookshelf`, `cash-register`, `plant`, `tree`, `tv`, `statue`, `boulder`, `rubble`, `crate`, `bush`, `cow`, `boar`, `barrel`, `other`. Any other lowercase slug is kept so a later pass can still edit that cell; the grid shows it with the generic obstacle icon. `windows` uses the same `h,r,c` / `v,r,c` keys as walls.

`characters` defaults to `A` … `V` using `min(width, height)` labels, same as Create grid. `marks` uses the saved-layout shape. A character label such as `"A"` is accepted anywhere an index is accepted and stored as an index.

The same converter runs from the shell for a file already on disk. It prints the layout JSON, a D1 `INSERT`, or posts to the Worker:

```bash
node scripts/import-layout.mjs examples/garden-path.json
node scripts/import-layout.mjs examples/garden-path.json --sql > /tmp/garden-path.sql
npx wrangler d1 execute murdoku-layouts --remote --file=/tmp/garden-path.sql
node scripts/import-layout.mjs ./my-layout.json \
  --post https://murdoku-grid.mocholate.workers.dev \
  --key "$GOOGLE_ID_TOKEN"
```

`--title` replaces the title in the file. `--key` and `GOOGLE_ID_TOKEN` are a Google ID token. `--post` exchanges that token at `POST /api/session`, then sends the session cookie with the layout. It is not a shared secret. `--sql` can take `--user-sub` so the inserted row belongs to that Google account; an empty `user_sub` stays hidden from every signed-in list. The command rejects an `http://` or `https://` path. The same command accepts a pasted board saved as a local `.html` file.

## Playground board paste

A library editor pastes one board at a time into **Paste playground board** and chooses **Convert paste**. The grid draws the rooms. Add marks with the existing tools. **Save current** stores it in D1. This does not fetch the playground site.

Two inputs convert to the same `h,r,c` / `v,r,c` walls:

**Board HTML.** Cells are `board-cell` elements in row-major order. `board-cell-crossed` and `board-cell-special-crossed` become an obstacle (`other`, unless the cell has `data-object`). A line is thick when its `--line-thickness` is about 10px (8px or more). Playground edges are `board-edge-horizontal` / `board-edge-vertical` buttons with `data-testid="edge-h-ROW-COL"` or `edge-v-ROW-COL` (boundary indexes: `edge-h-3-1` is `h,2,1`). `board-edge-fixed` is the outer border and is not a room wall. A `board-object-window` on an edge is stored as a window. Paste every line in order, including the thin ones, or mark internal lines with `data-after-row` / `data-after-col` (1-based). `data-cols` and `data-rows` set the size when the cell count is not a square.

**Compact JSON.** `thickH` and `thickV` are 1-based: the line after that row or column, across the whole board. `crossed` indexes are 0-based and row-major. `examples/four-rooms.json` is the 6×6 case with four 3×3 rooms:

```json
{
  "title": "Four rooms",
  "width": 6,
  "height": 6,
  "thickH": [3],
  "thickV": [3],
  "crossed": [5, 18, 23, 26, 29, 30]
}
```

After row 3 is `h,2,0` … `h,2,5`. After column 3 is `v,0,2` … `v,5,2`. The crossed indexes land on `(0,5)`, `(3,0)`, `(3,5)`, `(4,2)`, `(4,5)`, and `(5,0)` as `other` obstacles. A later save can replace `other` with a tree, table, or any other object.

## Schema

`migrations/0001_layouts.sql` creates `layouts`. `migrations/0002_user_sub.sql` adds the owner column. `migrations/0003_windows.sql` adds `windows_json`. `migrations/0004_solve_progress.sql` creates `solve_progress`. `migrations/0005_solve_progress_ships.sql` adds `ships_json` on that table.

`layouts`:

- `id` — text primary key (UUID)
- `user_sub` — Google account `sub` that owns the row
- `title` — name
- `width`, `height` — columns and rows
- `walls_json` — room borders
- `windows_json` — window edges, same keys as walls
- `objects_json` — furniture and obstacles; safe to update on a later save
- `marks_json` — pencil marks, placements, and X cells saved with the shared layout
- `characters_json` — labels, which also drive the colors
- `created_at`, `updated_at` — ISO-8601 timestamps

`solve_progress` is one row per Google account and puzzle:

- `user_sub`, `layout_id` — primary key. `user_sub` is the session `sub`. `layout_id` is the layout id
- `marks_json` — that account’s pencil marks, placements, and X cells
- `ships_json` — that account’s ships (`[{ "r", "c", "id": "ship" }]`). These are not copied onto `layouts.objects_json`. A guest ship may use a cell that already holds a layout chair, bed, or obstacle; that object stays on the layout row and the ship is drawn under it. An editor’s ship is a layout object instead
- `updated_at` — ISO-8601 timestamp of the last progress save

`0002`, `0003`, and `0005` are plain `ALTER TABLE` statements. `0004` creates `solve_progress`. Run them once with `npm run db:migrate` before deploying the Worker that expects `user_sub`, `windows_json`, `solve_progress`, and `ships_json`. If migrate reports a duplicate column, the column is already present; continue with `npm run deploy`. The Worker also adds a missing column, and creates `solve_progress` if it is missing, when it opens, so a database created by an earlier migration still loads. A `solve_progress` table that has no `ships_json` column gets one the next time the Worker opens.

## Local

API tests use an in-memory D1 stand-in (no Cloudflare login):

```bash
npm test
```

Click through the UI the same way. The board works before sign-in. Paste and import are for library editors. A guest saves solve progress after Google sign-in, which needs `SESSION_SECRET` in `.dev.vars` (see above). Unsigned marks stay in the browser.

```bash
npm run dev:local
```

Open http://localhost:8787 so the browser will store the Secure session cookie. `http://127.0.0.1:8787` still serves the page for unsigned play.

Wrangler’s local runtime reads `.dev.vars`:

```bash
npm install
npm run dev
```

## Deploy

Workers Builds deploys this Worker automatically on a push or merge to `main`. The existing `murdoku-grid` Worker is connected to this GitHub repository. The production branch is `main`. No build command is set, and the root directory is the repository root. The deploy command is `npx wrangler deploy`, the same command as `npm run deploy`. The Wrangler `name` stays `murdoku-grid`.

Connecting the repository leaves the commits already on `main` unpublished. A new commit on `main` triggers the first production build. Later pushes and merges to `main` deploy the same way. [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) documents this connection.

A push to a branch other than `main` runs `npx wrangler preview`. `wrangler.jsonc` includes an empty `previews` block so that command can run. The block does not copy the production D1 binding.

The D1 database already exists in the Cloudflare account:

- name: `murdoku-layouts`
- id: `99a3ebdf-139e-4421-8736-fa32f9d261d8`

That id is in `wrangler.jsonc`. `layouts` is already created there, so the migration’s `CREATE TABLE IF NOT EXISTS` is safe and records Wrangler’s migration history.

`npm run deploy` remains a manual fallback from a machine logged in with `npx wrangler login` (or `CLOUDFLARE_API_TOKEN`):

```bash
openssl rand -base64 32 | npx wrangler secret put SESSION_SECRET
npm install
npm run db:migrate
npm run deploy
```

`deploy.sh` applies the remote migration and deploys. It does not set `SESSION_SECRET`. Set that secret before relying on sign-in. Unsigned play still works if the secret is missing; `POST /api/session` then returns 500. After deploy, add `https://murdoku-grid.mocholate.workers.dev` as an authorized JavaScript origin on the Google OAuth client so the Google button can finish. The button is unchanged. The Worker session is what keeps the account signed in.

Workers assets serve `index.html`. `/api/*` runs the Worker first, same pattern as `laukim/cube-learning` (`3x3coach`). `.assetsignore` keeps the Worker source, migrations, and `node_modules` off the public asset upload.

The workers.dev hostname is `murdoku-grid.mocholate.workers.dev`.
