# Design

The deck is a quiet reading surface in one of three themes: warm (the default, dark with a warm grey), black (the deck as it first shipped, black on black) and light. Borders are hairlines; colour is kept for meaning (diff lines, status marks, links).

Every colour lives as a token in `src/index.css`. Components use the Tailwind names (`bg-wash`, `text-subtle`), never raw colours or arbitrary values. Anything a utility class cannot express goes into an `@utility` in `index.css`.

## Theme

The theme sits on `<html data-theme>` (`src/lib/theme.ts`) and is picked at the foot of the key sheet (`?`), or under Settings in the phone's ⋯ sheet; it is kept per viewer in `localStorage` (`review-deck-theme`). An inline script in `<head>` applies the stored one before the first paint. Each theme is one block of the same tokens in `index.css`; `:root` falls back to warm. A theme change eases every colour over 200ms (`data-theme-shift`), never anything else. The table lists the black theme's values; warm uses `oklch` greys at hue 70 (`border` 0.26, `input` 0.33, diff tints at 10%), light the same names for a light page. Markdown uses `prose-tokens`, which sets every `--tw-prose-*` from the tokens, so it reads in each theme.

| Token                                     | Value                 | Use                                                    |
| ----------------------------------------- | --------------------- | ------------------------------------------------------ |
| `background`                              | `oklch(0 0 0)`        | Page, diff context lines                               |
| `foreground`                              | `oklch(0.93 0 0)`     | Body text, picked option ring                          |
| `muted-foreground`                        | `oklch(0.65 0 0)`     | Secondary text, table headers, sidebar rows            |
| `subtle`                                  | `#707070`             | Tertiary text: domain labels, empty states, timestamps |
| `secondary`                               | `oklch(0.22 0 0)`     | Hover and current row in the sidebar                   |
| `border`                                  | `oklch(0.27 0 0)`     | Every 1px divider and card edge                        |
| `wash`                                    | `#0a0a0a`             | File headers, pane labels                              |
| `row-hover`                               | `#111111`             | Table row hover                                        |
| `accent`                                  | `oklch(0.55 0.2 255)` | Selection bar, new-reply mark, compare divider         |
| `success`                                 | `#62c073`             | "Recommended", ✓✓ seen                                 |
| `claude`                                  | `#52a8ff`             | Claude's name in message meta                          |
| `bubble` / `bubble-mine`                  | `#1a1a1a` / `#2a2a2a` | Chat bubbles: Claude / reviewer                        |
| `composer`                                | `#1f1f1f`             | Message composer fill                                  |
| `line-add` / `line-del` / `line-selected` | 14–16% tints          | Diff row backgrounds                                   |
| `sign-add` / `sign-del`                   | `#62c073` / `#ff6b6b` | `+` / `-` signs                                        |
| `shot`                                    | `#ffffff`             | Behind screenshots, so transparent PNGs read           |
| `overlay`                                 | `rgb(0 0 0 / 0.85)`   | Gallery backdrop                                       |
| `pr-open` / `pr-merged`                   | `#3fb950` / `#ab7df8` | Pull request state icons on GitHub links, as GitHub    |
| `pr-draft` / `pr-closed`                  | `#9198a1` / `#f85149` | Pull request state icons on GitHub links, as GitHub    |
| `stand-filed` / `stand-waiting`           | `#8f8f8f` / `#a1a1a1` | Comment marks: not picked up, picked up                |
| `stand-answered` / `stand-asked`          | `#52a8ff` / `#ffb224` | Comment marks: answered, waiting on you                |
| `stand-settled`                           | `#62c073`             | Comment mark: settled                                  |
| `scope-add` / `scope-add-hover`           | opaque green tints    | A pinned scope line that is an added row               |
| `scope-shadow`                            | `rgb(0 0 0 / 0.9)`    | Shadow under the pinned scope lines                    |

Syntax colours are the `--tk-*` variables, applied to Prism `.token.*` classes in `@layer base`.

## Type

- Geist for text, Geist Mono for code.
- Slide title: `text-2xl/tight font-semibold tracking-tight`.
- Prose: `@tailwindcss/typography` with `prose-invert`, capped at `max-w-prose`. Tables are exempt and take the full slide column.
- Inline code in Markdown (slides, tables, chat) is a chip: `bg-secondary`, `rounded-sm`, 0.875em, weight 500.
- Chat and composer text: `text-sm/6` (14px on a 24px line).
- Meta and labels: `text-xs` or `text-sm` in `muted-foreground` or `subtle`.
- Numbers that line up (counts, line budgets) are `tabular-nums`.

