# Tools foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let any engine offer tools ("actions"), let a tool show its own interactive panel, add a Tools hub and tab, and let the installed desktop app open files from the system's "Open with" menu.

**Architecture:** Today an `Action` is hard-wired to the PDF engine (`engine: 'pdf'`), the target picker offers actions only for PDFs, and Organize's page grid is special-cased in `Converter.tsx`. This plan makes actions say which formats they accept and which engine runs them, and moves Organize's grid into a small panel registry that later tools (Sign, Redact, Fill forms, Crop) add to. The PDF tools page becomes a generic action page, so the Image tools page (plan 2) is one config entry.

**Tech Stack:** React 19, React Router 8, TypeScript 7, Vite 8 + vite-plugin-pwa, Vitest, Playwright.

**Spec:** `docs/superpowers/plans/2026-12-17-burrow-tools.md`

## Global Constraints

- Paths are relative to `frontend/`.
- Nothing leaves the device; no new network origins; `connect-src` in `vercel.json` is unchanged.
- Every control has an accessible name; `expectNoSeriousA11y` passes on every new page.
- Commit messages: one plain line, **no `Co-Authored-By` trailer, no Claude attribution**.
- Existing behaviour must not change: every test in `tests/e2e/pdf.spec.ts` and `src/convert/pairs.test.ts` keeps passing unchanged, except the edits this plan names.

## Review Focus

1. **A PDF dropped on `/pdf?action=merge` still preselects Merge.** The preset logic changes from "is it a PDF" to "does the action accept this format". Pinned by `pdf.spec.ts` "merge reorder with buttons only" (already exists) and a new unit test for `presetFor`.
2. **A mixed drop (PDF + JPG) on a tool page presets only the PDF group.** A JPG group must stay unpicked, not get a PDF action. Test in Task 2.
3. **`/tools` used to redirect to `/formats`.** After this plan it's a real page. Old bookmarks land on the hub, which links to formats. Test in Task 4.
4. **Organize with two PDFs** still shows the "works on one file at a time" message and keeps Convert disabled. Test in Task 3.
5. **Opening a file from the OS on a page without a converter** (e.g. `/formats`). `launch_handler` is `navigate-existing`, so the app navigates to `/` first, then hands over the file. Manual check in Task 5.

---

### Task 1: Actions say what they accept and which engine runs them

**Files:**
- Modify: `src/convert/types.ts`
- Modify: `src/engines/pdf/pairs.ts`
- Modify: `src/convert/pairs.ts`
- Test: `src/convert/pairs.test.ts`

**Interfaces:**
- Produces (in `src/convert/types.ts`):

```ts
export interface Action {
  id: string;
  label: string;
  summary: string;
  engine: EngineId;
  /** Format ids this action works on. */
  accepts: string[];
  /** Which tools page lists it. Actions without one are reached another way (e.g. the Compress page). */
  page?: 'pdf' | 'image';
  /** Output format per input format, when it differs from the input (e.g. { heic: 'jpg' }). */
  output?: Partial<Record<string, string>>;
  /** A key of PANELS (src/converter/panels.tsx): an interactive panel shown under the target picker. */
  panel?: string;
  multiple?: boolean;
  /** Works on exactly one file at a time. */
  single?: boolean;
  options?: OptionField[];
  maxMB: number;
}
```

- Produces (in `src/convert/pairs.ts`):
  - `actionsFor(from: string): Action[]`: `ACTIONS` filtered by `accepts.includes(from)`, in `ACTIONS` order.
  - `findAction(id: string): Action | undefined`
  - `actionOutput(a: Action, from: string): string`: `a.output?.[from] ?? from`.

- [ ] **Step 1: Write the failing tests** in `src/convert/pairs.test.ts`. Add `actionsFor, findAction, actionOutput` to the existing import from `./pairs`, then add:

```ts
describe('action registry', () => {
  it('every action accepts known formats', () => {
    for (const a of ACTIONS) {
      expect(a.accepts.length, a.id).toBeGreaterThan(0);
      for (const f of a.accepts) expect(FORMATS[f], `${a.id} accepts ${f}`).toBeTruthy();
    }
  });
  it('PDF actions are listed on the PDF page in their original order', () => {
    expect(actionsFor('pdf').map((a) => a.id)).toEqual(['merge', 'split', 'organize', 'compress', 'protect', 'unlock', 'watermark', 'page-numbers']);
    expect(actionsFor('pdf').every((a) => a.engine === 'pdf' && a.page === 'pdf')).toBe(true);
    expect(findAction('organize')?.panel).toBe('pages');
  });
  it('output format defaults to the input format', () => {
    expect(actionOutput(findAction('merge')!, 'pdf')).toBe('pdf');
    expect(actionOutput({ ...findAction('merge')!, output: { heic: 'jpg' } }, 'heic')).toBe('jpg');
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/convert/pairs.test.ts`
Expected: FAIL. The new helpers aren't exported, and `accepts` is undefined.

