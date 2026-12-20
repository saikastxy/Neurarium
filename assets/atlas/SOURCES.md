# Neurarium 解剖模型与使用边界

本模型供研究构思、教学和示意图使用。各结构来自群体模板，不能据此判断个人的神经活动或诊断疾病。界面中的认知标签、功能锚点和候选通路由软件另行组织。皮层上的解剖分区与这类功能假设是两种不同的信息。

## 数据来源与修改

**双侧大脑皮层**取自 [TemplateFlow 的 FreeSurfer fsaverage](https://www.templateflow.org/templates/fsaverage/)。每侧采用 163,842 个顶点的软脑膜表面（pial），没有人为绘制脑沟。中文解剖名称采用 [Desikan–Killiany 分区](https://www.templateflow.org/templates/fsaverage/atlases/Desikan2006/) 的原始版（aparc，desc-original）。每侧有 34 个有标注的皮层区。内侧壁与未知区域单独保留。参考 [Fischl 等，1999](https://doi.org/10.1002/%28SICI%291097-0193%281999%298%3A4%3C272%3A%3AAID-HBM10%3E3.0.CO%3B2-4) 和 [Desikan 等，2006](https://doi.org/10.1016/j.neuroimage.2006.01.021)。

此为修改后的 FreeSurfer 数据。软件根据 [FreeSurfer 坐标指南第 8 项](https://surfer.nmr.mgh.harvard.edu/fswiki/CoordinateSystems) 对 MNI305 表面坐标应用仿射变换，保留三角网格连接关系，转换存储格式，添加中文名称并计算环境遮蔽。分发时请保留 [FreeSurfer Software License Agreement 1.0 完整条款](LICENSE-FreeSurfer.txt) 和本说明。

**脑干、小脑与深部结构**采用 Arno Klein 和 Jason Tourville 的 [Mindboggle DKT31 图谱](https://www.templateflow.org/templates/MNI152NLin2009cAsym/atlases/DKT31/)，即 fMRIPrep 团队转换至 MNI152NLin2009cAsym 网格的 OASIS-TRT-20 联合融合标注，原始体素边长 2 mm。参考 [Klein 和 Tourville，2012](https://doi.org/10.3389/fnins.2012.00171) 和 [Klein 等，2017](https://doi.org/10.1371/journal.pcbi.1005350)。[上游数据](https://osf.io/kgdey/)按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权。这里提取部分结构，按侧别分离或合并，经过插值、滤波、等值面重建和轻度网格平滑，并添加中文标签。图谱中的腹侧间脑区包含多个结构，不能将整块区域视为某个单独的核团。

**小脑轮廓**以 DKT31 标注约束范围，再用 [Fonov 等的 ICBM 152 非线性非对称模板 2009c](https://www.templateflow.org/templates/MNI152NLin2009cAsym/) 的 1 mm 灰质、白质概率图细化轮廓，经形态学开运算去除窄桥。参考 [Fonov 等，2009](https://doi.org/10.1016/S1053-8119%2809%2970884-5)。该表面只适合辨识小脑整体位置，未标注单个小叶。保留 [MNI 许可声明](LICENSE-MNI.txt)。

Copyright (C) 1993-2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University.

数据均经由 [TemplateFlow](https://www.templateflow.org/) 下载，参考 [Ciric 等，2022](https://doi.org/10.1038/s41592-022-01681-2)。软件附带的是可视化处理后的版本，原作者与机构未参与本软件的功能映射或候选通路设定。

## 如何解读

- 近似 MNI152 RAS 坐标以毫米为单位，正 X 指向受试者右侧，正 Y 指向前方，正 Z 指向上方。左右取受试者的解剖方向。
- 皮层和深部结构来自不同模板，仅作近似对齐。两者的局部边界可能重叠或留有缝隙。不能用来测量组织体积、精确距离、个体解剖或纤维走向。
- 颜色和透明度服务于显示。环境遮蔽依据表面几何烘焙，亮暗与活跃程度、证据强弱无关。截面显示对三角网格的裁切，不能还原磁共振断层信号。

## 资源与复现

- `index.json` 记录各部件的名称、点数、面数及编号字典。12 个网格合计 452,950 个顶点、905,820 个三角面。成对的深部结构放在同一个网格中。
- `*.bin` 以小端序先存 float32 XYZ 坐标，再存 uint32 三角形索引，每项均为三个数。法线按面朝外的绕序计算。
- `*.labels` 每顶点一字节。皮层编号沿用 Desikan 原始编号，内侧壁的 −1 编为 36。40 至 49 为软件内部编号。原始体素标签见 `tools/atlas.py`。
- `*.ao` 每顶点一字节。0 表示遮蔽最强，255 表示无遮挡。对外部与深部网格分别从 160 个方向采样，进行余弦加权和邻域平滑。
- 如需重新生成，在源代码根目录运行 `uv run tools/atlas.py`。准备步骤使用网络、Python 3.12 和 C++17 编译器。可用 `--cache 目录` 保存上游文件。脚本内置来源地址与 SHA-256 校验，检查网格连通性、边的配对、朝向、退化三角形和欧拉示性数。已打包的应用可直接离线读取资源。
