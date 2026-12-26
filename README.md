# 线序镜 PinWeave

**外设改版了，旧线束还能直接插吗？** 主板和外设各自的原理图都没问题，同一根线却可能把两个发送端接在一起。线序镜给硬件工程师和装配人员一张能逐线追查的接线图，用于改版评审、线束返工和上电前的图纸核对。

**[下载 v2.1.0 源码包](https://github.com/807454213/PinWeave-Review/releases/download/v2.1.0/PinWeave-Node.zip)** · **[复跑离线仿真](仿真复现.md)** · [观看 2 分 10 秒实录](https://807454213.github.io/PinWeave-Review/) · [在线试接 W03 和 W04](https://807454213.github.io/PinWeave-Review/uart.html) · [原版与视频备份](https://github.com/807454213/PinWeave-Review/releases/tag/v2.0.0)

| 你要解决的问题 | 线序镜给出的依据 |
| --- | --- |
| 换板后串口不通，哪两根线接错了？ | 对比新旧连接器，列出每根线两端的位号、针号、网名和收发方向。固定主板 J2，计算外设端最少要移动的端子。 |
| 接头外形相同，电源脚能直接对接吗？ | 检查电源与地、驱动和受电区间。若供电最低 4.75 V 已高于外设上限 3.6 V，明确提示换线无解。资料缺失则列出待核项。 |
| 改完线束，装配表是否与方案一致？ | 另起进程重读输入，核对预先给出的装配表，检查固定脚和整束共网冲突。保留原接、候选和装配表，便于交接。 |
| 哪两根线换错了也不易发现？ | 按一份确认过的线表模拟断线、重占和对调。找出电气声明无法区分的变化，例如两根共地线互换。 |

输入为嘉立创 EDA 专业版工程或导出网表，以及工程师确认的观察面、实际线序和接口声明。工具在本地计算，不改原图。**图纸相符不代表实物可以直接上电。**

[目标验收表](目标验收表.md) · [六针清单](examples/uart.json) · [Atlas16](examples/atlas16/README.md) · [Qwiic OLED](examples/qwiic/README.md) · [Grove 转接](examples/grove/README.md) · [项目内技能](.agents/skills/pinweave-check/SKILL.md) · [模型实测与重放](qa/README.md)

## 安装与第一次运行

**只想体验**　打开[六针交互报告](https://807454213.github.io/PinWeave-Review/uart.html)，点击「手动试接」，确认选中 W03 和 W04，再点「对调并核对」。也可以把[单文件报告](https://github.com/807454213/PinWeave-Review/releases/download/v2.0.0/PinWeave-UART.html)保存到本地，用浏览器打开。无需安装软件或上传工程。

**在本机验线**　以下步骤已用 Windows、PowerShell 和 Node.js 24.16.0 验证。离线版只需 Node.js，无需运行 `npm install`，也无需安装 EDA、Codex 或配置模型密钥。

1. 从 [Node.js 官网](https://nodejs.org/zh-cn/download)安装 24.x，重新打开 PowerShell，运行 `node --version` 确认能看到版本号。
2. 下载 [PinWeave-Node.zip](https://github.com/807454213/PinWeave-Review/releases/download/v2.1.0/PinWeave-Node.zip)，**完整解压**，进入能看到 `run.mjs` 和 `simulate.mjs` 的目录，在该目录打开 PowerShell。保留 `.agents`、`net` 和 `examples` 等子目录。已解压新版的用户直接跳到第 3 步。

如果安装了 [Git](https://git-scm.com/downloads)，也可以用以下两行代替下载解压。

```powershell
git clone --branch v2.1.0 --single-branch https://github.com/807454213/PinWeave-Review.git
Set-Location PinWeave-Review
```

3. 运行视频里的六针案例。每次导出请使用一个**尚不存在**的目录。下面的 `uart-cli` 如果已经存在，请同时改掉命令和打开路径中的目录名。

```powershell
node run.mjs check examples/uart.json --out uart-cli
$LASTEXITCODE
Start-Process ./uart-cli/index.html
```

4. **第一次返回 1 是预期结果。** 旧线束只有 4/6 相符，W03 接成 TX 对 TX，W04 接成 RX 对 RX。点「换位方案」查看 J2.3 → J1.4 和 J2.4 → J1.3。再按实际试接后的 B 端顺序复验，预期返回 **0**，六根线相符。

```powershell
node run.mjs check examples/uart.json --wire "1,2,4,3,5,6"
$LASTEXITCODE
```

**换成自己的项目**　已有网表就从[外部输入](#从外部工程或网表开始)生成待填清单。读取本地 `.eprj3` 需要安装并启动[专业版桌面客户端](https://lceda.cn/page/download)，按[实时读取步骤](#用嘉立创-eda-实时读取)配置 CLI。若要用自然语言操作，可选用[项目内的 Codex 技能](#在-codex-里直接提问)。

**遇到问题**　找不到 `node` 时重新打开终端并核对安装路径。找不到 `run.mjs` 时先用 `Get-ChildItem run.mjs` 检查当前目录。输出目录已存在时另取新名称，原报告不会被覆盖。

## 试一次装配故障仿真

压接前，可以先看哪些错接能从网表发现、哪些还要对照装配图。下面用一个模拟 SPI 采集板试跑。输入里故意对调了时钟和片选，`--recheck` 选择预置且经核对的正确装配表作为基准。每次使用新目录。

```powershell
node simulate.mjs examples/spi8/pair.json --recheck --out spi-faults
```

打开 `spi-faults/summary.md`。92 次变化中，91 次触发冲突。**K7 和 U2 同接 0V，对调后仍符合声明，却与装配表不同。** 查看 `simulation.json` 可追查每次变更。省略 `--recheck` 会因原接错误而停止，退出 1。

换成自己的外部清单，运行 `node simulate.mjs 清单.json`。只处理离线网表。大线束默认抽样并列出覆盖数。运行 `node qa/simulations.mjs --check` 可完整复算 26 组线束的 52,300 个单故障变化，最大 128 针。详见[参数、预期和边界](仿真复现.md)及[逐组存档](evidence/simulation.json)。这些数字仅反映给定接线与声明的仿真结果。

## 离线案例与预期

`$LASTEXITCODE` 读取上一条命令的状态。`0` 表示符合声明，`1` 表示冲突，`2` 表示输入或采集失败，`3` 表示证据待核。明确冲突和缺项同时存在时返回 1，并保留待核项。观察面不明时不建立配对。

```powershell
node run.mjs D6
node run.mjs P6
node run.mjs check examples/uart.json --wire 1,2,4,3,5,6
node run.mjs V6
node run.mjs R2
node run.mjs check examples/qwiic/pair.json
node run.mjs check examples/grove/pair.json
node run.mjs check examples/dual-feed/pair.json --out shared-report
node .agents/skills/pinweave-check/scripts/review.mjs examples/lock18/接线记录.json --out lock18-report
```

| 场景 | 退出码 | 如何核对 |
| --- | ---: | --- |
| D6 正常直通 | 0 | 6/6，保持原线序 |
| P6 供电与地接反 | 1 | W01、W02 定位到 B 端 1、2 脚 |
| 六针 UART 按新线序重跑 | 0 | 主板端固定，外设端 1、2、4、3、5、6 相符 |
| V6 过压 | 1 | W02 的驱动范围超出受电范围，换线无解 |
| R2 缺电压资料 | 3 | `pending` 列出缺项，暂缓接线 |
| QT Py RP2040 → Qwiic Micro OLED | 0 | 在 3.3 V 标称点和指定上拉条件下 4/4 相符，见[原图和工作假设](examples/qwiic/README.md) |
| QT Py RP2040 → Grove SHT31 | 1 | 假设同号转接，四线全错。固定 CONN1，J1 依次改接 4、3、2、1，复验 0。见[两份 PCB 与原理图的 20 个焊盘对照](examples/grove/README.md) |
| [双路供电并接练习](examples/dual-feed/README.md) | 1 | 单看三根线都相符。子板的 CN4.2 和 CN4.3 同属 VIN，orange 和 red 把不同电源接在一起。打开 `shared-report/index.html` 核对两个输出范围 |
| 18 针，原接正确但装配表移动了锁定端子 | 0 | 原接 18/18。装配表调换 X41 的 B01 和 B1，另进程退出 1，`agrees=false`。见[锁定实测](evidence/codex-lock.json) |

## 读报告与独立复验

`--out` 对内置样例、外部网表清单和实时工程生成相同格式的报告。用浏览器打开本地 HTML。即使只复制这一份文件，查看、定位、搜索、试接、下载和打印也无需联网。各输出均含项目的部分接线或来源信息，转发前先核对保密范围。

| 文件 | 内容 |
| --- | --- |
| `index.html` | 原接、可用的换位方案、装配表和手动试接。缺证、漏接、重占或无解时不开放试换。打印会还原全部逐线证据和输入依据 |
| `result.json` | 原始记录和实际存在的复验结果，网页试接不会改写它 |
| `input.csv`、`candidate.csv` | 有逐线证据时提供原接表，有唯一候选时另给换位表 |
| `assembly.csv` | 仅在项目技能确实另起进程复验后写出，仍需核对 `separate.code` 和 `separate.agrees` |

**交付前核对文件。** 在同一个程序版本下运行 `node run.mjs verify-report uart-cli`。该命令只读报告，在内存中按 `result.json` 重建页面和接线表。文件一致时退出 0，输出 `consistent=true` 和各文件的 SHA-256。文件缺失、多出文件、内容有变化或输入无效时退出 2，保留现场。可与技能初次导出时打印的 `filesSha256` 对照。不要把截图、个人备注或额外模拟写回原报告目录。

一致性校验不启动 EDA，不重复验线。它不能证明来源真实性，不能检测整套材料连同原始记录一起被重新生成的情况，也不表明接线通过。不同版本的页面代码可能不同。长期存档请保留对应程序版本和初次输出摘要。只检查验线报告，不用于 `inspect` 的端点导出。

普通 `run.mjs check` 在同一进程内核对另给的装配表。需要重读来源时可直接运行以下入口，仍不需要模型。预期原接 1、独立表 0，`agrees=true`。若只想复核[已记录的实时工程验收](evidence/uart-live.json)，第二条命令离线重建五个文件并比对摘要，成功退出 0。

```powershell
node .agents/skills/pinweave-check/scripts/review.mjs examples/uart.json --out uart-review
node qa/replay.mjs uart-replay
```

`inspect` 仅导出端点 JSON，实时模式另存 `netlist.json`。没有完整线序时不生成虚构 CSV。输出目录已存在会退出 2。电子表格应用可能自动转换脚号或解释公式，导入时按文本读取，需要原值时以 JSON 为准。

## 用嘉立创 EDA 实时读取

安装并启动[嘉立创 EDA 专业版桌面客户端](https://lceda.cn/page/download)。先在终端确认 CLI 已连接、版本一致且处于本地半离线或离线模式，再对仓库的自建工程运行下列命令。网页端不能替代本地 CLI。若命令不在 PATH 中，可用客户端可执行文件的完整路径，在验线命令末尾添加 `--eda "本机可执行文件的完整路径"`。`verify.mjs --live` 需要 PATH 中的 `lceda-pro`。

```powershell
lceda-pro doctor
lceda-pro mode query
node verify.mjs --live
node .agents/skills/pinweave-check/scripts/review.mjs examples/uart.json --live --out uart-live
```

预期整套工程 7 张图、84 个引脚通过核对。第二次验线使用 Host6、Rev6、Node6 三张图，另启动一个进程按装配表重新从工程取数。验线原接 1，候选与独立复验均为 0。`--live` 失败会返回 2，不读取清单中的归档网表替代实时结果。

## 在 Codex 里直接提问

在[六针实测记录](evidence/codex-model.json)中，OpenAI `gpt-6.3-astra` 通过 Codex CLI 0.179.0 自动选择了这项技能。验线命令在 Windows 首次遇到进程限制，按宿主单次审批重试后完成。原接 4/6，另进程复验 6/6，18 个输入文件未变化。该次使用已知工程，详见[新目录复跑步骤和证据范围](qa/README.md)。

[另一组自然语言实测](evidence/codex-grove.json)使用两份公开板图的接口摘录。原接冲突 4 处，模型选用项目技能算出四个 B 端的新位置。按事先从两份 PCB 网络整理的装配表另起进程复验，4/4 相符。这次没有启动 EDA，实际线缆和上拉状态未测量。

主干的 [.agents/skills/pinweave-check](.agents/skills/pinweave-check/SKILL.md) 是唯一技能入口。在本仓库打开 Codex，或从主干给**已有的外部项目目录**接入一次。外部项目可以包含本地 EDA 工程、接线记录和其它文件。

```powershell
node link-skill.mjs "D:/Lab/相机接口"
```

在该目录打开新的 Codex 会话。Windows 下注册命令使用目录联接，其他系统使用目录符号链接。它指向主干里的技能，不复制程序，不安装全局技能。已有同目标链接时可重复执行，不覆盖其它同名入口。主干移位前要留意应用此链接的工作目录。不要把本机的绝对目录链接打包给别人。

把工程、接线和独立装配表按 [清单示例](examples/bench.json) 填好，文件名可自选。下面是一种问法。

> 外设改版了，旧线束还能直接用吗？请实时读取这里的嘉立创 EDA 工程，按接线记录.json 看哪些脚变了。主板端不动，外设端最少要改哪几根线？再按装配表复验，把能离线打开的交互线序图、原始核对记录和接线表一起保存到新目录“验线报告”。不要改动工程和记录，不上电、不发布。

**原接和装配表要分开看。** 入口退出码始终描述原接，输入或采集失败时为 2。原接为 0 也可能遇到一份错误的装配表。提供 `recheck` 后，原接已符合声明或有唯一换位候选时，技能会另起进程重新读取相同来源。只有 `separate.code=0` 且 `separate.agrees=true` 才表示复验与原接或候选逐线相符。

| 查看哪里 | 能确认什么 |
| --- | --- |
| `original.code`、`original.lines` | 实际记录的接法与逐线依据。原接为 0 时无需换位 |
| `original.verification` | 唯一换位候选的计算结果。原接已符合声明时为空 |
| `original.independent` | 主进程按另给装配表的计算结果。单独使用 `run.mjs check` 时字段名为 `independent` |
| `separate` | 另进程复验的状态、端子表和逐线证据。为空时没有完成独立复验 |
| `original.recheckSkipped` | 已给表但无可复验接法。查看 `reason` 与 `message`。技能摘要中的 `tableProvided=false` 则表示没有另给装配表 |

技能的 `--report` 只写一个新的 JSON 文件，`--out` 写完整报告目录，二选一。命令行摘要的 `separate.differences` 列出线号、预期脚号、表中脚号和原因。发现差异应先核对装配资料。无表、缺资料、断线、端子重复或换线无解时不能报复验通过。

Windows 沙箱可能阻止创建子进程。技能会区分访问受限、输入错误与正常冲突。平台允许时，只为原命令申请一次必要权限。拒绝授权或重试仍失败时停止，不回退缓存，不直接读取图纸代替验线。交互使用时可能出现宿主审批提示。非交互环境如无审批通道，不能保证实时检查可执行。

[三次连续实测摘要](evidence/codex-stability.json)记录了 Windows 上 Codex CLI 0.179.0 的三次独立新会话，每次一条自然语言提问，不点名技能、不提示权限。运行时使用 `--approve-for-me` 处理单次审批，未调整全局设置。每个外部项目预先接入同一主干并提供装配图端子表。三个首尝试均遇到 Windows 进程权限错误，各自按同一命令重试一次后完成。三次均为原接 1、候选 0、独立复验 0。

| 新建项目 | 针数 | 外设端最少移动 | 独立复验 |
| --- | ---: | ---: | ---: |
| SignalHub | 10 | 2 | 10/10 |
| MeterLink | 12 | 3 | 12/12 |
| ScopePort | 8 | 4 | 8/8 |

Windows PowerShell 可能把外部程序非零状态统一显示为 1，应用层状态以实际生成的报告为准。遇到 `PW_PERMISSION_REQUIRED` 且没有生成新报告时，不得把 shell 的 1 解释为接线冲突。未接入的工作目录和其他宿主仍需分别验证。

### 桌面端验收

[Atlas16 的桌面实测记录](evidence/codex-desktop.json)来自一个单独的 Codex 侧栏会话。先确认空目录，再将这个工作目录接入主干，放入两张全新原理图和接线记录。验线只问一次，未点名技能、命令或权限。Codex 自动选中 `pinweave-check`，实时读取 MotionControl 和 SensorHead。固定 CN48 后，P27 有 5 根错线，原接返回 1。候选和预先给定的独立装配表均为 16/16，返回 0。

两次采集的源工程与网表内容摘要均相同。各隔离副本的原始导出摘要不同。桌面端本次没有权限拦截，仅在 CLI 自动验收中观察到权限重试。该例只验证声明范围内的原理图和线序，没有实物换线或上电。

### 反例验收

**原接合格也要查装配表。** 打开 `lock18-report/index.html`，切到“装配表”。K17 必须接 X41.B01，表中列为 B1。K28 的脚位也不同。虽然两脚同属 RTN，K17 的锁定条件仍然被违反。保留当前接线，先更正装配记录再复验。[测试程序](lock18.test.mjs)在临时副本内修订这两项，并确认复验恢复为 0。

**电源并接且装配表不可复验。** [三线案例的自然语言实跑](evidence/codex-dual.json)使用去掉练习说明的两份网表与清单。第一次模型额外改写了页面。补上停止原因、报告一致性检查和技能约束后，同题新目录复测保留原始三份文件。原接 1，已给表但未执行复验。详见[复跑条件和前后结果](qa/README.md)。

修复前，原接正确时会漏查装配表，输入里出现 `EPERM` 也可能误触发权限提示。现在原接与装配表分别核对，权限判断依据操作系统错误码或复验进程的权限标记。

[此前的 Codex 反例记录](evidence/codex-controls.json)使用同一个 Atlas16 练习工程的三个隔离副本，按顺序各问一次。三次均自动选中项目技能。提示未指定命令、技能名或权限处理。上方三项新工程测试和桌面测试保留各自运行时的源码摘要。

| 输入或环境 | 原接 | 独立装配表 | 结论 |
| --- | --- | --- | --- |
| Windows 拦截，未开放审批通道 | 未取得 | 未执行 | 停止，不生成报告，无换线结论 |
| 现有线序正确，表中 4、10 脚写反 | 16/16，码 0 | 14/16，码 1 | 保留原接。紫灰-39 应接 P27.4，朱红-45 应接 P27.10 |
| 原记录五根错线，表正确 | 11/16，码 1 | 16/16，码 0 | 固定 CN48，五根换位。候选 0，复验逐线一致 |

后两次均按宿主审批流程重试原命令一次。真实工程文件未改动。第一项只验证无审批通道的 CLI 行为，未测试桌面用户手动拒绝。在主干运行 `node --test review-controls.test.mjs` 可离线复核[入口测试](review-controls.test.mjs)，包含禁用子进程、错误端子表、缺资料、过压和公开板例。自动发现与真实权限行为由上面的独立会话验证。

## 从外部工程或网表开始

### 1. 先核对位号和针号

```powershell
node run.mjs inspect net/Host4.json --ref J2
node run.mjs check --a net/Host4.json --ref-a J2 --b net/Flip4.json --ref-b J1
node run.mjs inspect eda/PinWeave-Bench-1221.eprj3 --live --sheet Host4 --ref J2 --out export-host
```

路径和位号都可替换。`inspect` 省略 `--ref` 会列出全部位号。JSON 需为专业版 JLCEDA 网表结构，包含 `components`、`props.Designator` 和 `pinInfoMap` 下的 `number`、`net`。保留原始字符串脚号，如 `01`、`1`、`A12`。两份网表本身不含实际线束和电气约定，第二条只输出 `draft` 和缺项，退出 3。第三条从本机工程实时导出，还会保存原始 netlist.json。再次运行请换新目录。

**大网表优先指定 `--ref`。** 程序为每个网络建立一份索引，访问某个端子时才展开它的同网端点。选定连接器仍保留全部同网证据。省略位号会导出每个端子的完整列表，大面积共地时文件可能很大。可运行 `node qa/large-net.mjs 2400` 做[本机对照](qa/README.md)。

### 2. 填接口清单

若只有两份网表，可直接生成待填清单。把路径和位号换成自己的。下面两条命令任选一条，分别演示离线网表与实时工程。

```powershell
node run.mjs check --a net/Host4.json --ref-a J2 --b net/Flip4.json --ref-b J1 --template ports-draft.json
node run.mjs check --live --a eda/PinWeave-Bench-1221.eprj3 --sheet-a Host4 --ref-a J2 --b eda/PinWeave-Bench-1221.eprj3 --sheet-b Flip4 --ref-b J1 --template ports-draft.json
```

两种方式都应退出 **3**。`template.pins` 给出两端实际针号、网名和同网端点。新文件按非空网名建好 `contracts`，只填已取到的事实。线号、B 端、观察面、资料来源和电气约定留空。核实后，填写 `wireDraft` 并改名为 `wires`，按下表补充声明。没有独立装配表就不加 `recheck`。完成后用 `node run.mjs check ports-draft.json` 核对，来源为工程时加 `--live`。未填文件不会给出接线结论。

`--template` 仅用于两端直接输入，不能与已有清单、`--wire` 或 `--out` 组合，不覆盖文件。清单中的相对路径以清单所在目录为准，命令行路径以当前工作目录为准。Windows 跨盘时会写绝对路径，分享前核查。可参照已填写的 [bench.json](examples/bench.json)，请勿照抄题设电压和上拉。

| 字段 | 含义 |
| --- | --- |
| `a`、`b` | 各填 `ref` 位号、`view` 观察面与针 1 基准、`source` 资料来源、`contracts` 和输入路径。`scope` 可记录整组假设 |
| `netlist` 或 `project` + `schematic` | 前者是 JSON。后者为本地 .eprj3 索引和原理图名，须显式 `--live`。两者同时给出时只读所选模式 |
| `before` | 可选的旧 B 端位号及输入。按同一针号对照网名变化与移除项，名称变化本身不判冲突 |
| `contracts` | 用各自网表中的**完整网名**作键。同一用途填同一 `signal`。`role` 按 ground↔ground、supply↔load、out↔in、bus↔bus 配对 |
| `drive`、`accept`、`pull` | 电压单位 V，填闭区间 [最小值, 最大值]。输出与电源给 drive，输入、受电及总线给 accept。bus 两侧各声明 pull 为区间或明确无上拉的 false。未知、双侧或两端都无上拉须核实 |
| `via`、`proof` | 可列出必需的同网端点如 `["U7.12"]`，以及其它须核实的 `{ref,pin,net}` 记录。程序核对实际网络。每个被验端子至少要有一个同网端点 |
| `wires` | 实际线表，每条含唯一文本 `id`、`a`、`b` 针号。A 固定。`locked:true` 还固定该线在清单中的 B 端。空接填 null。`--wire` 按数组顺序给出本次检查的 B 端，英文逗号分隔，缺线写 `-` |
| `recheck` | 可选。按 wires 顺序填写另有依据的 B 端针号数组。每项为整数或非空字符串，不含逗号，不用 `-`、null 或空白占位。无表时省略字段。不要把程序输出再抄回当作独立证据 |

**锁定跟随清单。** 指定 `--wire` 时报告标注“指定线序”，保留 `wireSource`。手工指定线序、自动求解、报告内试接和装配表都须遵守原清单的锁定。即使两个端子在同一网络，调换固定端子也会失败。例如清单锁定 W03 在 J1.3，另给线表接到 J1.4，会列出 `expected="3"` 和 `actual="4"`。若只有装配表违反锁定，原接仍可能为 0，务必查看 `separate.code` 和 `separate.agrees`。

### 3. 运行自己的清单

```powershell
node run.mjs check "D:/Lab/ports.json"
node run.mjs check "D:/Lab/ports.json" --live
node run.mjs check "D:/Lab/ports.json" --a "D:/Lab/A.eprj3" --ref-a CN7 --sheet-a Main --b "D:/Lab/B.eprj3" --ref-b J8 --sheet-b OLED --live
```

将示例路径换成自己的。也可直接传两个工程、位号和图名生成待核草案。离线时 `--a`、`--b` 接收 JSON。替换文件时要同步核对接口声明和基线来源。

实时路径在嘉立创 EDA 专业版 4.1.128.eafc08c8 半离线模式实跑。需要本地已保存的文件夹工程及同级 sch 等目录，PATH 中的 `lceda-pro` 或 `--eda` 指定可执行文件。仅接受本地离线或半离线模式。多张原理图需指定唯一名称。使用隔离副本，核对新会话、原理图 UUID 和就绪状态，连续双读完全一致才使用。关闭本次创建的会话，并检查原工程摘要。CLI 断开、图名不符或双读不一致都返回 2，**不会回退到旧网表**。

## 匹配和拒绝换线的依据

[判定内核](judge.mjs)按实际端点和声明构造兼容矩阵。保留原 B 端的成本为 0，移动一个端子的成本为 1，不兼容或违反锁定条件的配对禁止使用。匈牙利算法求最小总成本，零约化成本边上的交替环识别同优解。指派阶段时间 O(n³)、空间 O(n²)。`moves` 计移动端子数，`examined` 计构建矩阵时的端点组合数。唯一候选再次逐线验证。

**单线相符也要复核整束。** 程序按板别和实际网名合并同一块板上的端点，再沿线束追踪两板间的连通关系。每个不同的供电或输出网络只计一次。重复引出同一网络不会被当成两个驱动源。已绑定端点后，连通分组按节点和导线数线性遍历。原接、换位候选、装配表、报告内试接执行同一项检查。

供电间没有共同电压区间时记录 `RAIL_CONFLICT`，供电经多根线接地时记录 `SHARED_SHORT`。均为冲突。多个驱动端或多处总线上拉需补充资料，分别记录 `SHARED_DRIVERS`、`SHARED_PULLUPS`。只有待核项时退出 3。可在 `sharedNets` 查看涉及的线号和两侧网络。单线结论被整束结果更新时，`pairReason` 保留原单线判断。算法只追踪已给出的网表与接线，无法推断器件内部导通、选源逻辑或电流分配。

| `repair.reason` | 含义与处理 |
| --- | --- |
| ALIGNED / VERIFIED | 原接相符 / 已找到并重算唯一最小候选。后者仍须按独立线表复核 |
| OPEN / DUPLICATE | 缺线或端子重复占用，先补线或核实压接。`repair.message` 和 `unconnected` 给出原因和空端，不自动换线 |
| UNKNOWN / TIED | 补证据或人工选择同优方案，不自动换线 |
| SHARED_NET | 多根线形成共网风险。复核电源隔离、驱动或上拉条件，暂停自动换位 |
| UNSAFE_CANDIDATE | 唯一逐线最优候选未通过整束复核。`candidateIssues` 只保留风险依据，不输出该方案，也不推断其他接法都无解 |
| LOCKED / INCOMPATIBLE | 现有锁定条件阻断方案，或声明下根本没有完整兼容匹配。过压不能靠换线消除 |
| LOCK_VIOLATION | 所给线序移动了锁定端子，退出 1。`lockViolations` 列出线号、规定脚位和实际脚位。兼有断线、重复占用等冲突时保留原原因，CSV 在该行追加 `+LOCK_VIOLATION` |

## 复验与回归

```powershell
node --test
node verify.mjs
node verify.mjs --live
node audit.mjs
node .agents/skills/pinweave-check/scripts/review.mjs examples/bench.json --live
node skill-smoke.mjs ffd899abeb564616a5b56247
```

- 测试覆盖 16、32、64 针、非连续脚号、同优、锁定、断线、重复、缺证、外部输入和采集失败。`verify` 核对[七张自建原理图](eda/PinWeave-Bench-1221.eprj3)和[归档摘要](capture.json)。[实时记录](live.json)有 84 个器件引脚，七张图各读取两次，端点一致。实时核验命令只把归档用于比对。
- [八例结果](results.json)中 M8、D6 直连通过，K7、U6、P6 分别调整电源或 UART 端子，独立表另起进程均通过。V4 欠压、V6 过压无解，R2 待核。`audit` 会重跑这八例和三次复验。
- 项目技能[早期实时调用记录](evidence/skill-live.json)原接 1，另起进程按 `recheck` 复验 0、`agrees=true`。入口退出码保留原接结果。每次隔离导出的顶层 projectId 会变，跨会话同时核对清单、工程和剔除此字段后按键排序的完整内容，分别保留原始摘要。仅 `verification` 表示候选重算，技能输出的 `separate` 才是另起进程的结果。
- [23 针新案例记录](evidence/skill.json)来自仓库外临时目录。固定种子可复跑，不传种子则生成新输入。测试器预先保存参考线序，注入三线循环错接，再按项目技能的脚本入口实跑。原接 1，三端换位后 0，缺观察面 3，故意给错复验表时 1 且不一致。测试器断言全部成立后自身退出 0。这份历史记录对应迁移前的显式调用，旧版技能文件摘要只对应当时版本。自动触发另见上方连续实测。
- 打开[内置练习](index.html)，在 K7 点“查看原理图”对照主板、原外设和候选外设，再点“换位并复验”。四针、六针练习和外部报告共用同一判定内核。`node build.mjs` 从源码重建练习首页并写回 index.html。外部报告展示本次输入的逐线证据，不附带用户原理图截图。

## 适用边界

本工具检查等规模、一对一的跨板线束。四针 OLED 换型是审图练习。真实板例另列了资料来源和工作假设。未验证实物通断、极性、负载能力、上拉等效值或 I²C 时序。不能据此直接上电。未开展独立人工盲测。

本仓库为立项通过后独立开发的 Node.js 版本，见[版本与立项说明](核对说明.md)。[视频](https://807454213.github.io/PinWeave-Review/)录制于 `d83af83`，对应原投稿 v2.0.0 的验线流程。v2.1.0 在同一判定内核上新增离线故障仿真和 SPI 案例。旧视频及模型记录未演示本次新增命令。

原创程序依 [MIT](LICENSE) 授权。演示视频、原创配乐《回线》及第三方资料不包含在程序许可中。板图及摘录适用各自许可，见 [Adafruit、SparkFun](examples/qwiic/README.md) 和 [Seeed Studio](examples/grove/README.md) 的来源说明。

#嘉立创EDA AI生态热身赛
