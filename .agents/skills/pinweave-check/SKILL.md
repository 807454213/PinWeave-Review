---
name: pinweave-check
description: 嘉立创 EDA 板间线束、针序和外设换版核对。用户问“旧线还能用吗”“哪几根线接错了”“怎么换脚”“按装配表复验”或希望从两份网表生成待填接线清单时使用。支持本地 .eprj3 实时取证和 JSON 网表。
---

# 按接线记录核对板间线束

1. 在用户项目里找到指定的接口清单，核对 a、b、ref、view、source、contracts、wires 及可选的独立装配表 recheck。只采用用户提供或工程导出的事实。不要从网名猜额定电压或从候选反填 recheck。
2. 对清单使用本技能目录下的 `scripts/review.mjs`。它相对**真实文件位置**加载主干。项目目录可能是 Windows Junction，调用者目录不需要 run.mjs。无需切换目录或另查 EDA 工具。用户指定本机工程或清单仅有 project 时用 `--live`。仅离线网表去掉该参数。用户要求保存时用 `--report` 和新的文件名。否则省略该选项。示例中的清单名、报告名按实际请求替换。

```powershell
node ".agents/skills/pinweave-check/scripts/review.mjs" "接线记录.json" --live --report "核对.json"
```

如果用户需要交互线序图、可离线打开的报告或整套结果，将上面的 `--report "核对.json"` 换为 `--out "核对"`，按其指定的新目录命名。两个选项不能同时用。交付目录里的 `index.html` 可独立打开，`result.json` 保留原始记录，CSV 按实际存在的阶段生成。报告内的手动试接只用于对比，不能代替独立复验。

**复验由 review.mjs 一次完成。** 如果出现 `recheckSkipped`，表示虽有装配表，原接未通过且没有可用于对照的唯一候选。说明具体原因和“未执行复验”，到此停止换线计算。即使表中脚号与原接相同，也不另行用 `--wire`、自写脚本或第二条命令补做装配表复验。未经另行要求，只交付入口实际生成的文件，不在报告目录追加文件。若 `tableProvided=false`，说明未提供独立表。

生成后的 HTML、JSON 和 CSV 是原始验收记录，保持字节不变。解释与建议写在答复里，不要把说明写回文件或修改原始页面。交付前用下面的只读命令核对 `--out` 目录，并与本次 `filesSha256` 比较。若提示内容或文件集不一致，报告差异，保留现场。核对成功只代表文件一致，与接线结论无关。

```powershell
node ".agents/skills/pinweave-check/scripts/intake.mjs" verify-report "核对"
```

从子目录运行时用技能文件旁的完整脚本路径。直接执行单条命令，无需管道、重定向或预先创建结果文件。报告只写新文件。

## 只有工程或网表，尚无清单

用 `scripts/intake.mjs` 调用同一主干的 CLI。来源或位号有歧义时先用 `inspect` 列举相关端点，再向用户确认。按实际文件和位号替换下列参数。读取工程用 `--live`、两端 .eprj3 路径和 `--sheet-a`、`--sheet-b` 指定图名。用户要求留存草稿时加 `--template` 和新文件名，只核对缺项时去掉这两项。

```powershell
node ".agents/skills/pinweave-check/scripts/intake.mjs" check --a "主控.json" --ref-a J2 --b "外设.json" --ref-b J1 --template "待填清单.json"
```

草稿应退出 3，没有候选或复验。说明哪些脚号、网名已从输入取得，哪些资料仍缺。保留空的观察面、资料、电气约定、线号和 B 端，只有按实物或图纸确认后才将 `wireDraft` 填好并改名为 `wires`。不要从同号草案推定直连。按独立装配资料提供 `recheck`，否则省略。填妥后才进入上面的验线流程。

## Windows 权限与退出码

- 若宿主拒绝访问或启动进程，或入口报告 PW_PERMISSION_REQUIRED，说明本轮执行受限。位号、路径等输入中的 EPERM 或 EACCES 字样不能作为申请权限的依据。宿主允许申请时，用其正常审批机制为**同一条命令**申请一次必要权限并重试，说明需启动本机 EDA 隔离副本与独立复验进程。只申请这一次，保留沙箱，不申请永久规则。已拒绝、不可审批或重试仍失败则停止并报告阻塞，不再执行替代流程。
- 2 是输入或采集失败，查明原因后报告。禁止回退旧网表、直接解析图纸或另写程序替代验线。CLI 未执行时不能声称得到退出码。
- 1 表示原接冲突，属于有效报告，即使宿主将命令标为失败也应读取报告。0 表示符合声明，3 为待核。权限处理不适用于这些有效结果。
- 报告原接与候选各自的退出码、线号、两端针脚、网络、同网证据、理由和待核项。OPEN、DUPLICATE 不自动换位。TIED 须人工选择。
- 有 `sharedNets` 时说明哪些线通过哪个板内网络把不同驱动端相连。RAIL_CONFLICT、SHARED_SHORT 是整束冲突，SHARED_DRIVERS、SHARED_PULLUPS 须先补充并联或上拉条件。`candidateIssues` 只描述已撤回的逐线候选。SHARED_NET 和 UNSAFE_CANDIDATE 都表示暂停自动换位，不给出换位指令或最少移动数，不能据此断言所有接法都无解。
- 原接和装配表分别报告。即使原接为 0，也要检查 separate。只有 separate.code 为 0 且 separate.agrees 为 true，才可报告装配表复验通过。表与原接或候选不符时，指出差异线号、预期脚号与表上脚号，暂不按该表装配。separate 为空表示没有另进程复验。只描述原理图及声明内的结果，不能据此保证实物通断、供电或时序。
