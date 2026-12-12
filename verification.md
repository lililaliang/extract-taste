# Verify a reference-based page

Inventory every section's rendered text and containers by viewport and interactive state. Measure the direct text run, including small labels, nested emphasis, superscripts, buttons, inputs, captions and menu text. A card's inherited font describes its container. Its children can have different sizes, weights and line heights. Record the actual font face after fonts load, line wrapping, the CSS box, border-box size and position relative to its section, four margins, four paddings, gaps, min/max sizes, alignment and the track sizes of grids. Distinguish SVG lettering and outlines from HTML text. Record off-screen/clipped or inaccessible states separately.

Review the final 01 and 03 side by side at desktop, tablet and phone widths. For each media slot, follow the [photography, cropping and text-wrap checks](references/visual-review.md). Measure at the same CSS viewport and zoom. Inspect neighboring widths where layout or typography switches. Test the standalone site and its workbench iframe. An iframe with a classic scrollbar can render a narrower layout even when its declared width matches. Check innerWidth, documentElement.clientWidth and getBoundingClientRect() of the visibly scaled preview. Keep corresponding views at the same effective scale.

Obtain the face name actually used for glyphs, in addition to the CSS family stack. With an independently licensed substitute, test representative text in the browser at the measured sizes and weights. Compare word width, cap and x-height, and stroke density. Preserve the license and record the substitution. Correct the underlying font or layout before changing font size to disguise a difference. Original copy, a logo or a differently shaped product can legitimately occupy a different area; identify that difference and compare the surrounding layout.

The bundled board opens the working reference at `page-board/index.html?view=reference#section-id`. Use `?view=layout` for the visual breakdown and `?view=recording` for captured evidence. Set the original URL as `source`, the locally rendered page as `referencePage`, and use the original section IDs for its real anchors. A scene may override its local `reference` URL. Choose a verified live embed only if the source permits it. Where source-backed interaction is unavailable, state that clearly and keep a working original-site link.

At the default entry, use the actual controls to open and close a menu, change a chapter or slide, and scroll through the region boundary where relevant. Verify real text, layout, focus, and the observed state change with both pointer and keyboard when supported. Recordings support side-by-side comparison of timing and media. Open the recording control, confirm changing frames and advancing time, and pause or unload it when leaving that view. Reduced motion preserves a user-initiated play action.

## Choose the command for the artifact

