# 逐线都相符，为什么整束不能直连？

[主控网表](control.json)和[子板网表](module.json)是手工构造的最小 JLCEDA 结构练习。电压来自[练习声明](pair.json)，用于重现多路电源并接的判定问题。没有对应实物、厂商背书或现场测量。

在仓库根目录运行。选一个还不存在的输出目录。

```powershell
node .agents/skills/pinweave-check/scripts/review.mjs examples/dual-feed/pair.json --out shared-report
$LASTEXITCODE
Start-Process ./shared-report/index.html
```

**预期退出 1。** 先只看一根线，两个输出范围分别都落在子板的 3–5.5 V 输入范围内。再检查子板网表，CN4.2、CN4.3 和 U2.1 同属 VIN。两根线把两个不同的电源输出接在一起，3.2–3.4 V 与 4.75–5.25 V 没有共同区间。

| 线号 | 主控 | 子板 | 整束复核 |
| --- | --- | --- | --- |
| return | P9.1 · RTN | CN4.1 · GND | 公共参考地 |
| orange | P9.2 · LDO_OUT，来自 U9.1 | CN4.2 · VIN | 与 red 并接 |
| red | P9.3 · USB_OUT，来自 F1.1 | CN4.3 · VIN | 与 orange 并接 |

在报告里点 orange 或 red 查看端点。打开 `result.json`，两条线分别保留 `pairReason=OK`，整束判定为 `RAIL_CONFLICT`。在 `original.sharedNets` 中可以核对线号、两侧网名、端子和输出区间。此时 `repair.reason=SHARED_NET`，不发布候选，不自动试接。清单即使附了参考装配表，也没有可供确认的接法，`separate` 为 null。目录只有原始 JSON、HTML 和 input.csv。

可以用 `node run.mjs verify-report shared-report` 检查三份文件。预期文件一致，核对命令退出 0。原接冲突仍为 1。`original.recheckSkipped` 明确指出已提供装配表但未执行复验。

**处置边界**　先检查电源隔离和选源电路。即使两个范围有交集，也需要依据资料确认能否并联。程序只沿所选连接器的同名网络和线束追踪连通性，无法推断开关状态、器件内部拓扑、实际电流或故障保护，不得据此直接上电。相关回归见[整束与候选测试](../../shared-net.test.mjs)。
