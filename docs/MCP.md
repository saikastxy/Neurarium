# 用智能体维护 Neurarium 情境库

连接后，可以让智能体把已读论文整理成自定义情境，标出每个脑区或连线对应的证据，并请 Neurarium 展示结果。可以直接这样说

> 请阅读我提供的抓握论文，先在 Neurarium 查找论文提到的脑区。把有依据的区域按实验任务整理到“产品握持”库。写明出处和图号，区分原文报告、你的推断和待检验假设。不要补造缺失的四层解释。保存后读回核对，在应用中显示，并列出仍需我核对的地方。

论文由智能体通过其已获授权的阅读工具处理。Neurarium MCP 只接收整理后的信息，不下载论文，不调用模型，不开放网络端口。连接某个智能体后，该智能体可以读取和修改本机的自定义情境。请把服务器连接到可信的客户端，按研究资料的使用要求决定哪些材料可以交给该客户端。内置图谱保持只读。

## 连接 Windows 版本

仅在需要 MCP 时安装 Node.js 24 或更新版本。完整解压 Windows 包，启动 `Neurarium.exe`，选择 **情境库 → Agent · MCP**。如果已经选中了一个自建库，先在筛选框切回 **全部情境**。从面板复制 JSON 配置，里面包含当前文件夹的绝对路径。

如果使用 Codex，可在 `%USERPROFILE%\.codex\config.toml` 添加以下配置。示例假设应用放在 D 盘根目录，Node.js 使用默认安装路径。请将两个路径改为本机的实际位置。在 PowerShell 中运行 `(Get-Command node).Source` 可以查询 Node.js 路径。TOML 的单引号保留反斜杠。

```toml
[mcp_servers.neurarium]
command = 'C:\Program Files\nodejs\node.exe'
args = ['D:\Neurarium-Windows-x64\resources\app\mcp\server.cjs']
```

服务通过标准输入输出（stdio）通信。移动应用后请更新 `args`。重启客户端后，可先让智能体调用 `search_atlas` 搜索“海马”，再调用 `list_libraries` 核对本机情境库。

## 连接 Mac 版本

服务通过标准输入输出（stdio）与客户端通信。使用 Node.js 22 或更新版本，本项目在 Node.js 24 下测试。普通的 Mac 界面可以独立运行。应用内的 `server.cjs` 已包含 MCP 协议依赖。

在支持 MCP 的客户端中添加本地 stdio 服务，名称填 `neurarium`，命令填 Node 的绝对路径，参数只填应用包内 `server.cjs` 的绝对路径。可在终端使用 `command -v node` 查找命令位置。客户端会启动并管理子进程。

