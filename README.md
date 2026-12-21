# 线序镜 PinWeave

换了外设，原线束还能用吗？线序镜读取两端的嘉立创 EDA 网表，用工程师提供的针号基准、接口约定和实际线序逐线核对。它标出冲突线号、同网端点和电压，计算固定主板端时最少要移动几个外设端子。资料不足时保留待核项。

[离线练习](index.html) · [接入清单](examples/bench.json) · [真实开源板例与数据手册](examples/qwiic/README.md) · [项目内技能](skills/pinweave-check/SKILL.md) · [立项边界](核对说明.md)

## 第一次运行

本目录是唯一开发主干。已在 Windows、Node.js 24.16.0 上验证，只用内置库，无需安装依赖或配置模型密钥。在含 `run.mjs` 的目录逐条运行。PowerShell 用 `$LASTEXITCODE` 看上一条命令的退出码。

```powershell
node run.mjs check examples/qwiic/pair.json
node run.mjs check examples/bench.json
node run.mjs check examples/bench.json --wire 2,1,3,4
node run.mjs R2
```

| 命令场景 | 退出码 | 如何读结果 |
| --- | --- | --- |
| QT Py RP2040 → Qwiic Micro OLED | 0 | 两份开源原理图的接口摘录，按 3.3 V 标称值和出厂上拉条件 4/4 相符。见[逐线输出](evidence/qwiic.json) |
| 自建四针换型，原接 | 1 | return、rail 接反。`solution` 给出 B 端 2、1、3、4。候选复验为 0，原始结果仍为 1 |
| 按端子表换位后再跑 | 0 | 主板端保持固定，四线符合约定 |
| R2 缺电压资料 | 3 | `pending` 列出缺口，不能放行 |

`0` 代表符合已声明约束，`1` 代表存在冲突，`2` 代表输入或采集失败，`3` 代表证据待核。既有明确冲突又有缺证时仍返回 1，并保留缺项。缺针脚观察面时不映射。`--out 新目录` 保存 result.json，有接线数据时保存 input.csv，有候选时另存 candidate.csv。目录已存在则退出 2。

## 从外部工程或网表开始

### 1. 先核对位号和针号

```powershell
node run.mjs inspect net/Host4.json --ref J2
node run.mjs check --a net/Host4.json --ref-a J2 --b net/Flip4.json --ref-b J1
node run.mjs inspect eda/PinWeave-Bench-1221.eprj3 --live --sheet Host4 --ref J2 --out export-host
```

路径和位号都可替换。`inspect` 省略 `--ref` 会列出全部位号。JSON 需为专业版 JLCEDA 网表结构，包含 `components`、`props.Designator` 和 `pinInfoMap` 下的 `number`、`net`。保留原始字符串脚号，如 `01`、`1`、`A12`。两份网表本身不含实际线束和电气约定，第二条只输出 `draft` 和缺项，退出 3。第三条从本机工程实时导出，还会保存原始 netlist.json。再次运行请换新目录。

### 2. 填接口清单

复制 [bench.json](examples/bench.json) 到自己的目录，按实物与资料填写。清单内路径相对清单所在目录，命令行路径相对当前工作目录。不要照抄题设电压和上拉。

