# extract-taste

把参考网站逐段拆解，再用同一套版式和交互，为新产品制作独立的英文页面。工作台里可以直接操作参考页、点选原图查看对应元素的实测值，也可以跳到新页面的同一位置。

## 安装

从 [Releases](https://github.com/lililaliang/extract-taste/releases) 下载 `extract-taste-project.zip`。解压后，将整个 `extract-taste` 文件夹放入个人的 `~/.codex/skills/` 或项目的 `.agents/skills/`。

在 Codex 里可以这样使用：

> 用 $extract-taste 研究这个参考站的首页。为一个新产品做英文页，逐段对照版式、构图和动效，在电脑、平板和手机上验证。

## 查看示例

下载到本地后，用浏览器打开 [随包天文馆工作台](examples/planetarium/study/index.html) 体验三个步骤。完整用法见[技能说明](SKILL.md)，三端对照方法见[画面验收说明](references/visual-review.md)。

组件画布与测量工具源自 Julien Thibeaut 的 [ibelick/skills](https://github.com/ibelick/skills)。本版增加了逐段工作台、原图与目标页面联动，以及三端图位、触摸和录屏验收。原作者署名及许可见 [MIT License](LICENSE)。