For collection pages, apply the [catalog coverage and result checks](references/catalog.md) to 01 and 03 using each page’s own product list. Use the normal controls at each supported breakpoint. Compare the full sequence of result IDs and the displayed prices with expectations derived from the captured catalog, including later batches. Verify [every mobile category destination](references/visual-review.md#responsive-carousel) by touch.

Run the commands with Node.js 18 or later and a recent Chromium-family browser that supports modern headless mode and `Element.checkVisibility`. No npm package is required. Set `CHROME_PATH` to the browser executable if auto-discovery misses it. A headless browser still needs permission to launch. A missing browser or denied launch is a setup failure, not a visual result.

- `node "$SKILL_DIR/measure.mjs" page <url> <fresh-directory>` captures the scroll surface at 1440 × 900, 768 × 1024 and 390 × 844. The last preset uses Chromium touch emulation. For other widths repeat `--viewport name=WIDTHxHEIGHT[:touch]`, e.g. `--viewport compact=700x900 --viewport phone=375x812:touch`. Specifying viewports replaces the defaults. Inspect `coverage.json` and the last image at each width. Exit 2 means at least one surface did not reach its observed end; a cap such as `--screens 1` is useful for previews. Effective layout/content widths are recorded separately from requested dimensions.
- `node "$SKILL_DIR/measure.mjs" site <url> <directory>` produces a desktop digest and selected desktop/phone slices. It can dismiss a recognized consent panel with a reject or close control. Check the pictures for overlays and canvas/SVG lettering that DOM text measurement cannot see.
- `node "$SKILL_DIR/measure.mjs" check <canvas.html> [directory]` checks rendered draggable canvas pieces. For an image without lettering, declare `data-source-text="none"` on the canvas HTML root or pass `--no-text`. A single typographic style on a visual reference can use `data-source-text="single-style"`; include its font specimen. These declarations refer to the source, not labels added to the board. Use `image`, `grid`, `crop` and `pick` for source pixels.
- `node "$SKILL_DIR/measure.mjs" verify comparison.json results.json` compares the declared roles. An unreadable configuration fails with exit 1. Missing or ambiguous rendered elements, an unmeasurable property, a style/geometry difference, or failed requested interaction/recording checks produce exit 2. The default box comparison includes the rendered border-box size. A custom `compare` list checks the specified computed CSS properties. Only the configured properties and roles are tested. Default text comparisons include the rendered foreground color. Include color when setting a custom text property list. For artwork, line wrapping, link density, contrast against the local background and entire section tails, use the [same-viewport visual review](references/visual-review.md).

### Example comparison

Paths resolve from the configuration file. Select elements that directly paint the sampled text. For a heading split over spans, compare the corresponding text runs. To compare the complete heading box or an illustration without lettering, declare a box role. Ordinary page styles can be checked without exporting a map. For a role that exists only at selected sizes, add `"viewports":[[1440,900]]` to that role; its sizes must be a nonempty subset of the top-level viewports. Declare a single viewport and an explicit entry URL when a responsive state has its own route.

```json
{
  "source": "./reference.html",
  "target": "./application.html",
  "viewports": [[390, 844], [768, 1024], [1440, 900]],
  "captureRegions": "./study/captures",
  "roles": [
    {"name":"Feature label","kind":"text","source":".feature small","target":".edition small","scene":"features","id":"label","sourceRegion":"#features","fontSubstitution":"Licensed replacement verified against the measured lettering"},
    {"name":"Features grid","kind":"box","source":".features-grid","target":".editions-grid","scene":"features","id":"grid","sourceRegion":"#features","compare":["width","padding-left","column-gap"]}
  ],
  "interactionEntry": {"url":"./study/index.html?view=reference#features","frame":"#reference-frame","control":"button[aria-controls=menu]","attribute":"aria-expanded","before":"false","after":"true"},
  "motionEntry": {"url":"./study/index.html?view=recording#features","selector":"main video"}
}
```

For map export, add all three role fields `scene`, `id` and `sourceRegion`. Use one unique rendered region element corresponding to the screenshot, with a single CSS box. It can be the measured element itself or its ancestor. The row includes `scene`, `id`, `sourceSelector`, `targetSelector` and `sourceRegion`. Its `source.regionSize` is `[width,height]`; `source.rect` is `[left,top,width,height]` relative to the region's border box, measured together in CSS pixels. Ambiguous, unrelated or out-of-bounds regions generate `source.geometryError` instead of estimated coordinates. Classic scrollbars can make a 1440px viewport's actual region 1425px wide.

To generate matching PNGs, set the optional `captureRegions` directory. Each scene must use one region selector. The verifier uses ordinary viewport screenshots from the same source tab, crops the region and stitches tall regions, then restores the original scroll position. It checks geometry before and after. This preserves the column width when classic scrollbars are present. A fixed header may cover part of the visible capture. Fractional borders are rounded to the final PNG pixel grid, including the integer scroll limit at the bottom of a document. Successful rows share `source.capture = {src,width,height}`, with the actual PNG pixel dimensions and a path relative to the **report**. Each viewport also lists its unique captures with scene, sourceRegion and regionSize. Use a fresh output directory and bind only captures listed in the current report. Automatic shots work with ordinary document-flow regions, including below the fold. A fixed or sticky region, nested scroll surface, unstable geometry, region over 16,384 pixels on one side or over 32 megapixels needs manual capture. A still cannot certify video playback, a particular animation frame or the readiness of lazy imagery. Inspect the actual image; drop `captureRegions` to supply manual images while retaining the geometry checks.

`interactionEntry` is optional. It clicks a visible local control and checks its declared attribute change. For a framed entry it records the iframe’s inner width and height, its content width and owner dimensions; the inner CSS width must match the declared viewport within 1px. Omit `frame` for a standalone reference. Verify the actual revealed content, keyboard use and return action separately. `motionEntry` is optional and checks an already visible recording for a changing clock and decoded frames. Neither operation exercises a remote live control. Menus, chapters, lazy sections, iframes, and shadow trees may need their own capture or test: the static-role comparison reads the initial document, without opening controls or traversing closed shadow roots.

### Full-viewport recordings

When a clip promises the whole viewport, add `"fullViewport": true` to its `motionEntry`. Open the recording for the matching device and scene in each run. The report compares the decoded video aspect ratio with the configured CSS viewport and records both dimensions in `motion.fullViewport`. Proportional scaling is supported. A mismatched ratio fails the check. Cropping followed by stretching or padding can still produce the expected dimensions. Open each delivered clip in the workbench and follow the [four-edge playback check](references/evidence.md#recording-viewport) against an independent screenshot.

### Product galleries with thumbnails

For a carousel that links to individual products, follow the [per-product lettering and phone tap checks](references/visual-review.md#carousel-products). Count the distinct products, read the rendered caption including outlined words, and tap the visible product control on each active slide. The thumbnail test below covers image selection. Opening a product and confirming its identity requires a separate interaction.

For a reference with a working image gallery, first observe the initial variant, the thumbnail order, the active state, and the rail direction at each breakpoint. Record a desktop and touch view of the thumbnails beside the main image. A transparent parent can leave an 85 × 85 CSS-pixel button in the layout. A wide rail can have working buttons while its initialization class or height calculation still hides every photo.

For HTML image galleries, add optional `galleries` to the existing comparison configuration and run the same `verify` command. Scope `root` to the single active gallery. `first`, `next` and `main` each match one descendant. `first` is the initially selected thumbnail and `next` is a different observed thumbnail. `selected` is a CSS selector that matches the current control. `main` selects the current image or the clipped viewport around its slides. Use the selector and the media from the case. Each axis key must match one of the configured viewport sizes. Omit the axis map where orientation has not been established.

```json
"galleries": [{
  "name": "Alternate product photograph",
  "pages": ["source", "target"],
  "root": "#gallery",
  "first": "button[data-photo='front']",
  "next": "button[data-photo='detail']",
  "selected": "[aria-current='true']",
  "main": ".photo-viewport",
  "axis": {"390x844":"horizontal","768x1024":"horizontal","1440x900":"vertical"}
}]
```

The check operates local file or loopback pages. Thumbnail controls may include same-document fragment links. Observe galleries on a live external page using its ordinary controls. Record cross-page navigation separately. If the two pages use different markup, configure a separate entry per page. It brings the thumbnail and main image into view, checks for decoded pixels, effective visibility, overflow clipping and pointer access, and checks the observed orientation. A temporary paint probe in the isolated browser tests the image's contribution to the screenshot, including under overlays that pass pointer events through. A real click or emulated phone tap must select the alternate thumbnail and reveal a different main image. Selecting the initial thumbnail again must restore both states. A failed gallery produces a nonzero verification exit and records the failed step. Look at the actual frames for cropping, layout and content. Galleries that use canvas, background images, video or a painted sprite need a case-specific visual/state check for their media type.

## 03 换产品或工作台换案例后

按[应用页定稿检查](references/application.md)重测本次版本。原始采样与目标采样分别保留来源和日期。按[网站库布局](references/site-library.md)在相同设备与步骤比较新旧两个案例。记录实际点击的入口与看见的结果。换素材或页脚文案时，执行[图框、卡高和末行复测](references/visual-review.md#replacement-layout)。有视频轮播或分类轨道时，执行[平板逐款播放与手机分类实点](references/visual-review.md#responsive-carousel)，将各款的播放结果和各卡的实际目的页写入该案例的验收记录。