## Spacing

Tailwind's 4px scale. The steps in use:

| Step        | px     | Where                                                      |
| ----------- | ------ | ---------------------------------------------------------- |
| `0.5`       | 2      | Gaps between sidebar rows                                  |
| `2`         | 8      | Chat message gap                                           |
| `2` / `2.5` | 8 / 10 | Row padding, option card gap                               |
| `3`         | 12     | Card padding, table cell inline padding                    |
| `4`         | 16     | Slide block gap, right sidebar padding (even on all sides) |
| `5`         | 20     | Sidebar group gap                                          |
| `6`         | 24     | Slide padding, left sidebar block padding                  |

Layout widths: left sidebar `w-70` (280px), right sidebar `w-85` (340px), slide column `max-w-228`. The top bar is `h-14`, mirrored by `--bar-height` so sticky file headers sit under it. Both sidebars appear from `xl`; below it the slide stacks above the answer panel.

## Radii

| Token        | Value | Where                                                |
| ------------ | ----- | ---------------------------------------------------- |
| `rounded-sm` | 4px   | Badges, inline screenshots                           |
| `rounded-md` | 6px   | Cards, diff files, media panes, inputs, chat bubbles |
| `rounded-lg` | 8px   | Sidebar rows                                         |

## Controls

- Build on the Base UI parts in `src/components/ui`: Tooltip, PreviewCard, Menu, RadioGroup, Dialog, Collapsible, ScrollArea, Separator, Toast. No hand-rolled popovers, dialogs or scroll containers.
- Those parts own their look. Pages pass a variant or size, never a `className`; layout goes on a plain wrapper. `pnpm lint` enforces it.
- An action with a clear glyph is an `IconButton` (lucide icon, ghost by default). It takes a `label`, used for both `aria-label` and the tooltip, and an optional `shortcut` from `src/lib/shortcuts.ts`.
- The tooltip shows the label, then the shortcut as `<Kbd>` keys, only when one exists. Use `Hint` for a tooltip on something that isn't a button. No `title` attributes.
- A button never shows its key at rest. Holding ⌘ (or ctrl) on its own for 300ms shows every key (`useKeyReveal` sets `data-keys` on `<html>`): a `key-badge` on an icon button's corner, and a `KeyTip` over a text button or switch, a tooltip holding only the key. Showing a key never moves anything: no key sits in the flow beside a label, and the review panel's key list floats over the top of its list. A `KeyTip` with a `label` also opens on hover, with the label before the key. Any other key, letting go, or leaving the window hides them. A sheet's `Esc` and a hint that teaches a key inside an open field (search's `/` and `↵`) stay visible.
- Keep text where a glyph would be ambiguous: "Reply…", the option cards, menu items.
- Window shortcuts ignore keys while the reader types in a field, and while the gallery or a menu is open.

| Keys  | Action                                                      |
| ----- | ----------------------------------------------------------- |
| ← / → | Previous / next point, or image or recording in the gallery |
| N     | Next point waiting for you                                  |
| L     | Copy link to this point                                     |
| ⌘↵    | Send the previewed option                                   |
| ↵     | Send a message                                              |
| Esc   | Cancel a reply, close the gallery                           |

- The ⋯ menu in the top bar holds copy link, copy point id and copy point file path. Each copy confirms with a toast.
- Each build carries an id (`VITE_BUILD_ID`), served at `/build-id`. The page checks it every 10s and on window focus. Once the id differs from the page's, "A new version is ready" appears centred under the top bar, `bg-popover` like a toast, with a `RotateCw` Reload icon button. A failed check, as while the server restarts, shows nothing.

### Hover

Every control answers the pointer, and focus-visible shows the same change (or the ring). Disabled controls show nothing.

