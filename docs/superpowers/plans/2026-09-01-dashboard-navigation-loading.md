# Dashboard Navigation Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve the dashboard shell, especially the sidebar, during client-side page changes and show a visible skeleton while route-specific providers or page content are loading.

**Architecture:** Keep the character/admin providers in the persistent dashboard layout because the sidebar consumes those contexts. Restrict `DashboardRuntimeProviders` to the page-content boundary, select only the contexts required by the current route, and use a concrete page skeleton instead of `null` while a dynamic provider is loading. Add the dashboard App Router loading boundary so page navigation also has a stable visual fallback.

**Tech Stack:** Next.js App Router 16, React 19, `next/dynamic`, existing Tailwind/shadcn `Skeleton`, Vitest.

**Spec:** Current user request: `Ao mudar de página, o site todo está carregando completamente, dando um flash sem nenhum elementos. A sidebar não deveria ter esse tipo de recarga onde ela some, e deveriam aparecer skeletons quando os elementos estão carregando.`

## Global Constraints

- The sidebar, `SidebarProvider`, and dashboard header must remain outside the route-specific dynamic provider boundary.
- `CharacterProviders` must be mounted exactly once for the dashboard shell; specialized providers must not reintroduce a second character/admin listener tree.
- Regular dashboard routes (`/dashboard`, `/dashboard/galeria`, `/dashboard/conta`, `/dashboard/loja`, and character management routes without specialized sheets) must use a stable no-op page provider.
- Individual, status, and skills routes must keep their existing context requirements and route matching behavior.
- Every loading path in the modified dashboard runtime must render a skeleton or existing loading UI; no `loading: () => null` remains for this flow.
- Keep navigation client-side with the existing `Link`/`router.push` calls; do not add dependencies or hard reloads.
- Follow TDD: create and run the focused failing test before adding its production implementation.
- Preserve unrelated changes and report validation honestly, including any pre-existing Polis coverage-policy failure.

---

### Task 1: Specify stable dashboard page-provider routing

**Files:**
- Create: `src/contexts/dashboard-runtime-routing.ts`
- Test: `src/contexts/dashboard-runtime-routing.test.ts`

**Interfaces:**
- Produces `DashboardPageKind = "base" | "individual" | "status" | "skills"`.
- Produces `getDashboardPageKind(pathname: string): DashboardPageKind`.
- The runtime provider in Task 2 consumes this function so route changes alter only the page-provider selection and never decide whether the dashboard shell is mounted.

- [ ] **Step 1: Write the failing test**

Create `src/contexts/dashboard-runtime-routing.test.ts` with this focused contract:

```ts
import { describe, expect, it } from "vitest";
import { getDashboardPageKind } from "./dashboard-runtime-routing";

describe("getDashboardPageKind", () => {
  it("keeps regular dashboard routes in the stable base provider", () => {
    expect(getDashboardPageKind("/dashboard")).toBe("base");
    expect(getDashboardPageKind("/dashboard/galeria")).toBe("base");
    expect(getDashboardPageKind("/dashboard/personagem/novo")).toBe("base");
  });

  it("selects the individual provider for individual character pages", () => {
    expect(getDashboardPageKind("/dashboard/personagem/individual")).toBe(
      "individual",
    );
    expect(
      getDashboardPageKind("/dashboard/personagem/individual/character-1"),
    ).toBe("individual");
  });

  it("selects the status provider for status character pages", () => {
    expect(getDashboardPageKind("/dashboard/personagem/status")).toBe(
      "status",
    );
    expect(
      getDashboardPageKind("/dashboard/personagem/status/character-1"),
    ).toBe("status");
  });

  it("selects the skills provider only for skills pages", () => {
    expect(getDashboardPageKind("/dashboard/personagem/skills")).toBe(
      "skills",
    );
  });
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `npx vitest run src/contexts/dashboard-runtime-routing.test.ts`

Expected: FAIL because `src/contexts/dashboard-runtime-routing.ts` does not exist yet. This confirms the test is exercising the new contract rather than passing against the old runtime implementation.

- [ ] **Step 3: Write the minimal routing implementation**

Create `src/contexts/dashboard-runtime-routing.ts` with the exported union and a pathname-only function. Match specialized routes only when the segment is followed by `/` or the end of the pathname, in this order: `individual`, `status`, `skills`; return `base` for every other route.

- [ ] **Step 4: Run the focused test to verify it passes**

Run: `npx vitest run src/contexts/dashboard-runtime-routing.test.ts`

Expected: PASS with all four routing cases passing.

- [ ] **Step 5: Commit the focused contract**

```bash
git add src/contexts/dashboard-runtime-routing.ts src/contexts/dashboard-runtime-routing.test.ts
git commit -m "test(dashboard): specify stable page provider routing"
```

### Task 2: Keep the dashboard shell mounted and add loading skeletons

**Files:**
- Modify: `src/app/dashboard/layout.tsx`
- Modify: `src/contexts/DashboardRuntimeProviders.tsx`
- Modify: `src/contexts/IndividualProviders.tsx`
- Modify: `src/contexts/SkillsProviders.tsx`
- Modify: `src/contexts/StatusProviders.tsx`
- Modify: `src/app/dashboard/page.tsx`
- Create: `src/components/dashboard-page-skeleton.tsx`
- Create: `src/app/dashboard/loading.tsx`
- Test: `src/contexts/dashboard-runtime-routing.test.ts`
- Test: `src/components/dashboard-page-skeleton.test.tsx`

**Interfaces:**
- Consumes `getDashboardPageKind` and `DashboardPageKind` from Task 1.
- `DashboardPageSkeleton(): JSX.Element` is the shared fallback for dynamic page-provider loading and the dashboard route loading boundary.
- `DashboardRuntimeProviders` accepts `{ children: React.ReactNode }` and wraps only page content.

- [ ] **Step 1: Confirm the existing test is green before the structural change**

Run: `npx vitest run src/contexts/dashboard-runtime-routing.test.ts`

Expected: PASS. Keep this as the red-green checkpoint from Task 1 before modifying production composition.

- [ ] **Step 2: Write the failing skeleton render test**

Create `src/components/dashboard-page-skeleton.test.tsx` using React's server renderer and Vitest:

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardPageSkeleton } from "./dashboard-page-skeleton";

describe("DashboardPageSkeleton", () => {
  it("renders an accessible, non-empty page loading state", () => {
    const markup = renderToStaticMarkup(<DashboardPageSkeleton />);

    expect(markup).toContain('aria-label="Carregando página"');
    expect((markup.match(/data-slot="skeleton"/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
```

