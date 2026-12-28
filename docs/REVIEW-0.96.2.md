# Review of today's releases (0.64 -> 0.96.1) — 2026-12-28 21:55

Asked for: after the full sweep, go back over everything built today and list what is thin, missing
or was done in a hurry. Three defects were found and fixed in 0.96.2; the rest are listed with the
reason they were left.

## Fixed in 0.96.2
1. **Video trim sliders locked themselves** — the `max` of both sliders came from `trimEnd`, so after
   shortening the end you could never extend it again without re-importing the clip. The layer now
   carries the clip's real `duration` and both sliders use it. Regression check added to e2e157.
2. **Deleting a video layer destroyed the clip before undo could use it** — `releaseVideoAsset` ran
   inside `deleteLayer`, so undo brought the layer back with no video. The delete no longer touches
   IndexedDB; `sweepOrphanVideoAssets()` runs on project open instead. e2e157 checks both halves.
3. **The motion export has no sound** — it records the canvas, which carries no audio track. That was
   true but unstated; the panel now says it.

## Thin or missing, left in place (with the reason)
- **Face swap quality (hyperSwap + GPEN, 80-100 s) has never actually run.** The primary Space answers
  its API and accepts jobs but returns `event: error` / `data: null` in ~0.2 s — measured 5 times,
  four configurations. Only the backup (7 s, lower quality) produces images. In NOT_YET, verbatim.
- **The face-swap progress bar's 95-second estimate belongs to a path that never runs.** When the
  primary fails, the bar jumps from ~5% to the backup's 7-second run. Cosmetic, but it is a number
  that does not describe what happens.
- **PDF signature is basic**: four corners only, no free placement, no per-page choice, and it is
  rasterised into the page image rather than added as a PDF object.
- **Two separate video tools**: «قص كليب فيديو» produces a trimmed file, «كليب فيديو في التصميم»
  imports a clip as a layer with its own trim. They do not share a flow; a user who trims first has to
  import the result by hand.
- **Motion export runs in real time** (a 60-second piece takes about 60 seconds) because the browser
  records the canvas as it plays. No server, no faster path in-browser.
- **GIF export is capped** at 6 fps and 120 frames, so long pieces export short and coarse.
- **Earlier sweep record (0.95.0) was weaker evidence than it looked**: it verified 61 suites and said
  the rest were covered by the 0.90.1 sweep. This full run replaces it — 157/157 files.