| Control                                                                          | Hover                                                            | Where it lives                                              |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| Rows and ghost controls (sidebar rows, group headings, menu items, icon buttons) | `bg-secondary` or `bg-muted` tint                                | `Button` variants, `CollapsibleTrigger`, `DropdownMenuItem` |
| Cards and outlined controls (option cards, "Reply…", composer)                   | Border brightens one step; option cards also tint `secondary/50` | `RadioGroupItem` variants, `hover-border`                   |
| Quiet text buttons ("#n · show", resolved thread line)                           | `muted-foreground` to `foreground`                               | `hover-text`                                                |
| Images that open or pin (screenshots, story snapshots)                           | 2px `muted-foreground` outline, 2px out; `ring` on focus         | `hover-outline`                                             |
| Links in prose                                                                   | `claude` colour, underline from `subtle` to full                 | `prose-links`                                               |
| Diff rows                                                                        | Reveal the `+`; the `+` itself grows to 110%                     | `diff-file.tsx`                                             |
| Before / After slider                                                            | Divider widens from 2px to 4px                                   | `media-block.tsx`                                           |
| Table rows, wording rows                                                         | `row-hover`                                                      | `deck-table`, `wording-block.tsx`                           |
| Full-width fold rows ("Show all 36 lines")                                       | `row-hover`, text `muted-foreground` to `foreground`             | `CollapsibleTrigger` `row` size                             |

- Every button, link, radio and menu item gets `cursor: pointer` from `index.css`; images keep `zoom-in`, snapshots `crosshair`, the slider `ew-resize`.
- Colour changes take 150ms ease-out.
- Put a new hover on the shared part or utility, never on one call site.

## Sidebar

- A search field sits above the groups, outside the scroll area: `h-9 rounded-lg border bg-composer`, a search icon, and `/` as a `Kbd` while it's empty. `/` focuses it, `Esc` clears it and blurs. The query is per viewer, in component state. It matches the short title, title, number and domain: the query's words must start consecutive words of one field, so "PR 1" finds PR 10–15. While searching, every matching group is open, empty groups and the task line are hidden, counts are of the matches, and nothing matching shows "No matches".
- Groups in order: Working on now, Waits for you, On me, Resolved. Each group is a Collapsible. Resolved starts collapsed, and each viewer's open groups are remembered in localStorage. A point with no options and no status sits under Resolved.
- Group headings stick to the top of the sidebar's scroll area: `pt-1` over an `h-11` trigger (48px), sentence case, `text-sm font-medium`, a chevron that turns when open, and the count as a `rounded-full bg-secondary` pill.
- "Waits for you" is split by section domain. Each domain label sticks under the group heading (`top-12`) with `pt-3 pb-2`, in `text-xs font-medium subtle`, sentence case, and the next domain pushes it off. Every section in `deck.yaml` must name a `domain`; the schema rejects an empty one.
- The list fades 28px at the top once scrolled and at the bottom while more is below (`queue-scroll`). The top fade starts under whichever headings are stuck, so headings never fade.
- Sticky headings carry `data-sticky`. A Collapsible panel clips with `overflow-clip`, not `overflow-hidden`, so it never becomes their scroll container.
- Rows show the short title on one line. No tooltips on rows or activity marks.
- A title that doesn't fit fades out at its right edge (`marquee`). On hover or focus, after 300ms, it slides left at 40px/s to reveal its end, with fades on both edges. The shift and duration are measured from the row's ref into `--marquee-shift` and `--marquee-duration`. A title that fits never moves, and under reduced motion nothing slides.
- After 400ms on a row whose title is cut off or whose point has a message, a preview card (`QueuePreview`, one detached Base UI PreviewCard for the whole list) opens 12px to the right of the row, `w-80 bg-popover`: the full title in `text-base/6 font-medium`, then the domain with a folder icon and the point number, then the state, the activity meaning and the time of the last message.
- A row whose title fits and has no message opens no card.
- The card closes when the sidebar scrolls and hides while its row is clipped, so it never sits over the sticky headings.
- Hover and current row: `bg-secondary text-foreground`, 150ms ease-out colour transition, `rounded-lg`.
- Activity marks on the right: `●` accent for a new reply, `✓` subtle for sent, `✓✓` success for seen.

## Answer panel

- No header: the options start at the top, and the chat follows with no divider.
- Options are a RadioGroup of cards. The sent option keeps a `muted-foreground` border and a Sent badge.

### Hold to send

- A click previews an option. Holding it for 0.5s sends it: pointer down, or Space / Enter held on the focused card.
- While held, a `foreground/10` fill (`hold-fill`) sweeps left to right over 0.5s, linear. Letting go early rewinds it in 200ms, and nothing is sent.
- The previewed card reads "Hold to send · ⌘↵". ⌘↵ sends it at once.
- On send, the Sent badge turns success with a check and settles in (`animate-settle`, 200ms).
- Under reduced motion the fill moves in four steps, and the badge only fades.

