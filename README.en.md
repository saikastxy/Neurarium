# Neurarium · Functional Brain Atlas

[简体中文](README.md)　|　**English**　·　[Downloads](#downloads)　·　[Quick start](#quick-start)　·　[Add a paper](#add-a-paper)　·　[Desktop builds](#desktop-builds)　·　[Connect an agent](#connect-an-agent)

![Neurarium concept art showing five regions in the visually guided grasping example, from visual perception to hand movement.](docs/neurarium.png)

## Downloads

| System | Download v1.1.0 | How to launch |
| --- | --- | --- |
| Windows 10 / 11, 64-bit Intel or AMD | [Windows x64 portable ZIP](https://github.com/saikastxy/Neurarium/releases/download/v1.1.0/Neurarium-Windows-x64.zip) | **Extract the entire archive** and open `Neurarium.exe`. Keep the extracted files and folders together. |
| macOS 13 or later, Apple Silicon (M series) | [Mac ZIP](https://github.com/saikastxy/Neurarium/releases/download/v1.1.0/Neurarium-Apple-Silicon.zip) | Unzip the archive, drag `Neurarium.app` to Applications and open it. |

Both apps include the offline atlas. Browsing and editing require no separate Node.js installation. The Windows build is unsigned. The Mac build is ad hoc signed and has not been notarized by Apple. Check the SHA-256 hashes on the [v1.1.0 release page](https://github.com/saikastxy/Neurarium/releases/tag/v1.1.0).

## Project concept

**When you reach for the same cup, would changing the visual depth cues change how far you spread your fingers?**

Neurarium helps designers, psychologists and behavioral researchers explore questions like this on a 3D brain atlas. Start with an everyday action. Organize possible explanations around **perception, cognition, decision and action**, choose an observable measure, then check what each paper actually supports.

The cover shows the *Visually guided grasping* example. Follow **V1 → V3A → aIPS → PMv → M1** to explore a possible relationship between binocular disparity, depth judgments, target selection and grasping. Compare the studies on [stereoscopic depth](https://pubmed.ncbi.nlm.nih.gov/32886136/) and [grasp preparation](https://pmc.ncbi.nlm.nih.gov/articles/PMC2824111/), then decide whether to measure maximum grip aperture, time to grasp, or both.

> Each connection represents a proposed functional relationship. A study may support only one step. You can mark evidence on individual regions and links as **reported findings**, **inferences** or **hypotheses** so readers can see what remains to be tested.

Version 1.1 includes **37 scenarios, 90 tags, 47 functional regions and 65 references**. The desktop app works offline for browsing and editing. Following an external paper link requires internet access.

## Quick start

To run the browser preview from source, use Node.js 24, npm and a browser with WebGL 2. The processed 3D models are included.

```sh
git clone https://github.com/saikastxy/Neurarium.git
cd Neurarium
npm ci
npm run dev
```

Open the [local workspace](http://127.0.0.1:5173/). Press `Ctrl+C` in the terminal to stop the server. The browser preview stores scenarios in local storage for this site. Use the [desktop app](#downloads) to share a library with the local MCP server.

**The interface is primarily in Chinese.** Choose **标注 → English** at the top left for English region labels. The orientation ring has a separate language setting under the sliders icon (**显示设置**). The instructions below include the Chinese controls you will see on screen.

![The actual workspace with the visually guided grasping example open](docs/工作台.png)

## Explore a scenario

1. **Play the example.** Neurarium opens with **视觉引导抓取** (visually guided grasping). Press Space to play the pathway. Select **机制与文献** (mechanisms and references) below the model to review each step, the question, possible measures and limitations.
2. **Switch tasks.** Open **情境库** (scenario library), search for `界面`, then choose **界面目标搜索** (finding a target in an interface). Select **载入四层标签** (load the four layers). This replaces the current tags and displays V1 → V4 → IPS → FEF → SC.
3. **Inspect a region.** Drag to rotate, Shift-drag to pan and scroll to zoom. Hover over the surface for anatomical labels. Click a label to see the region’s role and references. Choose **单独定位** to isolate it, then **返回标签视图** to return to the previous selection.
4. **Compare explanations.** Select tags across categories in the right panel. Click ⓘ for a definition and sources. Press `/` and search for `HPC`, `aIPS` or `拿杯子` (pick up a cup). Open **已选标签** (selected tags) at the bottom right to see associated regions and matching scenarios.

## Add a paper

1. In **情境库**, click **新建库** (new library), name it after your topic, then choose **新建情境** (new scenario). You can also open a built-in example and choose **复制到我的库** (copy to my library).
2. In **情境资料** (scenario details), enter a name, question and observable measures. Under **文献与摘记 → 新增文献** (references and notes → add reference), supply a title or full citation. Add a DOI or URL, a page or figure number and a note as needed. Each scenario holds up to 32 references.
3. In **脑区与通路** (regions and pathway), select 1 to 12 distinct regions in order. Click a node to annotate the region or an arrow to annotate the link. Mark each note as **原文报告** (reported, requires a source), **综合推断** (inferred) or **待验证假设** (hypothesis). The left and right arrows reorder nodes.
4. **四层标签** (four layers of tags) and step descriptions are optional. Fill in only the relevant parts. Choose **保存并查看** (save and view). Open a bookmark or a diamond on the pathway to inspect the evidence. Choose **编辑** to make changes.

Each custom scenario stores one ordered pathway. Duplicate the scenario to compare alternative accounts. If the paper uses a different parcellation, keep the original region name and document the mapping under **研究局限** (limitations).

![The editor showing evidence for an individual connection](docs/通路与证据.png)

## Views and image export

| Goal | Controls |
| --- | --- |
| Change the view | Use the top-left menus to choose a view or rendering style. Press `R` to reset or `F` for focus mode. The slice tool clips the mesh along a sagittal, coronal or horizontal plane. |
| Arrange labels | **标注** offers Chinese, English, bilingual labels and abbreviations. Drag a label to move the text while keeping its anchor fixed. Double-click a moved label or Alt-click (Option-click on Mac) to reset it. **恢复自动布局** clears all manual positions in this view. Press `L` to toggle labels. |
| Check orientation | Left and right follow the subject’s anatomy. L, R, A, P and S indicate left, right, anterior, posterior and superior. Click the ring to switch views. **显示设置** controls ring language, grid lines and cortical opacity. |
| Choose colors | Under **配色**, use a single color, a pathway gradient or per-region colors. Links can inherit endpoint colors or use a shared or individual color. Six-digit RGB hex codes are supported. |
| Export an image | Select **导出图像** or press `Ctrl+S` (`⌘S` on Mac). Choose a width of 1600, 2560 or 3840 pixels. Height follows the viewport aspect ratio. Choose visibility and language independently for labels and the orientation ring. |

Desktop exports include PNG, JPEG and TIFF. The browser preview offers PNG, JPEG and WebP. Choose PNG for transparency, or TIFF on desktop. Exports preserve your label layout by default and omit the toolbar, sidebar and references. Include the template credits, supporting papers and interpretation limits in your figure caption.

Neurarium tries to save color and orientation preferences locally. It reopens on the grasping example. Save your selections as a custom scenario if you want to return to them.

[Repositioned labels](docs/拖动后导出示例.png) · [Custom colors with an English orientation ring](docs/自定义配色与英文方位环.png)

## Desktop builds

After cloning and running `npm ci`, run the command for your target platform in the project root. The build produces files in your local `dist/` directory. Packaged apps include the runtime for browsing and editing.

| Target | Build and launch |
| --- | --- |
| macOS 13 or later, Apple Silicon | On a Mac with Xcode Command Line Tools, run `npm run mac`. Open `dist/Neurarium.app`. The build uses an ad hoc signature and has no Apple Developer ID signature or notarization. |
| Windows 10 / 11 x64, Intel or AMD | Run `npm run win` on Windows or macOS. The first build downloads and verifies Electron. **Extract the entire** `dist/Neurarium-Windows-x64.zip` archive and launch `Neurarium.exe`. Keep the DLLs, `resources` and `locales` together. |

The Windows build is unsigned. Verify its origin before running it. If WebGL 2 fails to initialize, select **使用软件渲染重启** to restart with software rendering. See also the [Windows notes in Chinese](docs/Windows.txt).

## Connect an agent

The desktop app includes a local Model Context Protocol (MCP) server. Use Node.js 24 and open **情境库 → 全部情境 → Agent · MCP**. Copy the machine-specific configuration into a trusted MCP client. The service name can be `neurarium`. Existing `neuroscope` configurations also work. Update the script path if you move the app.

For a client that accepts a local stdio server, set the command to the absolute path of Node.js and pass the absolute script path as its only argument.

| Platform | Example script location |
| --- | --- |
| macOS | `/Applications/Neurarium.app/Contents/Resources/mcp/server.cjs` |
| Windows | `D:\Neurarium-Windows-x64\resources\app\mcp\server.cjs` |

Ask the agent to look up regions with `search_atlas`, record evidence from a paper you provide, read back the saved scenario and call `show_scene`. Keep the desktop app open with dialogs closed to receive the latest display request. The client handles the original paper and can read and modify your custom library. See the [MCP guide in Chinese](docs/MCP.md) for configuration examples and all 14 tools.

## Back up or move a library

Desktop and MCP share one local file, created on first save. Its size limit is 16 MiB. It contains records and notes without paper attachments.

| Platform | Location |
| --- | --- |
| Windows | `%LOCALAPPDATA%\Neurarium\library.json` |
| macOS | `~/Library/Application Support/NeuroScope/library.json` |

Quit the app and close connected MCP clients before copying `library.json` between devices. Both platforms use the same format. Back up any existing destination file first. Replacing it overwrites the previous library.

## Interpreting the atlas

- The four layers help organize a question. Processing can happen in parallel, involve feedback or span layers. Coactivation alone cannot establish a direct connection or its direction.
- Recommendations rank built-in and custom scenarios by shared tags. The best match displays a pathway when all its tags match, or at least two tags match and cover 60% or more of your selection. The ranking conveys neither probability nor strength of evidence.
- The functional anchors are approximate, manually placed positions. Some highlights follow anatomical parcels and others use neighborhoods around anchors. Bilateral locations are mirrored. Colors, curves and playback speed are illustrative. Slices clip surface meshes. Use the atlas for teaching and research planning. It cannot measure individual brain activity, identify mental states or support clinical diagnosis. See [Poldrack on reverse inference](https://pubmed.ncbi.nlm.nih.gov/16406760/).

## Development and tests

The frontend uses Three.js and esbuild. After `npm ci`, run the commands below. The full unit suite targets macOS and Windows. On Mac, install Command Line Tools. The UI tests require the Chromium version paired with Playwright.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:ui
npm run test:research
```

- On macOS, run `npm run test:native` to check the native bridge. Run `node scripts/icon.mjs` to regenerate the app icon.
- On Windows, build the package first and run `npm run test:windows` to test editing, MCP and exports with a temporary library. For cross-platform checks, set `NEURARIUM_TEST_ELECTRON` to the absolute path of a matching host Electron executable. This tests only the packaged application code.

## Atlas credits and cover art

The meshes use modified FreeSurfer fsaverage data, the Desikan–Killiany parcellation, Arno Klein and Jason Tourville’s Mindboggle DKT31 ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) and the ICBM 152 2009c template. Alignment across templates is approximate. See the [sources and processing notes](assets/atlas/SOURCES.md), [FreeSurfer license](assets/atlas/LICENSE-FreeSurfer.txt) and [MNI license](assets/atlas/LICENSE-MNI.txt). Desktop builds include these files under `resources/app/web/licenses` on Windows and `Contents/Resources/web/licenses` on macOS.

The [cover illustration](docs/neurarium.png) renders the project’s cortical, cerebellar and brainstem meshes in Blender with illustrative colors, callouts and a display platform. To rebuild it, run the [scene script](tools/concept.py) with Blender 5.1 on macOS. The output files are `dist/art/Neurarium.blend` and `dist/art/neurarium.png`. Blender is optional for the application.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P tools/concept.py
```
