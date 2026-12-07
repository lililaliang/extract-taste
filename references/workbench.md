# 从新案例到可打开的工作台

想先试一次，打开包里的 [天文馆例子](../examples/planetarium/study/index.html)。这是随包原创的练习案例。可以点原图上的标题、比较两站、在三个视口间切换，并实际操作参考页与应用页。已有网站库先按[同库案例对齐](site-library.md)复用现有工作台。独立项目可以使用下面的空模板，案例里的英文文案、板块数量和颜色都只是示范。

想完整复测示例，可以把压缩包解到一个可写的练习目录，进入其中的 `extract-taste/`，运行下面两条命令。第一条按配置重新打开两个页面，生成实测报告和各段原图。第二条用这份报告更新工作台标注。刷新示例即可查看结果。

```sh
node measure.mjs verify examples/planetarium/comparison.json examples/planetarium/report.json
node export-board.mjs examples/planetarium/report.json examples/planetarium/study/measurements.js
```

## 在新项目开始

以下独立模板适用于尚无既有工作台的项目。假设案例目录是 `$CASE`，技能目录是 `$SKILL_DIR`。把 `page-board/` 的内容复制到新建的 `$CASE/study/`，保留同级的 HTML、JS 和 CSS。配置保存在 `study/scenes.js`。已有页面与测试材料留在案例目录，技能目录可只读。

在项目根目录，可按下面的例子开始。将 CASE 指向本次研究的目录，SKILL_DIR 改成实际安装路径。有同名工作台时直接编辑现有配置。

```sh
SKILL_DIR="$PWD/.agents/skills/extract-taste"
CASE="$PWD/taste-study"
mkdir -p "$CASE/study"
cp -R "$SKILL_DIR/page-board/." "$CASE/study/"
```

工作台入口是 `study/index.html`。要经 HTTP 检查，在案例目录运行 `python3 -m http.server --bind 127.0.0.1 8000`，打开 `http://127.0.0.1:8000/study/`。端口可换成空闲值。既有项目可使用它自己的静态开发服务。

1. 在 `scenes.js` 填标题、来源、工作参考页和本次已观察的段落。按阅读顺序写稳定的 ID。两站 DOM 锚点可以不同，分别填 `referenceAnchor` 和 `applicationAnchor`。每个设置都相对于工作台 HTML；先在浏览器试第一段与最后一段。没有目标页时只配置参考资料。
2. 给每个可查阅的视口填实拍原图和 viewport。**坐标以整张原图覆盖的源站 CSS 区域为基准**，坐标原点是该区左上角。不要使用工具栏以内的缩放尺寸。若是高 DPR 图片，图像像素可以是 CSS 尺寸的倍数。设备、内容宽度、裁切、交互状态或区域边界不同，就重采或换用对应图。
3. 建立 `comparison.json`。每段至少先选一个有意义的对照角色试通。相似文字、最近的盒子和元素在数组中的位置不足以证明配对。给应当进入原图标注的 role 填 `scene`、`id` 和 `sourceRegion`。sourceRegion 是截图所覆盖的整个可见元素；role 的 source / target 分别指向两边受测对象。字段示例见 [验证说明](../verification.md) 和 [真实配置](../examples/planetarium/comparison.json)。
4. 运行 verify，再运行 export-board。取消 `study/index.html` 里引入 `measurements.js` 的注释。导出按真实浏览器节点写入矩形、两端文案及实测 CSS，模板按场景和设备读入。对照报告非零时先读具体原因；有意保留的差异可同时显示两端原值并在该段注明。几何错误需要重测。更换目标页后用同一配置重跑两个命令。
5. 没有可配对目标、只有一侧的展开状态或手动量测的局部，可按 [scenes.js 中的字段示例](../page-board/scenes.js) 填写。`target: null` 表示无对应项；缺少的属性留空。手动提供的 markers 整组覆盖该段该设备的自动标注；若只需补充一个，使用 `markers: [...(window.pageStudyMeasurements?.intro?.mobile?.markers || []), manualMarker]`，把 intro、mobile 换成本次标识。对于只在部分断点存在的角色，可在该 role 里用 `"viewports":[[1440,900]]` 指定配对成立的尺寸；其他设备按实际观测追加一侧缺失的标注。测第二个状态时配对应的状态原图，保留原始证据，避免混用同一标签。
6. 若需要复用组件，将实际完成的可拖动画布入口设为 `canvas`。有录屏时填该设备的 `video` 与 `trigger`，并按[来源约定](evidence.md)标记交互页、原图、录像各自的出处。原生媒体属于参考或目标页面，浏览者可以直接操作，录像是单独证据。

对于普通文档流里的静态区域，在 comparison.json 顶层设置 `"captureRegions":"./study/captures"` 可以在同一轮 verify 获取原图。导出器将已采截图的相对路径、实际视口和标注一道写入 measurements.js，这种方式可以省掉上面手动填写 image 的步骤。若已在 scenes.js 填了 image，它会优先使用。固定层、嵌套滚动、超大区域以及需要特定交互状态的画面，应在该状态下单独截取并核对。选择手动截图路径时省略 captureRegions，再跑 verify 与导出，让手写原图与对应的坐标系匹配。

默认导出匹配 390×844、768×1024、1440×900。其他尺寸在导出时使用 `--devices mobile=412x915,desktop=1280x800`，名称描述这套案例使用的视口。保留报告里的其他断点作为验证记录。示例链接格式为 `study/index.html?view=layout&device=mobile&element=title#intro`；用自己的 ID 替换。浏览器中从原图点选后可复制当前地址。

## 从原图定位到 03

工作台复制好后，在自己可编辑的 03 页面加载 `locate-target.js`。例如工作台和应用页分别位于案例的 `study/` 与 `application/`，在应用页引入以下脚本。

```html
<script defer src="../study/locate-target.js"></script>
```

标注的 `target.selector` 应定位当前段、当前视口与当前状态下唯一的目标。给文字选实际绘制字形的节点，给组件选可见实例。多个断点或轮播副本共用选择器时，补上容器或状态范围。只读的外部目标可保留直接访问入口，记录其定位验证范围。

从默认 02 入口用鼠标、键盘或触屏选中标注，再点定位。检查 03 是同一设备、同一板块，高亮落在相同角色上。等字体、懒加载、置顶区或轮播就位后，从目标框内再读一次位置，核实在 iframe 的可见范围内、未被固定栏盖住。一次进入后的 URL、DOM 命中数或高亮属性只证明了这一步的一部分。目标本身属于固定导航时，以它实际绘制的位置判断可见性。走带中的目标持续移动时，可以在定位操作里短暂停住准确的实例，直接操作后恢复运动。针对此类元素实际检查覆盖点、裁切范围和后续布局是否稳定。用浏览器返回确认仍选中原标注。优先用会延迟渲染的标题和图廊缩略图试走，再覆盖其他已配对元素。

## 完成前回看

从默认入口操作一次可逆交互，跳到末段，再回到第一段。点原图上的一个短标题和一个布局框，核对源和目标、实际宽度、内外边距、设备及选框位置；用英文目标页核实换行。桌面与手机都看首屏已有多少内容，切步骤后是否还在同一板块，显示录屏时暂停和离开是否正常。验证结果写明实际覆盖了哪些段落、设备、状态和入口。输入本身无法证明的内容直接注明。