### Option previews

- An option with its own `blocks` (see `AGENTS.md`) shows a `size-3.5` `Eye` at the end of its label row, `subtle`, turning `foreground` while the slide shows that option.
- The slide shows the previewed option's blocks, else the sent one's, else the recommended one's, else the point's own. The preview is kept per point and dropped on moving to another point.
- While an option's blocks are shown, a `text-xs subtle` line above them reads "Showing: <label>", the label in `muted-foreground`.
- Swapping cross-fades: the old blocks fade out (`animate-fade-out`) over the new ones fading in (`animate-fade-in`), 160ms, in one grid cell. Both are fades only, so reduced motion keeps them.

## Chat

- Its own scroll area between the options and the composer, pinned to the bottom while the reader is at the bottom.
- Top and bottom edges fade with a mask when there is more to scroll.
- Bubbles: `rounded-md px-3 py-2 text-sm/6`, at most 11/12 of the column. Claude's are `bg-bubble`, left-aligned; the reviewer's are `bg-bubble-mine`, right-aligned.
- Meta line above each bubble: author, time, and `on vN` when the message is about an older revision.
- Delivery sits under the last message of a chat or line thread when the reviewer wrote it; once Claude answers, the answer says it was seen. `text-xs subtle`, a `size-3` icon then the word: `Check` "Sent", or `CheckCheck` "Seen" once the comment has a `seenAt` (written by `rdeck take`) or is in the `rdeck` cursor. "Seen" has a `Hint` with the relative time ("Seen 5m ago"). A change fades in (`animate-fade-in`), which reduced motion keeps.
- Composer: one box, `rounded-xl border bg-composer px-3 pt-2.5 pb-2`; the border lightens to `muted-foreground` on focus. A pointer down anywhere in the box but its buttons and thumbnails focuses the text with the caret at the end. The text grows with its content from one line to 176px, then scrolls; placeholder in `subtle`.
- The send action is an `icon-sm` icon button (`CornerDownLeft`, ↵) at the box's bottom right, disabled until there is something to send. Thread replies add an × cancel icon button (Esc) beside it; no full-size buttons.
- Enter sends, Shift+Enter breaks a line, Esc cancels a thread reply.
- Pasted screenshots become `size-14` thumbnails above the text, with a spinner while uploading and a × to remove. Their Markdown image links are appended to the message only when it is sent, never spliced into the text.

## Code diffs

- One card per file: sticky header with the path (ellipsis from the left) and the revision label.
- Rows are a grid of old number, new number, sign, code. Numbers and the `+` comment button stay sticky while the code scrolls sideways.
- Gaps between hunks are a single muted row.
- Selected lines get the `line-selected` tint and a 3px accent bar on the left.
- Line threads sit under their last line, at most 40rem wide. A resolved thread folds to one line, a Collapsible. Resolve and reopen are icon buttons (`Check`, `RotateCcw`) beside "Reply…".

## Tables

Comparisons, and lists of items that share attributes, are tables, not bullet lists. Write them as GFM tables in `points/*.md`; `MarkdownTable` renders them with the `deck-table` utility. A table spans the full slide column and scrolls sideways in its own container when it can't wrap to fit.

| Rule         | Value                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Header row   | 13px, `muted-foreground`, weight 500, no wrap                                                                                           |
| Cells        | 8px block, 12px inline padding, top-aligned, `muted-foreground`                                                                         |
| Dividers     | 1px `border` under every row but the last                                                                                               |
| Hover        | Row tints to `row-hover`                                                                                                                |
| First column | `foreground`, weight 500, no wrap: the row's term                                                                                       |
| Inline code  | The same chip as in prose: `bg-secondary`, `rounded-sm`, 0.875em, weight 500 (`prose-code-chips`)                                       |
| Numbers      | Right-align the column (`---:`); cells become tabular-nums, no wrap                                                                     |
| Index column | An empty, `#`, `No.` or `Step` first header makes the first column a muted, 1%-wide index, and the second column becomes the bold label |

```md
|     | Area       | What it adds               | ~ lines |
| --- | ---------- | -------------------------- | ------: |
| 1   | Flowcharts | Canvas and edge extensions |    +650 |
```

