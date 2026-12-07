# 从局部参考到组件画布

单个视觉参考可以独立产出 `taste/<slug>/index.html` 和同目录的 `canvas.js`。已有目录时先读取变量、模板 ID 和布局，保留还能用的部分。

## 取样

| 来源 | 获取证据 |
| --- | --- |
| 网页的某处 | `node "$SKILL_DIR/measure.mjs" site "$URL" "$CASE/sample"` 生成首批截图、hover 和 digest。需要全页时改走 SKILL.md 的 page 流程。 |
| 图片 | `measure.mjs image <file> <dir>` 生成颜色比例和像素网格。用 `pick <file> x,y` 读像素，用 `crop <file> x,y,w,h <out.png>` 看细节。注明截图缩放或 DPR；源尺寸未知时，将字号标成估计。所有 measure.mjs 命令都用 node 运行。 |
| 视频 | 按镜头和动作抽帧，记录开始、停留、结束和重复的时间点。现有视频可用 ffmpeg，额外录屏取决于要解释的交互。 |
| 排版稿、实物、无字图片 | 从可见边缘、材质、光线、比例与构图取样。有原始排版或矢量文件时可据此测量。没有文字时就不提取字体。 |

浏览器不可用时保留静态图片、已有样式和来源。把实际测量、从已知 CSS 推导的值以及目测分别注明，列出需要运行浏览器才能确认的部分。

## 做到可以复用

复制 `canvas/` 到目标目录，替换示例。每个组件一个具有唯一 id、`data-name`、`data-w` 的 template。局部样式写在 template 的 style 中，交互可用 `taste.setup(id, root => { … })`。独立画布支持拖动手柄、平移、缩放、键盘操作，以及通过 `?solo=<id>` 检查单个组件。

如果画布缩到全览后字太小，工作台可以链接到 `index.html?focus=<id>`。它会先把指定组件居中，按可用宽度展示，最大为 1:1；旁边的组件仍能拖动，Fit 可回到全览。

用 `:root` 定义能直接复用的 `--taste-*` 值。用模板中的 Feels / Rules / Swaps / Avoid 头注释写观测规则、替代字体与例外。变量表达确切值；构图规则说清比例、对齐对象、触发状态和适用范围。工作台的工具颜色与作品的色板分开。

使用随包的紧凑画布格式时，校验器按 6–14 张卡、3–6 条带测量值的简短规则检查。卡片用 Palette、Fonts、Type scale、Signature、Application 等可识别的名称开头，面向使用者的说明可以本地化。含文字时展示实际字形和尺度；没有文字的源可在 html 上注明 `data-source-text="none"`，只有一种字阶可用 `data-source-text="single-style"`。其余卡留给有辨识度的材料、组件或运动。组件通常最多 720 CSS px 宽，Signature 最多 960；需要呈现整页节奏时可用一张宽 Layout 卡。无需把整站都塞进这张组件画布。

按画布模板约定，独立的 Source 卡可保留一份整图作研究，存为 `source.<ext>`，在旁边用 `.gitignore` 忽略 `source.*`。其余画布卡以自己的内容和可运行的构形示例表达规则。整页案例的原图、获授权的照片、影片和真实英文实现分别存放在案例的证据与应用目录，按两者各自的用途验收。若某个媒体特征需要素材才能证明，直接回到那一段的实际媒体查验。

`SLUG` 是上面选用的画布目录名。交付前运行 `node "$SKILL_DIR/measure.mjs" check "$CASE/taste/$SLUG/index.html" "$CASE/canvas-check"`。对照生成的 1:1 卡片，核对大字字形、间距、轮廓、实际交互、键盘焦点和减少动态设置。校验器能发现缺文件和画布规范问题，视觉相似度与行为仍要实际看和操作。