- [ ] **Step 3: Implement**
  - `types.ts`: replace `Action` with the interface above.
  - `src/engines/pdf/pairs.ts`: add `accepts: ['pdf'], page: 'pdf'` to all 8 actions. Add `panel: 'pages', single: true` to `organize`; it already has `single: true`, so only `panel` is new.
  - `src/convert/pairs.ts`: add the three helpers above. Each is one line.

- [ ] **Step 4: Run the tests and typecheck**

Run: `npx vitest run src/convert/pairs.test.ts && npm run typecheck`
Expected: the tests PASS. Typecheck FAILS only in `Converter.tsx` and `TargetPicker.tsx`, if anywhere, because `engine` is now wider. Task 2 fixes those. If the typecheck passes already, continue.

- [ ] **Step 5: Commit**

```bash
git add src/convert/types.ts src/convert/pairs.ts src/engines/pdf/pairs.ts src/convert/pairs.test.ts
git commit -m "Actions declare the formats they accept and the engine that runs them"
```

---

### Task 2: The converter runs any engine's actions

**Files:**
- Modify: `src/converter/Converter.tsx`
- Modify: `src/converter/TargetPicker.tsx`
- Create: `src/converter/preset.ts`
- Test: `src/converter/preset.test.ts`

**Interfaces:**
- Consumes: `actionsFor`, `findAction`, `actionOutput` from Task 1.
- Produces (in `src/converter/preset.ts`):
  - `presetFor(from: string, initial: { target?: string; actions?: string[] }): string | undefined` returns `action:<id>` for the first id in `initial.actions` whose action accepts `from`. Otherwise it returns `initial.target` when `findPair(from, initial.target)` exists. Otherwise `undefined`.
- Produces: the `Converter` props become `{ initialTarget?: string; initialAction?: string | string[]; hint?: string }`. A string means a one-item list.

- [ ] **Step 1: Write the failing test** `src/converter/preset.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { presetFor } from './preset';

describe('presetFor', () => {
  it('picks the first listed action that accepts the format', () => {
    expect(presetFor('pdf', { actions: ['merge'] })).toBe('action:merge');
    expect(presetFor('jpg', { actions: ['merge'] })).toBeUndefined(); // a JPG on the merge page stays unpicked
  });
  it('falls back to the target pair', () => {
    expect(presetFor('heic', { target: 'jpg' })).toBe('jpg');
    expect(presetFor('csv', { target: 'jpg' })).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx vitest run src/converter/preset.test.ts`
Expected: FAIL, because the `./preset` module doesn't exist yet.