A table whose header row is exactly `Term | Means` is a glossary. It starts folded behind a "Terms" Collapsible: the `sm` trigger (`text-xs`, `hover-text`) with a chevron that turns when open. Opened, it is the same table.

## Wording

A `wording` block (see `AGENTS.md`) shows each renamed line as one merged line of words, so a one-word change reads at a glance.

| Rule      | Value                                                                                  |
| --------- | -------------------------------------------------------------------------------------- |
| Card      | `rounded-md` border, 1px `border` between rows, `px-3 py-2` per row                    |
| Label     | `text-xs/6 subtle tabular-nums`, `w-20` beside the line from `sm`, above it below `sm` |
| Line      | `text-sm/6`, wraps (`wrap-break-word`)                                                 |
| Unchanged | `subtle`                                                                               |
| Removed   | `<del>`: `sign-del`, struck through in the same colour                                 |
| Added     | `<ins>`: `sign-add` on a `line-add` tint, `rounded-sm px-0.5`, no underline            |
| Hover     | Row tints to `row-hover`, like table rows                                              |

A row with an empty `before` is a new line: the whole line shows as added.

## Test source

A recording (see `AGENTS.md`) shows its test's source between the video and the video's comments, so the reader can check what the test does while it plays.

| Rule     | Value                                                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Header   | `bg-wash`, `px-3 py-2`, `font-mono text-xs subtle`: the file's base name and start line (`layout.spec.ts:64`); the full path in a `Hint` |
| Code     | Diff rows (`diff-row` inside `source-rows`) with only the new line number; the number stays sticky while the code scrolls sideways       |
| Comments | Line numbers are the file's. Selecting, hover, the composer and threads are the code diff's, on the `new` side of the recording's `file` |
| Type     | `text-xs/relaxed` below `sm`, `text-sm/relaxed` from it                                                                                  |
| Length   | The whole test always shows; a reviewer reads a test end to end, so it never folds                                                       |

## Recordings

Three or more recordings on a slide (see `AGENTS.md`) are one block of poster tiles, not a stack of players.