- [ ] **Step 3: Run the focused skeleton test to verify it fails**

Run: `npx vitest run src/components/dashboard-page-skeleton.test.tsx`

Expected: FAIL because `src/components/dashboard-page-skeleton.tsx` does not exist yet. This is the required RED checkpoint for the new loading UI.

- [ ] **Step 4: Move the persistent provider boundary into the dashboard layout**

Update `src/app/dashboard/layout.tsx` so the tree has this shape:

```tsx
<CharacterProviders>
  <SidebarProvider defaultOpen>
    <Sidebar />
    <SidebarInset>
      <DashboardHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
        <RequireAuth>
          <DashboardRuntimeProviders>{children}</DashboardRuntimeProviders>
        </RequireAuth>
      </div>
    </SidebarInset>
  </SidebarProvider>
</CharacterProviders>
```

Keep existing metadata, imports, and navigation behavior unchanged. The important invariant is that `Sidebar`, `SidebarProvider`, and `DashboardHeader` are not children of the route-specific dynamic provider.

- [ ] **Step 5: Make route-specific dynamic loading visible and base routes stable**

Update `src/contexts/DashboardRuntimeProviders.tsx` to:

1. Remove the dynamic import of `CharacterProviders`.
2. Use `getDashboardPageKind(pathname)` to select `base`, `individual`, `status`, or `skills`.
3. Represent `base` with a stable no-op component that returns `children` unchanged.
4. Configure each dynamic specialized provider with `loading: () => <DashboardPageSkeleton />`.
5. Return the selected page provider around `children`, without wrapping any layout shell.

The specialized dynamic imports must remain lazy so routes that do not need sheet contexts do not pay for those modules.

- [ ] **Step 6: Remove duplicate character/admin provider trees**

In `IndividualProviders.tsx`, `SkillsProviders.tsx`, and `StatusProviders.tsx`, remove the `CharacterProviders` import and its outer JSX wrapper. Preserve each file’s existing specialized provider nesting inside the `children` boundary. This leaves one `CharacterProviders` instance in the layout and keeps all existing sheet/status/skills context dependencies available below it.

- [ ] **Step 7: Add the shared page skeleton and App Router fallback**

Create `src/components/dashboard-page-skeleton.tsx` using the existing `Skeleton` component. It must render a non-empty, responsive page-shaped placeholder with a heading bar and multiple content blocks, and include an accessible loading label such as `aria-label="Carregando página"`.

Create `src/app/dashboard/loading.tsx` that returns `<DashboardPageSkeleton />`. Do not put the sidebar in this fallback; the persistent dashboard layout owns it and must remain visible while the page segment changes.

- [ ] **Step 8: Replace the remaining null lazy-dialog fallback**

In `src/app/dashboard/page.tsx`, keep `NewCharacterDialog` dynamically imported but replace its `loading: () => null` option with the existing `Skeleton` component. Use a compact, localized placeholder with `aria-label="Carregando novo personagem"`; this fallback is for the dialog chunk after `dialogOpen` becomes true and must not replace the whole page.

- [ ] **Step 9: Run focused and full tests**

Run:

```bash
npx vitest run src/contexts/dashboard-runtime-routing.test.ts
npx vitest run src/components/dashboard-page-skeleton.test.tsx
npm test
```

Expected: the focused routing and skeleton tests and the full existing suite pass with zero failures.

- [ ] **Step 10: Commit the shell and loading behavior**

```bash
git add src/app/dashboard/layout.tsx src/app/dashboard/loading.tsx src/app/dashboard/page.tsx src/contexts/DashboardRuntimeProviders.tsx src/contexts/IndividualProviders.tsx src/contexts/SkillsProviders.tsx src/contexts/StatusProviders.tsx src/components/dashboard-page-skeleton.tsx src/components/dashboard-page-skeleton.test.tsx
git commit -m "fix(dashboard): preserve shell during page loading"
```

### Task 3: Validate the complete change against repository gates

**Files:**
- No production files; inspect the commits and worktree from Tasks 1–2.

- [ ] **Step 1: Run static and build validation**

Run each command from the repository root:

```bash
npm run lint
npm run type
npm run knip
npm run build
git diff --check
```

Expected: lint, typecheck, dependency analysis, build, and whitespace checks pass.

- [ ] **Step 2: Run Polis-required checks**

Run:

```bash
polis doctor
npm test
npm run test:coverage
```

Report each result separately. If the repository-wide coverage threshold remains below the configured 80% policy, report that as a pre-existing/unresolved policy failure rather than claiming full compliance; do not add low-value tests solely to inflate coverage.

- [ ] **Step 3: Inspect the final diff for scope and invariants**

Confirm the final diff only changes the dashboard loading boundary, provider composition, routing contract, and loading UI; confirm no hard-navigation API was introduced and that `CharacterProviders` is mounted once in the dashboard tree.