- [ ] **Step 3: Implement**
  - `preset.ts`: `presetFor` as specified, about 6 lines, importing `findAction` and `findPair`.
  - `Converter.tsx`:
    - In `addFiles`, replace the preset block with: `for (const from of new Set(detected.map((d) => d.format))) { const t = from && presetFor(from, { target: initialTarget, actions: initialAction === undefined ? undefined : [initialAction].flat() }); if (t) dispatch({ type: 'setTarget', from, target: t }); }`. Keep `[initialTarget, initialAction]` as the dependency list; it works for arrays because pages pass constants.
    - `resolve()`: use `findAction(g.target.slice('action:'.length))` instead of the inline `ACTIONS.find`.
    - In `convert()`: `runJob(r.action.engine, …)` instead of `runJob('pdf', …)`.
    - `toExt`: `const first = todo[0] && resolve(todo[0]); const toExt = first?.kind === 'action' ? dotExt(actionOutput(first.action, todo[0].from)) : firstTarget && dotExt(firstTarget);`
  - `TargetPicker.tsx`:
    - `const actions = actionsFor(group.from);`
    - Heading: ``<h3 className="mb-3 text-lg">Or work on the {workOn(group.from)}</h3>``, with `const workOn = (from: string) => (from === 'pdf' ? 'PDF' : ['image', 'raw', 'vector'].includes(FORMATS[from]?.family) ? 'image' : 'file');` at module level.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/converter/preset.test.ts && npm run typecheck && npx playwright test tests/e2e/pdf.spec.ts --project=chromium-desktop`
Expected: all PASS. The PDF tests are unchanged and prove the PDF tools still work end to end.

- [ ] **Step 5: Commit**

```bash
git add src/converter/preset.ts src/converter/preset.test.ts src/converter/Converter.tsx src/converter/TargetPicker.tsx
git commit -m "Converter runs actions on their own engine and presets them by accepted format"
```

---

### Task 3: Tool panels (Organize moves into the registry)

**Files:**
- Create: `src/converter/panels.tsx`
- Modify: `src/converter/Converter.tsx`
- Test: `tests/e2e/pdf.spec.ts`

**Interfaces:**
- Produces (in `src/converter/panels.tsx`):

```ts
export interface PanelProps {
  files: File[];
  options: Options;
  setOption: (key: string, value: unknown) => void;
}
export interface Panel {
  component: ComponentType<PanelProps>;
  /** Option key the panel fills in. Convert stays disabled until it's set (not null or undefined). */
  requires: string;
}
export const PANELS: Record<string, Panel>;
```

  - `PANELS.pages = { component: OrganizePanel, requires: 'layout' }`. `OrganizePanel` renders the existing `PageGrid` with `file={files[0]}`, `password={options.password as string | undefined}`, `onPassword={(v) => setOption('password', v)}` and `onChange={(l) => setOption('layout', l)}`.
  - Later plans add `place` (plan 4), `form` (plan 6) and `crop` (plan 4).
- Produces: `panelOf(g: Group): Panel | undefined` (module-level in `Converter.tsx`) returns `PANELS[action.panel]` when the group resolves to an action with a `panel`.

- [ ] **Step 1: Write the failing test.** Add to `tests/e2e/pdf.spec.ts`:

```ts
test('a one-file tool with two PDFs says so and keeps Convert disabled', async ({ page }) => {
  await page.goto('/');
  await addFiles(page, [file('a.pdf', await pdf([[300, 400]])), file('b.pdf', await pdf([[300, 400]]))]);
  await page.getByRole('button', { name: 'Organize pages' }).click();
  await expect(page.getByText('Organize pages works on one file at a time. Remove the others, or pick a different tool.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^convert/i })).toBeDisabled();
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npx playwright test tests/e2e/pdf.spec.ts -g "one-file tool" --project=chromium-desktop`
Expected: FAIL. The current message is "Organize works on one PDF at a time…", so the `getByText` assertion fails.

- [ ] **Step 3: Implement**
  - Create `panels.tsx` as specified.
  - In `Converter.tsx`:
    - Delete the `g.target === 'action:organize'` block and the `PageGrid` import. In its place, inside `settingsPart`, when `stage === 'ready'` and `panelOf(g)` exists:
      - If the action is `single` and `g.files.length > 1`, render `<p className="text-ink-soft">{action.label} works on one file at a time. Remove the others, or pick a different tool.</p>`.
      - Otherwise render `<Panel.component files={g.files} options={g.options} setOption={(key, value) => dispatch({ type: 'setOption', from: g.from, key, value })} />`.
    - Replace `unorganized` with `const incomplete = todo.some((g) => { const p = panelOf(g); return !!p && g.options[p.requires] == null; });` and use `incomplete` in the Convert button's `disabled`. Remove `onLayout`.

- [ ] **Step 4: Run the tests**

Run: `npm run typecheck && npx playwright test tests/e2e/pdf.spec.ts --project=chromium-desktop`
Expected: all PASS, including the three existing Organize tests.

- [ ] **Step 5: Commit**

```bash
git add src/converter/panels.tsx src/converter/Converter.tsx tests/e2e/pdf.spec.ts
git commit -m "Tools can show an interactive panel; Organize's page grid is the first"
```

---

### Task 4: Tools hub, generic action page, Tools tab

**Files:**
- Create: `src/pages/ActionPage.tsx` (replaces `src/pages/PdfTools.tsx`, which is deleted)
- Create: `src/pages/Tools.tsx`
- Modify: `src/pages/ToolGrid.tsx`, `src/pages/Home.tsx`, `src/app/App.tsx`, `src/layout/Shell.tsx`, `vercel.json`
- Test: `tests/e2e/pages.spec.ts`, `tests/e2e/shell.spec.ts`

**Interfaces:**
- Produces:
  - `ToolGrid({ page, current, compact }: { page: 'pdf' | 'image'; current?: string; compact?: boolean })` lists `ACTIONS.filter((a) => a.page === page)`. Its `<nav>` aria-label is `PDF tools` for `pdf` and `Image tools` for `image`.
  - `toolHref(a: Action): string` (exported from `ToolGrid.tsx`) returns `` `/${a.page}?action=${a.id}` ``.
  - `ActionPage({ page }: { page: 'pdf' | 'image' })`, with a module-level `COPY: Record<'pdf' | 'image', { title; description; intro; toolHint; startHint; seoSuffix }>`. This plan fills in only `pdf`, using the current `PdfTools.tsx` strings exactly:
    - title `PDF tools`
    - description `Merge, split, organize, compress, protect, unlock, watermark and number PDFs privately in your browser.`
    - intro `Pick a tool, or add a PDF and choose what to do with it.`
    - toolHint `Add the PDFs to work on.`
    - startHint `Add a PDF, then pick a tool for it.`
    - seoSuffix `PDF` (the page title stays `` `${action.label} PDF` ``)
    - Canonicals stay `/pdf` and `/pdf?action=<id>`.
  - `Tools` page at `/tools`: `<h1>` "Tools", intro "Everything Burrow can do to your files, right on your device." Then `<section aria-labelledby="pdf-tools">` with `<h2 id="pdf-tools">PDF tools</h2>` and `<ToolGrid page="pdf" />`. Later plans add sections for Compress (plan 3), Image tools (plan 2) and Compare (plan 7), in this order: Compress, PDF tools, Image tools, Compare.
  - `Shell` NAV becomes Convert `/`, Tools `/tools` (lucide `Wrench` icon), Formats, Privacy. Tools is active when the path starts with any of `/tools`, `/pdf`, `/image`, `/compress` or `/compare`. The footer's "PDF tools" link becomes "Tools" → `/tools`.

- [ ] **Step 1: Write the failing tests**
  - `tests/e2e/pages.spec.ts`: add `'/tools'` to `PAGES`. Then add:

```ts
test('/tools is the Tools hub, not a redirect', async ({ page }) => {
  expect(vercel.redirects.find((r: { source: string }) => r.source === '/tools')).toBeUndefined();
  await page.goto('/tools');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tools');
  await page.getByRole('navigation', { name: 'PDF tools' }).getByRole('link', { name: /^Merge/ }).click();
  await expect(page).toHaveURL(/\/pdf\?action=merge$/);
});
```

  - `tests/e2e/shell.spec.ts`: add:

```ts
test('the Tools tab lights up on tool pages', async ({ page }) => {
  await page.goto('/pdf?action=split');
  const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }).first();
  await expect(nav.getByRole('link', { name: 'Tools' })).toHaveAttribute('aria-current', 'page');
});
```

- [ ] **Step 2: Run them and see them fail**

Run: `npx playwright test tests/e2e/pages.spec.ts tests/e2e/shell.spec.ts --project=chromium-desktop`
Expected: FAIL. `/tools` redirects to `/formats`, and there is no "Tools" link.

- [ ] **Step 3: Implement**
  - `ToolGrid.tsx`: add the `page` prop and use `toolHref`.
  - `Home.tsx`: `<ToolGrid page="pdf" />`.
  - Create `ActionPage.tsx` with the same JSX as `PdfTools.tsx`, reading strings from `COPY[page]` and actions via `findAction(params.get('action'))`. Only accept an action whose `page === page`, so `/pdf?action=resize` shows the plain PDF tools page.
  - `App.tsx`:
    - `<Route path="/pdf" element={<ActionPage page="pdf" />} />`
    - `<Route path="/tools" element={<Tools />} />`
  - Delete `src/pages/PdfTools.tsx`.
  - `Shell.tsx`: the NAV and footer changes above. The `isActive` rule for Tools is `const TOOL_PATHS = ['/tools', '/pdf', '/image', '/compress', '/compare'];`, giving `(to === '/tools' && TOOL_PATHS.some((p) => path.startsWith(p)))`.
  - `vercel.json`: delete the `{ "source": "/tools", "destination": "/formats", "permanent": true }` redirect.

- [ ] **Step 4: Run the tests**

Run: `npm run typecheck && npx playwright test tests/e2e/pages.spec.ts tests/e2e/shell.spec.ts tests/e2e/pdf.spec.ts --project=chromium-desktop --project=webkit-iphone`
Expected: all PASS, including the axe sweep over `PAGES` with `/tools` added.

- [ ] **Step 5: Commit**

```bash
git add -A src/pages src/app/App.tsx src/layout/Shell.tsx vercel.json tests/e2e/pages.spec.ts tests/e2e/shell.spec.ts
git commit -m "Tools hub and tab; the PDF tools page becomes a generic action page"
```

---

### Task 5: Open with Burrow (installed desktop app)

**Files:**
- Create: `src/formats/openable.ts`
- Modify: `vite.config.ts`, `src/vite-env.d.ts`, `src/converter/Converter.tsx`
- Test: `src/formats/openable.test.ts`, `tests/e2e/offline.spec.ts`

**Interfaces:**
- Produces (in `src/formats/openable.ts`; this file must import only `./formats`, because `vite.config.ts` imports it):
  - `export const OUTPUT_ONLY = new Set(['sql']);`
  - `export function fileHandlerAccept(): Record<string, string[]>` maps each MIME type to its dotted extensions (`ext` from `FORMATS`, prefixed with `.`) for every format not in `OUTPUT_ONLY`. If two formats share a MIME type, their extension lists are joined.
- Produces in the manifest (`vite.config.ts`, inside `manifest`):

```ts
file_handlers: [{ action: '/', accept: fileHandlerAccept() }],
launch_handler: { client_mode: 'navigate-existing' },
```

- Produces (in `src/vite-env.d.ts`):

```ts
interface LaunchParams { readonly files: readonly FileSystemFileHandle[] }
interface Window { launchQueue?: { setConsumer(consumer: (params: LaunchParams) => void): void } }
```

- [ ] **Step 1: Write the failing tests**
  - `src/formats/openable.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { OUTPUT_ONLY, fileHandlerAccept } from './openable';
import { FORMATS } from './formats';
import { actionsFor, targetsFor } from '../convert/pairs';

describe('file handlers', () => {
  it('offer exactly the formats Burrow can open', () => {
    for (const id of Object.keys(FORMATS)) {
      const opens = targetsFor(id).length + actionsFor(id).length > 0;
      expect(opens, id).toBe(!OUTPUT_ONLY.has(id));
    }
  });
  it('map MIME types to dotted extensions', () => {
    const a = fileHandlerAccept();
    expect(a['application/pdf']).toEqual(['.pdf']);
    expect(a['image/jpeg']).toEqual(['.jpg', '.jpeg', '.jpe', '.jfif']);
    expect(a['application/sql']).toBeUndefined();
  });
});
```

  - `tests/e2e/offline.spec.ts`: in the test that reads the manifest, extend the `toMatchObject` with `file_handlers: [{ action: '/' }], launch_handler: { client_mode: 'navigate-existing' }`. Then add `expect(manifest.file_handlers[0].accept['application/pdf']).toEqual(['.pdf']);`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run src/formats/openable.test.ts`
Expected: FAIL, because the module doesn't exist yet.

- [ ] **Step 3: Implement**
  - `openable.ts` as specified.
  - `vite.config.ts`: import `{ fileHandlerAccept }` from `./src/formats/openable` and add the two manifest keys.
  - `vite-env.d.ts`: add the two interfaces.
  - `Converter.tsx`: add a mount effect next to the share-sheet effect:

```ts
// Opened from the OS ("Open with Burrow"): the installed app hands its files over here.
useEffect(() => {
  window.launchQueue?.setConsumer(async ({ files }) => {
    if (files.length) addFiles(await Promise.all(files.map((h) => h.getFile())));
  });
}, [addFiles]);
```

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/formats/openable.test.ts && npm run typecheck && npx playwright test tests/e2e/offline.spec.ts --project=chromium-desktop`
Expected: all PASS.

- [ ] **Step 5: Manual check (Chrome or Edge on macOS or Windows; Playwright can't drive the OS)**
  1. Run `npm run build && npm run preview`, open `http://localhost:4173`, and install the app from the address bar's install icon.
  2. In Finder or Explorer, right-click any `.pdf`, choose Open With, then Burrow.
  3. Expected: Burrow opens on the home page with that PDF in the file list and target chips showing.
  4. Repeat with Burrow already open on `/formats`. Expected: it navigates to `/` and shows the file.

- [ ] **Step 6: Commit**

```bash
git add src/formats/openable.ts src/formats/openable.test.ts vite.config.ts src/vite-env.d.ts src/converter/Converter.tsx tests/e2e/offline.spec.ts
git commit -m "Open files in Burrow from the system's Open With menu"
```