| Rule    | Value                                                                                                                                        |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Card    | `rounded-md` border; a `bg-wash` header with "Recordings", the count as a `rounded-full bg-secondary` pill, and the specs and branch in mono |
| Columns | By the block's own width (container queries): 1, 2 from `@sm`, 3 from `@xl`, 4 from `@4xl`; `gap-x-4 gap-y-5`                                |
| Tile    | The poster at 16:10 (the recordings' own 1440×900), `object-cover`, lazy-loaded, `rounded-md` border, on `bg-wash` when there is no poster   |
| Glyph   | A `size-9` `bg-overlay` circle with a filled `Play`, 80% opacity, full on hover and focus                                                    |
| Length  | `m:ss` bottom right, `bg-overlay rounded-sm font-mono text-xs tabular-nums`; absent when the server could not read it                        |
| Caption | `when …` in `text-xs muted-foreground`, then `then …` in `text-sm foreground`, clamped to 2 and 3 lines; a comment count in `subtle`         |
| Group   | Tiles in a row that share a `when …` sit under it as a `text-xs font-medium muted-foreground` heading and show only `then …`                 |
| Hover   | The whole tile is one button; the poster takes the `hover-outline` look through `hover-outline-group`                                        |

The tile opens the gallery (the same Dialog, close button, counter and ←/→ arrows as an image). The video sits on the left, fit to the viewport less 9rem; a 30rem panel on the right, from `lg`, holds the caption (`bg-wash`, the `when …` and `then …` lines, the branch, and a `SquareArrowOutUpRight` editor link), then the test source and the video's comments, scrolling inside the panel. Below `lg` the panel follows the video and the gallery scrolls.

## Review

A `review` block (see `AGENTS.md`) reads a branch through adiff: the file tree on the left, the selected file's diff on the right.

| Rule    | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame   | On a slide a `rounded-md` border and `review-height` (min of 42rem and 75vh); the `/review` page and the zoom fill the window with no frame                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Chrome  | Header, tree and panel share one `bg-wash` surface; the diff is a sheet on it (`review-diff`): `bg-background`, a 1px `border` and 12px corners where it meets the tree and the panel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Header  | 44px: the branch (`font-mono text-ui`), "vs <base>▾" (a commit as 7 characters), the pull request; then a progress bar with "N of M reviewed", the agent control, a "? Keys" button and Zoom. No key bar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| File    | The diff's header splits the path: folder in `subtle`, name in `foreground`; on the right "Mark reviewed" (a checkbox that turns green, with its `m`) and Open in editor. A slide's code block keeps the commits instead                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Tree    | `font-mono text-xs/5` pill rows (`rounded-md`) inset 8px, 0.75rem per level with a hairline guide per level (`review-indent`), single-child folders merged                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Rows    | Selected file `bg-secondary text-foreground`; the key cursor a 2px accent tick inside the pill (`tree-cursor`); a reviewed file in `subtle`; "new"/"deleted"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Marks   | `+` new, `−` deleted, `→` renamed and a copy icon for copied, each with a tooltip naming the old path; `bin` and `gen` in `subtle` for binary and generated files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Layers  | `s` shows the reading order. On top a map of the branch (`layer-seg`): a 6px segment per layer, as wide as its files, green as far as they are read, the layer being read a lighter grey; under it "Layer N of M" and the files read. Read layers fold into one row ("2 layers read · 17 files"). A layer row: its number (a green `✓` once read), title in `text-ui`, "21 files · +4.2k −74" (the lines inside the layer's own spans, as adiff counts them), the layer's comment mark and count as adiff gives them, "0/21" and a chevron. Open, it shows the agent's note in full and its files under their folders: names cut in the middle (`name-fit`), read ones `subtle` with a `✓`, unread ones with their part's `+lines` in this layer, the part's comment mark before the name. On a layer's last file the next layer is a card in place of its row. A stale order is a neutral card with Reorder `L`; a question from the agent puts an amber "Up next" card first. The map strip and the open layer's row stay pinned as the rail scrolls (`data-pinned`; the keyboard cursor keeps clear of them); the summary scrolls away. Layers and the read-layers row open and close over 180ms (`fold`), their chevrons turn (`turn`), the map fills grow over 400ms, and the cards rise in (`animate-enter`). The cursor is a `secondary` fill with a foreground tick (`tree-cursor`), on layers and files alike. A ticket (a layer that holds sublayers) is a row like a layer's: its number, title, its parts' size together, "1/3 parts" with "parts" in sans, and, closed only, its parts' loudest comment mark and count; it never pins and takes no tick. Its parts sit under its title (`ps-6.5`), numbered 2.1, 2.2 in a 26px column, each a layer row that pins as one does (`bleed-part` once stuck); their files start under the part's title. In a ticket the cursor is the wash alone, with no tick. On the map a ticket's segments sit 1px apart in one group (`layer-tk`) |
| Panel   | Entries are 8px-rounded cards: the place in mono, a "N new" chip (`accent/22`, `claude` text), the text clamped to two lines; their actions show on hover or focus, always on touch (`panel-actions`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Folds   | Quiet rows: no fill or border, the buttons in `subtle`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Images  | Before / After figures above the diff, `max-h-80` on `bg-shot`, read through `/decks/<deck>/review-image` and shown only as `<img>`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Diff    | The code diff's `DiffFile`, scrolling inside the pane (`review-diff` resets `--bar-height` so its header sticks to the pane's top)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Scope   | Up to 4 pinned lines overlaid under the file header (`scope-stack`): the rows' own height, gutter, colours and tint, `row-hover` on hover, a 1px `border` and shadow under the last; the last slides up as its scope ends                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Marks   | `○ ◎ ● ◉ ✓` drawn as 10px SVG glyphs in the `stand-` colours, centred in a fixed `stand-slot` (1rem by one line): the tree's last column, the rail's gutter, the diff's 1.25em lead column, each line's as adiff decides it. No pill and no count, except a line only settled threads sit on: its `✓` is a button with a `text-2xs` count at its corner past one; the tooltip and sr-only label carry the words and the count                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Editor  | `SquareArrowOutUpRight` `size-3.5` over the sign on row hover, `subtle` to `foreground`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Settled | A settled thread takes no row: its line keeps the `✓`, the file header says "N settled", and an open card on the same line says "N settled here". The `✓`, that link or `l` on the line opens a Base UI Popover (`settled-pop`) under the line, over the code: "N settled on line L", then one row per thread; one thread opens at once, with Back, its messages, Reply and Reopen. On a phone the line number is the target and the list is the sheet. The comment `+` steps past a `✓` it would cover                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Zoomed  | A Dialog over the deck (`data-review-zoom`); the slide keeps a dashed placeholder of the same height                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

Hovering a name in the diff (see `AGENTS.md`) opens a type card under it: the Base UI PreviewCard with `size='code'` (`type-hover`: as wide as its text, at most 40rem, scrolls past 24rem), 4px below the name. The quick info is `font-mono text-xs/5`, coloured with the `--tk-*` tokens; JSDoc follows in `muted-foreground`: its prose as paragraphs (JSDoc's hard wraps joined), with `code`, links and emphasis drawn; each tag as a row with its name in mono `subtle` (`tag-rows`), a `@param`'s name as code; a tag with no text as a small chip. Then the definition as `path:line` in `subtle`, a file in `node_modules` shortened to its package and its path inside it (the full path in the title), a `hover-text` button when the file is in the review. It fades and scales from 97% over 150ms, stays open while the pointer is on it, and closes 120ms after the pointer leaves both.

The overlays the keys open (`?` keys, `b` base, `/` search) are one sheet: the Dialog with `variant='sheet'` (`dialog-sheet`), `bg-popover`, `rounded-xl` border with `shadow-sheet`, 12vh from the top, at most 40rem wide, over the `overlay` scrim, also when the review is zoomed. A header holds the title and an `Esc` `Kbd` that closes it; the body scrolls; a `bg-wash` footer holds the editor choice or the search hint. The key sheet groups the keys in two columns, each key a `Kbd`, right-aligned in a 4rem column, the words in `muted-foreground`. Lists (bases, matches) are `rounded-md` rows that tint `secondary` on hover and focus. The search field is the sidebar search's. Focus starts in the field, the first row, or the sheet, stays inside it, and goes back on `Esc`. The block's keys pause while a sheet is open.

Keys work while focus is inside the block, and anywhere while it is zoomed. They never take ← and →, which still move between points.

| Keys       | Action                                     |
| ---------- | ------------------------------------------ |
| J / K, ↓ ↑ | Move the cursor; a file under it opens     |
| ] / [      | Next / previous file, opening its folder   |
| S          | Files by folder, or by layer               |
| M          | Mark the open file reviewed, or unmark     |
| F          | Hide reviewed files                        |
| Z          | Zoom in or out                             |
| Shift+S    | Pin the scope above the diff, or not       |
| E          | Open the cursor line in your editor        |
| L          | Open a fold, or the line's settled threads |
| Esc        | Leave zoom                                 |

## Phone

At 767px or less the review follows iOS 26 Safari.

| Part     | Rule                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bar      | Floats 8px above the safe area (`phone-bar`), frosted (`glass`). Files and panel: a 48px capsule with Files and Review tabs (Review with an unread badge) and a Search circle apart      |
| Diff bar | Previous circle, a capsule with Reviewed (an empty circle that cross-fades to a green `CircleCheck`) and Comment (always lit; with no line picked it says how to pick one), next circle  |
| Hiding   | The bar slides away while the reader scrolls a list down and comes back when they scroll up, near the top, or close a sheet; it also steps aside for a sheet and the comment box         |
| Header   | Files: the branch, a filter circle (hide read, tinted when on) and ⋯; a full-width progress bar, "N of M reviewed" with "Next unreviewed ›" in `claude`, the base as a chip              |
| Sheet    | ⋯ opens a floating sheet: inset 8px, 12px above Safari's bar, 34px corners, a grabber and a round close; rows grouped in 18px cards, a 30px icon tile, a note under jargon, iOS switches |
| Switch   | 64×28 track, a 38×24 pill thumb that slides 240ms; on is `sign-add`                                                                                                                      |
| Comment  | A frosted card fixed just above the keyboard and Safari's bar, from the visual viewport (`--kb`), 44px targets                                                                           |
| Code     | Wrapped lines hang their continuation 2ch in; the list keeps no lasting selection                                                                                                        |

## Motion

Nothing appears or disappears instantly, and nothing a key does waits on an animation: moving with `j`/`k`, `]`/`[`, `n`/`N` or `Tab` is instant. The curves are `--e-out` `cubic-bezier(0.23, 1, 0.32, 1)`, `--e-inout` `cubic-bezier(0.77, 0, 0.175, 1)` and `--e-drawer` `cubic-bezier(0.32, 0.72, 0, 1)`.

| Change                 | Motion                                           | Time and curve                                      |
| ---------------------- | ------------------------------------------------ | --------------------------------------------------- |
| Press                  | scale 0.97 (`press`)                             | 120ms `--e-out`                                     |
| Hover, colour          | colour only                                      | 150ms ease                                          |
| Tooltip                | fade, scale 0.97 from the trigger (`pop-tip`)    | 125ms; the first waits 400ms, the next open at once |
| Menu, popover          | from its trigger (`pop-menu`)                    | 160ms in, 120ms out                                 |
| Phone sheet            | slides up                                        | 320ms `--e-drawer` in, 220ms out                    |
| Desktop dialog         | fade, scale 0.98, centred                        | 200ms                                               |
| Toast                  | rises 8px (`pop-toast`)                          | 220ms in, 160ms out                                 |
| Theme switch, switches | the pill slides (`segment-pill`, `switch-thumb`) | 240ms `--e-inout`                                   |
| Phone bar on scroll    | slides away and back                             | 240ms                                               |
| Reviewed toggle        | icon cross-fade with a 2px blur (`icon-swap`)    | 160ms                                               |
| Progress               | the width grows (`progress-fill`)                | 400ms `--e-out`                                     |
| Review panel           | its column widens (grid track), it slides in     | 200ms `--e-out`                                     |
| Phone screen change    | pushes in from the right, back from the left     | 360ms `--e-drawer`                                  |
| Phone tabs             | one pill slides to the tab shown (`tab-pill`)    | 240ms `--e-inout`                                   |
| Row hover              | none: rows light up at once                      | 0                                                   |
| Theme                  | the page cross-fades (view transition)           | 200ms                                               |

Reduced motion keeps the fades and colour changes and drops the movement and scaling. The older rules below still hold for the rest of the deck.

| What                                                           | How                                                                                                 |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Tooltip, menu                                                  | Fade and scale from 95%, from the trigger's `--transform-origin`, 150ms                             |
| Sidebar preview card                                           | Fades and slides 4px from the row, 150ms                                                            |
| Dialog, gallery                                                | Backdrop fades; the popup fades and scales from 98%, 200ms                                          |
| Toast                                                          | Fades and rises 8px, 200ms                                                                          |
| Collapsible (sidebar groups, threads, glossaries, test source) | Height to and from `--collapsible-panel-height` with a fade, 200ms                                  |
| New chat message, attachment, slide, mark, new-version notice  | `animate-enter`: fade and rise 4px, 160ms. Only the new item animates; a slide keys on its point id |
| Line comment box, reply box, new line thread or reply          | Room first, then content (below)                                                                    |
| Colour changes (rows, cards, composer)                         | 150ms                                                                                               |

- Durations stay within 120–200ms, ease-out, set with Base UI's `data-starting-style` / `data-ending-style`.
- Under `prefers-reduced-motion` everything fades only: no scale, height or movement.

### Room, then content

What opens under a code row first makes room, so the rows below slide down, and only then comes in. Both parts live in `room.tsx`.

| Step    | Opening                                                          | Closing                                      |
| ------- | ---------------------------------------------------------------- | -------------------------------------------- |
| Room    | Height from 0 to the content's, 200ms ease-out                   | Collapses to 0 over 200ms, starting at 100ms |
| Content | Fades and rises 4px over 160ms, starting at 180ms (20ms overlap) | Fades and drops 4px over 120ms, at once      |
| Reduced | Room snaps open; content fades over 120ms                        | Content fades over 120ms; room snaps closed  |

- `RoomPanel` is a Collapsible with the `room` content variant (`room-panel`, `room-content`), for what opens and closes in place: the line comment box, the reply box and the "Reply…" row it swaps with.
- `RoomEnter` (`room-enter`) plays once when a thread or reply mounts: `grid-template-rows` from `0fr` to `1fr` from 100ms, then the content from 280ms. Threads already shown when the code block mounts don't play it.
- Posting refreshes the comments, then closes the box, so the box's room collapses while the thread's opens, on the same curve from 100ms. The rows below move once, by the difference in height, and the thread fades in last.
- Rooms clip with `overflow: clip` and a 4px clip margin, so focus rings at their edges still show.

## Media

- Two shots labelled Before / After with the same natural size become a drag slider; otherwise shots sit side by side in panes on `bg-shot`.
- Any image opens the gallery: full-size, fit to the viewport, ←/→ and buttons to move, Esc or a click outside to close.