| 字段 | 含义 |
| --- | --- |
| `a`、`b` | 各填 `ref` 位号、`view` 观察面与针 1 基准、`source` 资料来源、`contracts` 和输入路径。`scope` 可记录整组假设 |
| `netlist` 或 `project` + `schematic` | 前者是 JSON。后者为本地 .eprj3 索引和原理图名，须显式 `--live`。两者同时给出时只读所选模式 |
| `before` | 可选的旧 B 端位号及输入。按同一针号对照网名变化与移除项，名称变化本身不判冲突 |
| `contracts` | 用各自网表中的**完整网名**作键。同一用途填同一 `signal`。`role` 按 ground↔ground、supply↔load、out↔in、bus↔bus 配对 |
| `drive`、`accept`、`pull` | 电压单位 V，填闭区间 [最小值, 最大值]。输出与电源给 drive，输入、受电及总线给 accept。bus 两侧各声明 pull 为区间或明确无上拉的 false。未知、双侧或两端都无上拉须核实 |
| `via`、`proof` | 可列出必需的同网端点如 `["U7.12"]`，以及其它须核实的 `{ref,pin,net}` 记录。程序核对实际网络。每个被验端子至少要有一个同网端点 |
| `wires` | 实际线表，每条含唯一文本 `id`、`a`、`b` 针号和可选的 `locked:true`。A 固定。B 端空接填 null。`--wire` 按此数组顺序覆盖 B 端，用英文逗号分隔，缺线写 `-` |
| `recheck` | 可选。独立准备的正确 B 端针号数组，顺序同 wires。不要把程序输出再抄回当作独立证据 |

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

| `repair.reason` | 含义与处理 |
| --- | --- |
| ALIGNED / VERIFIED | 原接相符 / 已找到并重算唯一最小候选。后者仍须按独立线表复核 |
| OPEN / DUPLICATE | 缺线或端子重复占用，先补线或核实压接。`repair.message` 和 `unconnected` 给出原因和空端，不自动换线 |
| UNKNOWN / TIED | 补证据或人工选择同优方案，不自动换线 |
| LOCKED / INCOMPATIBLE | 现有锁定条件阻断方案，或声明下根本没有完整兼容匹配。过压不能靠换线消除 |

## 复验与回归

```powershell
node --test
node verify.mjs
node verify.mjs --live
node audit.mjs
node skills/pinweave-check/scripts/review.mjs examples/bench.json --live
node skill-smoke.mjs ffd899abeb564616a5b56247
```

- 测试覆盖 16、32、64 针、非连续脚号、同优、锁定、断线、重复、缺证、外部输入和采集失败。`verify` 核对[七张自建原理图](eda/PinWeave-Bench-1221.eprj3)和[归档摘要](capture.json)。[实时记录](live.json)有 84 个器件引脚，七张图各读取两次，端点一致。实时核验命令只把归档用于比对。
- [八例结果](results.json)中 M8、D6 直连通过，K7、U6、P6 分别调整电源或 UART 端子，独立表另起进程均通过。V4 欠压、V6 过压无解，R2 待核。`audit` 会重跑这八例和三次复验。
- 项目技能[实时调用](evidence/skill-live.json)原接 1，另起进程按 `recheck` 复验 0、`agrees=true`。入口退出码保留原接结果。每次隔离导出的顶层 projectId 会变，跨会话同时核对清单、工程和剔除此字段后按键排序的完整内容，分别保留原始摘要。仅 `verification` 表示候选重算，技能输出的 `separate` 才是另起进程的结果。
- [23 针新案例记录](evidence/skill.json)来自仓库外临时目录。固定种子可复跑，不传种子则生成新输入。测试器预先保存参考线序，注入三线循环错接，再按项目技能的脚本入口实跑。原接 1，三端换位后 0，缺观察面 3，故意给错复验表时 1 且不一致。测试器断言全部成立后自身退出 0。这里只验证显式调用，未安装到全局或测试模型自动触发。
- 打开 [index.html](index.html)，在 K7 点“查看原理图”对照主板、原外设和候选外设，再点“换位并复验”。四针、六针练习共用同一内核。外部项目使用 CLI。`node build.mjs` 从源码重建该页面并写回 index.html。

## 适用边界

本工具检查等规模、一对一的跨板线束。四针 OLED 换型是审图练习。真实板例另列了资料来源和工作假设。未验证实物通断、极性、负载能力、上拉等效值或 I²C 时序。不能据此直接上电。未开展独立人工盲测。

原创程序依 [MIT](LICENSE) 授权，第三方板图及摘录适用[各自许可](examples/qwiic/README.md)。本地审阅阶段，未发布或投稿。

#嘉立创EDA AI生态热身赛
