# QT Py RP2040 接 Qwiic Micro OLED

这组回归用两份公开的 Eagle 原理图核对真实板级接口。输入是从原图提取的焊盘、网络和同网端点，加上明确的工作条件。工具在命令行走外部 JSON 路径，输出 [四线记录](../../evidence/qwiic.json)。没有将投影标成原生嘉立创网表，也没有连接实物。

## 逐线依据

[Adafruit QT Py RP2040 原理图，版本 5b6ebd1](https://github.com/adafruit/Adafruit-QT-Py-RP2040-PCB/blob/5b6ebd1661fd5250b4f60bdba14d5c475259b7f4/Adafruit%20QT%20Py%20RP2040.sch) 的 CONN1 和 [SparkFun Qwiic Micro OLED 原理图，版本 c3ee0d4](https://github.com/sparkfun/Qwiic_Micro_OLED/blob/c3ee0d437bd69ed8c1e5bce32e425c81365d2e21/Hardware/Qwiic_OLED_Breakout.sch) 的 J1 按有键插座的焊盘号对齐。排除固定焊盘。线色只作线号，判定用实际针号。

| 焊盘 | 主板 CONN1 | 显示板 J1 | 两端的同网证据 | 结果 |
| --- | --- | --- | --- | --- |
| 1 | GND | GND | U1.2 ↔ OLED1.7 | OK |
| 2 | +3V3 | VDD | U1.5 ↔ OLED1.8、I2C.2 | OK |
| 3 | SDA1 | D1/SDA/PICO | IC2.34 ↔ OLED1.17、18 及 R13.1 | OK |
| 4 | SCL1 | D0/SCL/SCK | IC2.35 ↔ OLED1.16 及 R14.1 | OK |

- [主板引脚说明](https://learn.adafruit.com/adafruit-qt-py-2040/pinouts)标明 STEMMA QT 使用独立 I²C 接口。[RP2040 数据手册 §2.19.2](https://datasheets.raspberrypi.org/rp2040/rp2040_datasheet.pdf#page=232)列明 GPIO22、GPIO23 可选 I2C1 SDA、SCL。软件必须选择对应功能。
- [显示板接线说明](https://learn.sparkfun.com/tutorials/qwiic-micro-oled-hookup-guide/all)和 [v11 原理图](https://cdn.sparkfun.com/assets/2/c/7/4/c/Qwiic_OLED_Breakout_Schematic_v11.pdf)用于核对标称 3.3 V 和上拉跳线。[SSD1306 数据手册 §8.1.5](https://cdn.sparkfun.com/assets/learn_tutorials/3/0/8/SSD1306.pdf#page=19)用于核对 I²C 模式下 D1、D2 与数据线和 D0 与时钟线的关系。芯片极限不能直接当成整板可接受的供电区间。
- [接口清单](pair.json)限定标称点 3.3 V，假设标准同号线、I2C 出厂跳线闭合，主板端没有额外启用上拉。R13、R14 各 2.2 kΩ，分别经 N$4、N$5 到跳线 3、1 脚，公共 2 脚接 VDD。清单检查这些网络，跳线实际状态须另核。区间 [3.3, 3.3] 仅用于比较标称点，不证明公差、电源电流、信号阈值、总线电容、地址或时序合格。

## 从原图复跑

在项目根目录运行。下载命令写入新的临时目录。原图固定到提交，提取器先校验两个文件的 SHA-256，再按 net → pinref → gate/pin → connect.pad 重建所选引脚。若上游版本或文件内容改变即停止。此提取器只支持这两份固定输入。

```powershell
$d = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
$qt = (Get-Content -Raw examples/qwiic/qt.json | ConvertFrom-Json).origin.url
$oled = (Get-Content -Raw examples/qwiic/oled.json | ConvertFrom-Json).origin.url
Invoke-WebRequest -Uri $qt -OutFile "$d/qt.sch"
Invoke-WebRequest -Uri $oled -OutFile "$d/oled.sch"
node examples/qwiic/extract.mjs "$d/qt.sch" "$d/oled.sch"
node run.mjs check examples/qwiic/pair.json
node run.mjs check examples/qwiic/pair.json --wire 1,2,4,3
node .agents/skills/pinweave-check/scripts/review.mjs examples/qwiic/pair.json
```

第一条 Node 命令对比两个投影文件，换行统一为 LF 后逐字节相同，退出 0。原接 4/4，退出 0。故意交叉 3、4 脚后两线 SIGNAL 冲突，退出 1。最少移动 2 个端子，恢复同号后返回 0。最后一条按原接调用项目技能，退出 0。新版即使不换线也另起进程核对清单中的同号端子表，四线相符，`separate.code=0` 且 `separate.agrees=true`。上方归档保留首次核对时的字段，新版 CLI 另有 `independent` 字段。

## 来源与许可

Adafruit 板由 Limor Fried / Ladyada 为 Adafruit Industries 设计，见[原仓库声明与 CC BY-SA 3.0](https://github.com/adafruit/Adafruit-QT-Py-RP2040-PCB/blob/5b6ebd1661fd5250b4f60bdba14d5c475259b7f4/license.txt)。SparkFun Electronics 板见[原仓库 CC BY-SA 4.0](https://github.com/sparkfun/Qwiic_Micro_OLED/blob/c3ee0d437bd69ed8c1e5bce32e425c81365d2e21/LICENSE.md)。[qt.json](qt.json) 和 [oled.json](oled.json) 分别为删减、转换格式的接口摘录，保留各自来源及适用许可。这里不随附上游工程、库或数据手册。项目 MIT 许可仅用于原创程序。
