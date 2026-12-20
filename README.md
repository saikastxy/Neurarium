# Neurarium · 人脑功能图谱

**简体中文**　|　[English](README.en.md)　·　[下载桌面版](#下载桌面版)　·　[快速启动](#快速启动)　·　[录入文献](#录入文献)　·　[从源码构建](#构建桌面版)　·　[MCP](docs/MCP.md)

![Neurarium 理念图。视觉引导抓取示例把双眼视差、深度概念、目标选择和伸手抓取与五个脑区联系起来。](docs/neurarium.png)

## 下载桌面版

| 系统 | 下载 v1.1.0 | 启动方式 |
| --- | --- | --- |
| Windows 10 / 11，Intel 或 AMD 64 位 | [Windows x64 免安装包（ZIP）](https://github.com/saikastxy/Neurarium/releases/download/v1.1.0/Neurarium-Windows-x64.zip) | **全部解压**，保留同目录的文件和文件夹，双击 `Neurarium.exe`。 |
| macOS 13 及以上，Apple Silicon（M 系列） | [Mac 版（ZIP）](https://github.com/saikastxy/Neurarium/releases/download/v1.1.0/Neurarium-Apple-Silicon.zip) | 解压后将 `Neurarium.app` 拖入“应用程序”文件夹，再打开应用。 |

两个版本均内置离线图谱，浏览和编辑无需另装 Node.js。Windows 版未签名，Mac 版使用临时签名，未经 Apple 公证。可在 [v1.1.0 发布页](https://github.com/saikastxy/Neurarium/releases/tag/v1.1.0)核对 SHA-256 校验值。

## 项目理念

**拿起同一个杯子时，如果只改变看到的深度线索，手指会张得更开吗？**

Neurarium 帮助设计、心理与行为研究者把这类问题放到三维脑图谱上。你可以从一个日常动作出发，按**感知、认知、决策、行为**整理可能的解释，挑选可观察的指标，再逐段核对论文提供的证据。

以封面上的“视觉引导抓取”为例，软件把双眼视差、深度判断、目标选择和伸手抓取放在同一张图上。你可以沿着 **V1 → V3A → aIPS → PMv → M1** 查看各个脑区，分别查阅[立体深度加工](https://pubmed.ncbi.nlm.nih.gov/32886136/)和[抓握准备](https://pmc.ncbi.nlm.nih.gov/articles/PMC2824111/)的研究，再决定是否用最大指间距或抓取时长检验自己的假设。

> 图中的连线表示候选功能关系。不同研究可能只支持其中一段。记录时可以分别标明**原文报告、综合推断、待验证假设**，让读者知道哪些结论还需要实验检验。

1.1 版内置 **37 个情境、90 个标签、47 个功能区和 65 条文献记录**。桌面版可离线浏览和编辑。打开外部文献链接时需要联网。

## 快速启动

如果想从源码运行浏览器预览，请准备 Node.js 24、npm 和支持 WebGL 2 的浏览器。仓库已包含处理好的三维模型。

```sh
git clone https://github.com/saikastxy/Neurarium.git
cd Neurarium
npm ci
npm run dev
```

打开 [本地工作台](http://127.0.0.1:5173/)，默认显示“视觉引导抓取”。按 `Ctrl+C` 停止服务。浏览器预览把自建情境保存在当前站点的本地存储中。若需与本机 MCP 共用资料库，请使用[桌面版](#下载桌面版)。

![实际工作台中打开的视觉引导抓取示例](docs/工作台.png)

## 试用一个情境

1. **看一条通路。** 按空格播放默认示例，点下方的 **机制与文献**，对照各步说明、研究问题、可观察指标和局限。
2. **换一个问题。** 在顶栏打开 **情境库**，搜索“界面”，选择 **界面目标搜索 → 载入四层标签**。这会替换当前标签。图中将显示 V1 → V4 → IPS → FEF → SC。
3. **检查脑区。** 拖动旋转，按住 Shift 拖动平移，滚轮或触控板缩放。悬停查看解剖分区，点标注查看功能和文献。选 **单独定位** 可暂时聚焦一个区域，再用 **返回标签视图** 恢复。
4. **尝试其他解释。** 在右侧跨类别勾选标签，点 ⓘ 查看解释和出处。按 `/` 可搜索“拿杯子”“海马”或英文缩写。右下角 **已选标签** 会列出相关脑区和匹配的情境。

## 录入文献

1. 在 **情境库 → 新建库** 中按课题建库，再点 **新建情境**。也可以打开内置示例，选 **复制到我的库**，保留一份可编辑的副本。
2. 在 **情境资料** 填名称、研究问题和可观察指标。在 **文献与摘记 → 新增文献** 填写题名或完整引文，按需补充 DOI、链接、页码、图号和摘记。每个情境最多 32 篇文献。
3. 在 **脑区与通路** 依次选择 1 至 12 个不同脑区。点节点记录脑区证据，点两个节点之间的箭头记录连线证据。使用 **原文报告** 时必须指定文献。可用左右箭头调整节点顺序。
4. **四层标签** 和各层说明允许留空。只记录论文涉及的内容，点 **保存并查看**。用书签或通路下方的菱形查看标注，点 **编辑** 继续修改。

每个自建情境记录一条有序通路。比较不同解释时，可复制情境后分别修改。如果论文中的分区与内置图谱不完全对应，请在“研究局限”中保留原文名称并说明差异。

![在编辑器中为脑区和连线逐段记录证据](docs/通路与证据.png)

## 查看与导出

| 目标 | 操作 |
| --- | --- |
| 调整视角 | 在左上角切换轴测或正交视图，按 `R` 复位，按 `F` 切换专注模式。半透明切片可沿矢状、冠状或水平面裁切网格。 |
| 排列标注 | **标注** 支持中文、英文、中英双语和缩写。拖动文字框不会改变脑区锚点。双击已移动的标注或按住 Alt（Mac 上为 Option）点击可复位。**恢复自动布局** 清除当前视图的手动位置。按 `L` 切换显示。 |
| 确认方向 | 方位环按被观察者自身区分左右。L、R、A、P、S 分别表示左、右、前、后、上。点刻度切换视角。**显示设置** 可单独调整方位环语言、参考线和皮层不透明度。 |
| 调整颜色 | **配色** 支持统一色、沿通路渐变和逐节点指定。连线可随两端过渡，也可以统一或逐段指定。支持六位十六进制 RGB。 |
| 保存图片 | 点 **导出图像** 或按 `Ctrl+S`（Mac 上为 `⌘S`）。选 1600、2560 或 3840 像素宽，按当前视口比例导出。可单独设置标注和方位环的显示与语言。 |

桌面版支持 PNG、JPEG、TIFF，浏览器预览支持 PNG、JPEG、WebP。保留透明背景可选 PNG，桌面版也可用 TIFF。导出图默认沿用当前标注布局，不含工具栏、侧栏和文献。用于报告时，请补充图注、证据来源和示意范围。

软件会尝试在本机保存配色和方位偏好。重启后默认打开“视觉引导抓取”。如需保留研究选择，请先保存为自建情境。

[拖动标注后的导出示例](docs/拖动后导出示例.png) · [自定义配色和英文方位环](docs/自定义配色与英文方位环.png)

## 构建桌面版

克隆仓库并运行 `npm ci` 后，在项目根目录执行对应命令。构建产物位于本机 `dist/`。

| 运行平台 | 构建与启动 |
| --- | --- |
| macOS 13 及以上，Apple Silicon | 在装有 Xcode Command Line Tools 的 Mac 上运行 `npm run mac`，打开 `dist/Neurarium.app`。应用使用本地临时签名，未经 Apple Developer ID 签名或公证。 |
| Windows 10 / 11 x64，Intel 或 AMD | 在 Windows 或 Mac 上运行 `npm run win`。首次构建会下载并校验 Electron。将 `dist/Neurarium-Windows-x64.zip` **全部解压** 后打开 `Neurarium.exe`，保留同目录的 DLL、`resources` 和 `locales`。 |

Windows 版未做代码签名，首次使用请核实来源。如果显卡无法初始化 WebGL 2，可选 **使用软件渲染重启**。另见 [Windows 使用说明](docs/Windows.txt)。

## 与 Agent 协作

在桌面版打开 **情境库 → 全部情境 → Agent · MCP**，复制含本机脚本路径的配置。建议使用 Node.js 24，服务名可填 `neurarium`，旧连接可沿用 `neuroscope`。移动应用后需更新路径。详见 [MCP 配置、调用示例与 14 个工具](docs/MCP.md)。

可先让 Agent 调用 `search_atlas` 核对脑区，再把读过的论文整理成情境，逐段记录证据，最后读回核对并调用 `show_scene`。桌面应用打开且对话框关闭时会处理最新展示请求。MCP 服务本身不读取论文原件。客户端能读写你的自建库，请只连接可信客户端。

## 备份与迁移

桌面应用与 MCP 共用一份本地资料库。首次保存时创建，上限为 16 MiB，内容不含论文附件。

| 系统 | 文件位置 |
| --- | --- |
| Windows | `%LOCALAPPDATA%\Neurarium\library.json` |
| macOS | `~/Library/Application Support/NeuroScope/library.json` |

迁移前退出应用并关闭相关 MCP 客户端，将源设备的 `library.json` 复制到目标目录即可。两端格式相同。若已有同名文件，请先另存备份，直接替换会覆盖原库。

## 如何解读图谱

- 四层标签用来组织问题。实际加工可能并行、反馈或跨层。共同激活本身不足以证明直接连接或先后顺序。
- 推荐依据内置与自建情境的标签重合数。最佳匹配命中该情境全部标签，或命中至少两项且覆盖当前所选标签的 60% 以上时，会显示该情境的通路。排序不衡量概率或证据强度。
- 功能锚点为人工估计。部分高亮受解剖分区约束，其余依据锚点邻域，双侧位置采用镜像。色块、亮度、曲线和动画速度均为示意。切片只裁切网格。请勿据此测量个体脑活动、推断心理状态或进行临床诊断。参见 [Poldrack 对反向推断的讨论](https://pubmed.ncbi.nlm.nih.gov/16406760/)。

## 开发与测试

前端使用 Three.js 和 esbuild。在完成 `npm ci` 后运行以下命令。完整单元测试面向 macOS 和 Windows，Mac 需安装 Command Line Tools。界面测试需匹配当前 Playwright 版本的 Chromium。

```sh
npm test
npm run build
npx playwright install chromium
npm run test:ui
npm run test:research
```

- 在 Mac 上运行 `npm run test:native` 验证原生接口。可用 `node scripts/icon.mjs` 重新生成图标。
- 在 Windows 上完成打包后，运行 `npm run test:windows`，用临时资料库测试编辑、MCP 和导出。跨平台调试可将 `NEURARIUM_TEST_ELECTRON` 设为同版本宿主机 Electron 的绝对路径，此时仅验证包内应用代码。

## 图谱来源与封面

解剖模型使用经修改的 FreeSurfer fsaverage、Desikan–Killiany 分区、Arno Klein 和 Jason Tourville 的 Mindboggle DKT31（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）及 ICBM 152 2009c 模板。不同模板仅近似对齐。详见[模型来源、处理与引用](assets/atlas/SOURCES.md)、[FreeSurfer 许可](assets/atlas/LICENSE-FreeSurfer.txt)和 [MNI 许可](assets/atlas/LICENSE-MNI.txt)。桌面包在 Windows 的 `resources/app/web/licenses` 和 Mac 的 `Contents/Resources/web/licenses` 附带这些文件。

[封面理念图](docs/neurarium.png)用 Blender 重新渲染项目内的皮层、小脑和脑干网格，添加示意配色、引线与展示台。要重建场景，请在 macOS 上使用 Blender 5.1 运行[制作脚本](tools/concept.py)。输出为 `dist/art/Neurarium.blend` 和 `dist/art/neurarium.png`。运行应用无需 Blender。

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P tools/concept.py
```
