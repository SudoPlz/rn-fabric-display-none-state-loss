# rn-fabric-display-none-state-loss

Minimal reproducer for: **iOS Fabric REMOVE+DELETE on `display: none` destroys host-component state set via Commands.**

## Description

On iOS Fabric, when the `display` style on any ancestor of a custom host component flips to `none`, the [slice-skip in `sliceChildShadowNodeViewPairs.cpp`](https://github.com/facebook/react-native/blob/795d9022707d543540217c72bf05d4e5893ecfe2/packages/react-native/ReactCommon/react/renderer/mounting/internal/sliceChildShadowNodeViewPairs.cpp#L62-L67) filters the entire subtree out of the mount slice. The differentiator then emits [`REMOVE + DELETE`](https://github.com/facebook/react-native/blob/795d9022707d543540217c72bf05d4e5893ecfe2/packages/react-native/ReactCommon/react/renderer/mounting/Differentiator.cpp#L353-L361) for every view underneath, and the `UIView` is destroyed. When `display` flips back to `flex`, a fresh `UIView` is constructed — and **any state the original instance held that was set via a Fabric Command is silently gone**. There is no diagnostic, no warning. The next render shows a freshly-constructed view with default state.

Android does not reproduce. [`useTraitHiddenOnAndroid`](https://github.com/facebook/react-native/pull/54112) defaults to `false`, so Hidden subtrees stay mounted and hide via `setVisibility(GONE)` instead of being destroyed. iOS has had the analogous wiring alive in the codebase since 2018 — [`UIView+ComponentViewProtocol.updateLayoutMetrics:`](https://github.com/facebook/react-native/blob/78a740d40aa2f9284b4568cb14307628e0f1d3f1/packages/react-native/React/Fabric/Mounting/UIView%2BComponentViewProtocol.mm#L117-L119) where `displayType == None equals self.hidden = YES` — but [the 2020 slice-skip](https://github.com/facebook/react-native/commit/3c69a9eb4b53c5f1b6f480cf96d88df27bb596f1) preempts it, so on iOS the existing hide path is dead code by default.

## Reproduce in 3 taps (~10 seconds)

iOS Simulator only. Any RN ≥ 0.81 with the New Architecture enabled. This repo is on `0.85.2`.

```bash
npm install
cd ios && pod install && cd ..
npx react-native run-ios
```

Then in the running app:

1. **Tap "Set red"** → box turns red (state set via the `setColor` Command).
2. **Tap "Toggle display"** off → wrapper goes `display: none`, box disappears.
3. **Tap "Toggle display"** on → wrapper goes `display: flex`, box **reappears WHITE** (the red state is gone).

**Expected**: the box reappears red.
**Actual**: the box reappears white. No error or warning is emitted; the next render silently shows a freshly-constructed view with default state.

## Why imperative state is legitimate

Fabric Commands are how RN mutates host state that doesn't fit a prop. RN's own first-party components rely on them: `RCTTextInput.focus()`, `RCTScrollView.scrollTo()`, `RCTRefreshControl.beginRefreshing()`. Many native APIs don't expose a getter and can't be reshaped as props (audio playback position, OpenGL framebuffer state, gesture recognizer internal state, OS resource handles). Reshaping these as props is sometimes literally impossible. The reproducer's `BoxView` is the simplest possible case — a `_color` ivar mutated only via `setColor(ref, hex)` — so the bug is unambiguous, but the destruction pattern affects any Command-driven state in any custom Fabric host component.

## Why this becomes a real-world bug at scale

`<Suspense>` flips `display: none` on its children whenever it suspends — see [`cloneHiddenInstance` in `ReactFiberConfigFabric.js`](https://github.com/facebook/react/blob/f4e0d4ed0cb44f5f106579d20824f49ec41247f3/packages/react-native-renderer/src/ReactFiberConfigFabric.js#L535-L550). Every custom Fabric component below a Suspense boundary that holds Command-set state is silently affected on iOS. The same applies to React 19+ transition machinery and any "pause-on-hide" library pattern. The reproducer toggles `display` directly so the issue is demonstrable without taking a dependency on Suspense, but Suspense is the real-world trigger.

## Two outcomes that would fix this

1. **`useTraitHiddenOnIOS` feature flag** — the exact iOS twin of `useTraitHiddenOnAndroid` ([#54112](https://github.com/facebook/react-native/pull/54112)). Same gate location in `sliceChildShadowNodeViewPairs.cpp`, same naming, same default-`true` semantics so existing iOS behavior is preserved. Apps with Command-state-bearing host components opt out. **A PR proposing this is open at [facebook/react-native#56649](https://github.com/facebook/react-native/pull/56649).**
2. **Differentiator change: emit `REMOVE` without `DELETE`** — the view object stays alive (detached from its parent but retained by the mounting registry) and is re-attached when `display` flips back. Object identity preserved, refs survive, both `useTraitHiddenOnIOS` and `useTraitHiddenOnAndroid` become unnecessary. Architecturally cleaner but a bigger commitment than (1).

Option (1) is implementation-ready. Option (2) we'd defer to Meta to scope.

A Snack is **not viable** for this category of bug — Fabric host components require native source compilation. This reproducer is the smallest form we can offer.

## Repo files that matter

| Path | What it is |
|---|---|
| `specs/BoxViewNativeComponent.ts` | Codegen spec declaring the `setColor` Command |
| `ios/BoxView/BoxViewComponentView.h` | Header for the Fabric component view |
| `ios/BoxView/BoxViewComponentView.mm` | Implementation: `_color` ivar, `setColor:` Command |
| `App.tsx` | The three-tap UI |

