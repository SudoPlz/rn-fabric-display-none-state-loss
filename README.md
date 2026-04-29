# rn-fabric-display-none-state-loss

Minimal reproducer for: **iOS Fabric REMOVE+DELETE on `display: none` destroys host-component state set via Commands.**

## TL;DR

When the `display` style on any ancestor of a custom Fabric host component flips to `none`, iOS emits `REMOVE + DELETE` mutations and the underlying `UIView` is destroyed. When `display` flips back to `flex`, a fresh `UIView` is constructed — and any state the original instance held that was set via a Fabric **Command** (rather than a prop) is silently gone. There is no diagnostic, no warning. The next render just shows a freshly-defaulted view.

Android does **not** reproduce this, because `useTraitHiddenOnAndroid` defaults to `false` and Hidden subtrees stay mounted (hidden via `setVisibility(GONE)` instead of being removed).

## Reproduce in 3 taps (10 seconds)

iOS Simulator only. Any RN ≥ 0.81 with the New Architecture enabled. This repo is on `0.85.2`.

```bash
npm install
cd ios && pod install && cd ..
npx react-native run-ios
```

Then in the running app:

1. **Tap "Set red"** → the box turns red. `BoxView`'s `_color` ivar was just mutated via the `setColor(viewRef, '#ff0000')` Fabric Command.
2. **Tap "Toggle display"** (off) → wrapper goes `display: none`. The `UIView` underneath `BoxView` is destroyed (REMOVE + DELETE).
3. **Tap "Toggle display"** (on) → wrapper goes `display: flex`. A fresh `BoxView` is constructed. **The box reappears WHITE** — the red state set via the Command is gone.

**Expected**: the box reappears red. (`display: none` should hide, not destroy. Android works this way.)

**Actual**: the box reappears white. The Command-set state has no prop-shape, so there is no way for React to replay it onto the new instance.

## Why a Command-only state matters

Fabric Commands are how React Native mutates host state that doesn't fit a prop. RN's first-party components rely on them: `RCTTextInput.focus()`, `RCTScrollView.scrollTo()`, `RCTRefreshControl.beginRefreshing()`. Many native APIs don't expose a getter and can't be reshaped as props (audio playback position, OpenGL framebuffer state, gesture recognizer internal state, OS resource handles).

This reproducer's `BoxView` does the simplest possible Command-driven state — a color ivar — so the bug is unambiguous. The same destruction pattern affects any Command-driven state in any custom Fabric host component.

## Why this becomes a real-world bug

`<Suspense>` flips `display: none` on its children whenever it suspends — see [`cloneHiddenInstance` in `ReactFiberConfigFabric.js` L535-L550](https://github.com/facebook/react/blob/f4e0d4ed0cb44f5f106579d20824f49ec41247f3/packages/react-native-renderer/src/ReactFiberConfigFabric.js#L535-L550). Every custom Fabric component below a Suspense boundary that holds Command-set state is silently affected on iOS. The same applies to React 19+ transition machinery and any "pause-on-hide" library pattern.

You don't need Suspense to reproduce — direct `display` toggling (as here) is enough.

## Where the destruction comes from

- **Slice-skip** that removes Hidden subtrees from the mount slice: [`sliceChildShadowNodeViewPairs.cpp` L63-L69](https://github.com/facebook/react-native/blob/795d9022707d543540217c72bf05d4e5893ecfe2/packages/react-native/ReactCommon/react/renderer/mounting/internal/sliceChildShadowNodeViewPairs.cpp#L63-L69), introduced in the [2020 optimization commit](https://github.com/facebook/react-native/commit/3c69a9eb4b53c5f1b6f480cf96d88df27bb596f1).
- **`REMOVE + DELETE` emission**: [`Differentiator.cpp` L353-L361](https://github.com/facebook/react-native/blob/795d9022707d543540217c72bf05d4e5893ecfe2/packages/react-native/ReactCommon/react/renderer/mounting/Differentiator.cpp#L353-L361), where the pair is pushed to the mutation list when a shadow node disappears from the slice.
- **iOS already has the alternative wiring** alive in the codebase since 2018: [`UIView+ComponentViewProtocol.updateLayoutMetrics:` L117-L119](https://github.com/facebook/react-native/blob/78a740d40aa2f9284b4568cb14307628e0f1d3f1/packages/react-native/React/Fabric/Mounting/UIView%2BComponentViewProtocol.mm#L117-L119) plus the [`displayType == None → self.hidden = YES` mapping at L158](https://github.com/facebook/react-native/blob/78a740d40aa2f9284b4568cb14307628e0f1d3f1/packages/react-native/React/Fabric/Mounting/UIView+ComponentViewProtocol.mm#L158). The 2020 slice-skip preempts it.

## Two outcomes that would fix this

1. **`useTraitHiddenOnIOS` feature flag.** The exact iOS twin of `useTraitHiddenOnAndroid` ([#54112](https://github.com/facebook/react-native/pull/54112)). Same gate location, same naming, same default-`true` semantics so existing iOS behavior is preserved. Apps with Command-state-bearing host components opt out.
2. **Differentiator change: emit `REMOVE` without `DELETE`.** The view object stays alive (detached, retained by the mounting registry) and is re-attached when `display` flips back. Object identity preserved, refs survive, both flags become unnecessary. Architecturally cleaner but a bigger commitment.

A PR proposing option (1) is open at [facebook/react-native#56649](https://github.com/facebook/react-native/pull/56649).

## Repo layout

| Path | What it is |
|---|---|
| `specs/BoxViewNativeComponent.ts` | Codegen spec declaring the `setColor` Command |
| `ios/BoxView/BoxViewComponentView.h` | Header for the Fabric component view |
| `ios/BoxView/BoxViewComponentView.mm` | Implementation: `+shouldBeRecycled = NO`, `_color` ivar, `setColor:` Command |
| `App.tsx` | The three-tap UI |

## Notes

- A Snack is **not viable** for this category of bug — Fabric host components require native source compilation.
- This reproducer is iOS-only by design. Android is the working baseline.
- `+shouldBeRecycled` is set to `NO` so the bug isn't masked by Fabric's recycle pool reusing the same instance.