如果使用 Codex，可参考[官方 MCP 配置说明](https://developers.openai.com/codex/mcp/)，在 `~/.codex/config.toml` 中添加下面一节。示例假设应用位于“应用程序”文件夹，请按本机情况调整路径。移动应用后，需要同步修改 `args`。如果已经配置了 `neuroscope`，可保留原服务名，更新路径即可，无需重复添加。

```toml
[mcp_servers.neurarium]
command = "/opt/homebrew/opt/node@24/bin/node"
args = ["/Applications/Neurarium.app/Contents/Resources/mcp/server.cjs"]
```

如果客户端接受 JSON 格式的 `mcpServers` 配置，可以使用等价写法。

```json
{
  "mcpServers": {
    "neurarium": {
      "command": "/opt/homebrew/opt/node@24/bin/node",
      "args": ["/Applications/Neurarium.app/Contents/Resources/mcp/server.cjs"]
    }
  }
}
```

客户端重新加载配置后，先让智能体调用 `search_atlas` 搜索“海马”，再调用 `list_libraries`。前者应返回 `HPC` 等候选，后者返回当前资料库版本与自定义库列表。首次使用时列表可以为空。两次调用都不会写入资料。

## 按论文录入情境

1. **核对文献。** 记录完整题名或书目信息、可用的 DOI 或链接、页码或图号、研究对象和任务。把直接测量的结果与作者提出的模型分开记录。
2. **核对脑区。** 用 `search_atlas` 搜索名称或缩写。返回的 `xyz` 是以毫米为单位的近似锚点，正向依次是右、前、上。若论文的分区比图谱更细，保留原文名称并在局限中注明映射差异。找不到合理对应时，保留文字说明，不强行指定。
3. **录入与复核。** 先查是否已有合适的库，用 `create_scene` 建立情境。用 `get_scene` 读回核对节点顺序、来源编号与图号，再调用 `show_scene`。该调用提交显示请求，不负责启动应用。应用打开并同步后查看。若有多次请求，资料库保留最近一次。
4. **区分证据。** `reported` 表示原文明确报告的内容，须指定文献。`inferred` 表示根据研究结果作出的推断，`hypothesis` 表示待检验的设想。工具可以校验引用编号，文献内容和论断仍需人工核对。

### 调用示例

以下示例采用 [Davare 等人的抓握研究](https://pubmed.ncbi.nlm.nih.gov/20096580/)。论文的[图 3](https://pmc.ncbi.nlm.nih.gov/articles/PMC2824111/)展示了作者的功能连接模型。示例把作者报告的模型与对产品设计的假设分别保存。图谱中的 aIPS 是对论文 AIP 区域的近似映射。

假设已经用 `create_library` 提交 `{"name":"产品握持"}`，将下方的 `libraryId` 改为返回的 `library.id`，然后调用 `create_scene`。

```json
{
  "libraryId": "lib-example",
  "name": "抓握时的手形准备",
  "question": "产品握持部位的宽度会影响手形准备吗？",
  "measure": "抓取前最大指间距、抓取时间",
  "limitation": "aIPS 是对原文 AIP 的近似映射。产品宽度效应有待检验。",
  "nodes": ["aIPS", "PMv", "M1"],
  "tags": ["target", "reach"],
  "steps": ["", "", "准备适合目标的手形", "执行抓握"],
  "references": [{
    "citation": "Davare, Rothwell & Lemon (2010). Current Biology, 20, 176–181.",
    "doi": "10.1016/j.cub.2009.11.063",
    "locator": "图 3",
    "note": "作者用示意模型解释抓握期间三个区域间的功能相互作用。"
  }],
  "notes": {
    "PMv": {"text": "图 3 的功能连接模型包含腹侧运动前区。", "kind": "reported", "source": 1}
  },
  "edges": {
    "aIPS>PMv": {"text": "这两个区域间的功能联系可能参与手形准备。", "kind": "inferred", "source": 1},
    "PMv>M1": {"text": "改变握持部位宽度可能影响动作准备。", "kind": "hypothesis"}
  },
  "layout": {"PMv": {"x": 0.2, "y": 0.3}}
}
```

例如刚才的创建结果为 `{"sceneId":"scene-example","libraryId":"lib-example","revision":2}`，那么调用 `show_scene` 时传 `{"sceneId":"scene-example","expectedRevision":2}`。实际应始终使用上一步返回的 ID 和版本。

## 工具速查

| 工具 | 用途和主要参数 |
| --- | --- |
| `search_atlas` | `query` 可留空，`kind` 取 `regions`、`tags`、`pathways`、`sources` 或 `all`。 |
| `get_builtin_pathway` | 输入 `pathwayId`，返回内置通路、节点、标签、机制与来源。 |
| `list_libraries`、`get_library` | 前者可按 `query` 查库，后者按 `libraryId` 读取库及其情境摘要。 |
| `list_scenes`、`get_scene` | 前者可按 `libraryId`、`query` 筛选，后者按 `sceneId` 读取完整记录。 |
| `create_library` | 需要 `name`，可提供 `description`。 |
| `create_scene` | 必填 `libraryId`、`name`、`nodes`。参照上方示例添加其他字段，可用 `keywords` 保存额外检索词。 |
| `update_scene` | 只替换 `changes` 指定的字段。数组和对象将整项替换。 |
| `add_reference` | 追加一条 `reference` 并返回 `source` 编号。 |
| `annotate_node` | 提交 `node`、`text` 及可选的 `kind`、`source`，替换该节点的注释。 |
| `annotate_edge` | 提交相邻的 `from`、`to`、`text` 和可选的 `kind`、`source`，替换该有序边的注释。 |
| `set_layout` | 设置完整 `layout` 映射。清空为 `{}` 时恢复自动布局。 |
| `show_scene` | 输入 `sceneId` 请求应用展示。返回的 `requested` 表示请求已写入。 |

列表工具支持 `offset` 和 `limit`，每页默认 10 条、最多 100 条。结果里的 `nextOffset` 为空时已到最后一页。客户端也可以通过 MCP 的 `tools/list` 读取完整的输入格式。

**防止覆盖。** 更新、追加文献、标注和修改布局时同时传 `sceneId` 和 `expectedRevision`。新增库、新增情境和请求显示时可以选传版本。所有写入都递增整个资料库的 `revision`。遇到 `CONFLICT` 时重新读取、核对差异，再决定如何合并。调整文献顺序时，如已有注释引用了被调整的条目，需在同一次更新中提交修正后的 `notes` 或 `edges`。单纯追加来源可用 `add_reference` 避免改动既有编号。

**数据约定。** 每条通路含 1 到 12 个不同的内置脑区 ID。连线按 `nodes` 的相邻顺序建立，仅表示整理资料时采用的功能关系，不能据此确认解剖连接、传导方向或时间。每条情境至多 32 个文献条目，`citation` 必填，可选 `doi` 或 `url`。引用编号从 1 开始，无引用为 0。布局坐标是标注中心在画面中的相对位置，左上角为 (0, 0)，右下角为 (1, 1)。修改布局不会移动脑区本身。

## 存储与测试

桌面应用和本机 MCP 服务共用一份资料库，写入使用文件锁和原子替换。Windows 的默认文件为 `%LOCALAPPDATA%\Neurarium\library.json`，Mac 为 `~/Library/Application Support/NeuroScope/library.json`。网页开发预览使用独立的浏览器存储。MCP 没有任意路径读写、文件删除或网络抓取工具。

开发时在项目根目录运行以下命令。测试会由官方 SDK 客户端启动独立子进程，通过 `NEUROSCOPE_DATA_DIR` 指向新建的临时目录，不会写入日常资料库。第二条命令用于已经构建好的应用。

```sh
node --test tests/mcp.test.mjs
NEUROSCOPE_TEST_BUNDLED=1 node --test tests/mcp.test.mjs
```

实现使用 [MCP TypeScript SDK v1 服务端](https://ts.sdk.modelcontextprotocol.io/server) 和 [stdio 客户端](https://ts.sdk.modelcontextprotocol.io/client)。从源码启动时，在完成项目依赖安装后将客户端参数改为 `mcp/server.mjs` 的绝对路径。
