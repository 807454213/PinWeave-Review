# Atlas16 · 固定 CN48，复核 P27

这组离线输入重建了[桌面会话](../../evidence/codex-desktop.json)使用的自建 16 针问题。对照资料是事先保存的装配表。它只验证接线逻辑，未实际换线。

在仓库根目录运行。每次指定一个尚不存在的结果目录。

```powershell
node .agents/skills/pinweave-check/scripts/review.mjs examples/atlas16/接线记录.json --out atlas-report
$LASTEXITCODE
Start-Process ./atlas-report/index.html
```

原接码 1，11 根相符。保持主控 CN48 固定，最少需要移动 P27 上 5 个端子。候选码 0，另进程读取装配表和相同的两份网表后为 0，`separate.agrees=true`。在图中点击线号可定位到对应针脚。不要按表格行号推断针号。

| 线号 | CN48 脚 | P27 原脚 | P27 目标脚 |
| --- | ---: | ---: | ---: |
| 青灰-35 | 3 | 15 | 1 |
| 白紫-37 | 5 | 8 | 6 |
| 灰黄-42 | 10 | 11 | 8 |
| 棕绿-44 | 12 | 1 | 11 |
| 银灰-48 | 16 | 6 | 15 |

## 取数和范围

2026-12-21 用嘉立创 EDA 专业版 4.1.128.eafc08c8 重新读取自建 Atlas16-Bench-1221 工程的 MotionControl、SensorHead 两张图。每张在同一隔离会话读取两次。工程文件集合的摘要和去掉临时 projectId 后的网表内容摘要均与[上一次复验](../../evidence/codex-controls.json)中的 `trials[1].liveSources` 相同。两份新导出各有 32 个引脚，所有位号、针脚、网名、同网端点在精简前后逐项相等。

- [MotionControl](MotionControl.json) 和 [SensorHead](SensorHead.json) 仅保留位号、脚号、网络。移除了编辑器内部标识和无关属性。上面的摘要指原始采集材料，和精简 JSON 的文件摘要不同。
- [接线记录](接线记录.json)沿用原接法、声明与独立装配表，数据源改为这两份相对路径的 JSON。这里没有分发该外部工程，勿加 `--live`。需要实时采集时使用仓库随附的[六针工程清单](../uart.json)。
