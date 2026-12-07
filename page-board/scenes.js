// URLs are relative to index.html. List sections in page order; "sections" is also accepted.
// All evidence is optional. An empty board contains no example measurements or demo footage.
// A section may override referencePage/applicationPage using reference/live, or use
// referenceAnchor/applicationAnchor when the two pages use different IDs. Explicit null reference/live
// on a scene/device suppresses a shared page for an unimplemented section.
//
// Shape of one section (replace identifiers, paths and examples with your own evidence):
// { id: "intro", title: "Introduction", observation: "...", application: "...", evidence: "...",
//   desktop: { viewport: [1440, 900], image: "captures/intro.webp", alt: "...",
//     imageSize: [1440, 760], video: "captures/intro.webm", trigger: "...",
//     markers: [{ id: "title", label: "Title", rect: [left, top, width, height],
//       source: { label: "...", selector: "h1", state: "initial", values: { "font-size": "...", "margin": "..." } },
//       target: { label: "...", selector: "h1", values: { "font-size": "...", "padding": "..." } } }] },
//   mobile: { ... } }
// imageSize and rect share the original captured section's CSS-pixel coordinate space.
// A null target explicitly means the role is absent. An omitted side/value means not measured.
// With tablet configured, the nearest configured viewport width is used on first open.
// An explicit device URL wins. Projects without a tablet retain the 680px phone breakpoint.
// Device records may override reference and live.
// For verify exports, enable <script src="measurements.js" defer></script> before scenes.js
// in index.html. window.pageStudyMeasurements[sceneId][device] supplies images, viewports and markers;
// values set in the scene device record take precedence, including an empty markers array.
// Share ?view=reference|recording|layout|canvas|application&device=mobile&element=title#intro.
// Set lang to zh-CN for Chinese controls, or en for English controls. canvas is a URL to
// the editable canvas output; it can also be overridden per scene with scene.canvas.
// sourceLabel and targetLabel optionally name the comparison columns.
// For a visible source label, set provenance.reference / .image / .recording independently.
// Each is one record: {kind, observedAt, capturedAt, viewport, variant, basis, limits, sourceUrl}.
// kind: "online" | "source-replay" | "independent" | "unknown". Dates describe actual events.
// The whole device record overrides its scene record, which overrides the case record for that
// medium. null means unknown. See references/evidence.md for split online/replay examples.
window.pageStudy = { title: "Page study", lang: "en", source: "", referencePage: "", applicationPage: "", canvas: "", scenes: [] };
