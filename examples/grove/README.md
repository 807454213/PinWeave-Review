# 从两份 PCB 图核对四线转接

[QT Py RP2040 的 STEMMA QT](https://learn.adafruit.com/adafruit-qt-py-2040/pinouts) 和 [Seeed Grove 温湿度传感器 SHT31 v1.0](https://wiki.seeedstudio.com/Grove-TempAndHumi_Sensor-SHT31/) 都有四根 I²C 导线，插座规格和焊盘编号不同。这里审查一张假设的自制转接线表。主板端不动，如果按两端同号焊盘制线，四根都会接错。

## 先在本地复现

在仓库根目录运行。下列命令已在 Windows 和 Node.js 24.16.0 上验证。第一条命令生成新的离线报告目录，已存在时请换名。

```powershell
node .agents/skills/pinweave-check/scripts/review.mjs examples/grove/pair.json --out grove-report
node run.mjs verify-report grove-report
node run.mjs check examples/grove/pair.json --wire "4,3,2,1"
node run.mjs check examples/grove/pair.json --wire "4,3,1,2"
node run.mjs check examples/grove/pair.json --wire "3,4,2,1"
```

| 操作 | 退出码 | 预期证据 |
| --- | --- | --- |
| 核对同号线表 | 1 | 四线 SIGNAL，唯一候选移动四个 B 端，候选 0。按预先给定的 PCB 对照表另起进程复验，4/4 相符，`separate.code=0` 且 `agrees=true` |
| 校验报告 | 0 | `consistent=true`，五个文件可重建。仅核对文件一致性 |
| 指定 4,3,2,1 | 0 | 在给定条件下四线匹配 |
| 指定 4,3,1,2 | 1 | A-03、A-04 数据与时钟交叉 |
| 指定 3,4,2,1 | 1 | A-01、A-02 供电与地交叉，`POWER_GND`，禁止按该表接线 |

打开 `grove-report/index.html`。在“原接线”选择 A-03，对照 CONN1.3 与 J1.3。切换到“换位方案”后，目标应为 J1.2。在“装配表”确认另进程的复验结果。

## 针号和电气依据

以器件封装焊盘为准。排除固定脚 MT1、MT2 和 SS1、SS2。针号不表示从线缆背面看到的左右顺序，安装时还需核对插合方向和针 1 标志。

| 线号 | 固定 A 端与同网点 | 初始 B 端 | 应接 B 端与同网点 |
| --- | --- | --- | --- |
| A-01 | CONN1.1 GND，U1.2 | J1.1 SCL | J1.4 GND，U1.8 |
| A-02 | CONN1.2 +3V3，U1.5 | J1.2 SDA | J1.3 VCC，U1.5、R3.1、R4.2 |
| A-03 | CONN1.3 SDA1，IC2.34 | J1.3 VCC | J1.2 SDA，U1.1、R4.1 |
| A-04 | CONN1.4 SCL1，IC2.35 | J1.4 GND | J1.1 SCL，U1.4、R3.2 |

- [Adafruit 设计文件，5b6ebd1](https://github.com/adafruit/Adafruit-QT-Py-RP2040-PCB/tree/5b6ebd1661fd5250b4f60bdba14d5c475259b7f4)与 [RP2040 数据手册 §2.19.2](https://datasheets.raspberrypi.org/rp2040/rp2040_datasheet.pdf#page=232)支持 GPIO22、GPIO23 分别选用 I2C1 的 SDA、SCL。主板程序要选用 STEMMA QT 对应的总线。
- [Seeed 工程与电路图](https://files.seeedstudio.com/wiki/Grove-TempAndHumi_Sensor-SHT31/res/Grove-TempAndHumi_Sensor-SHT31-v1.0_Schematics.zip)第 1 张 Eagle 原理图中，R3、R4 各 10 kΩ，分别将 SCL、SDA 拉到 VCC。传感器侧核对芯片端点、电阻两端及电源网络。[Grove 接口说明](https://wiki.seeedstudio.com/Grove_System/)可辅助确认功能顺序。
- [Seeed 随附的 Sensirion SHT3x-DIS 数据手册](https://files.seeedstudio.com/wiki/Grove-TempAndHumi_Sensor-SHT31/res/Grove-TempAndHumi_Sensor-SHT31-Datasheets.zip)第 5 页表 3 将 3.3 V 列为典型供电。传感器板支持 3.3 V 的依据取自 Seeed 的模块说明。芯片极限值不能代替整板工作范围。
- [接口清单](pair.json)只比较 3.3 V 标称点，假定主板没有额外使能上拉。未测实物、线缆或商业转接器。实际电压公差、电流、上拉状态、电平阈值、地址、总线时序和通断需另行核对。

## 从原始设计文件查回依据

项目只随附[主板投影](../qwiic/qt.json)、[传感器板投影](sht31.json)和 [PCB 对照表](board-map.json)。原始设计为 Eagle 格式。投影采用程序可读的 JSON 字段，不能用来证明嘉立创工程实时导出。实时导出另见[自建七张原理图](../../eda/PinWeave-Bench-1221.eprj3)。

[取证脚本](verify-source.mjs)在读取 XML 前核对四个原始文件的 SHA-256，版本不符即停止。第一条证据链从原理图逻辑引脚经门和封装映射到焊盘。第二条证据链从 PCB 的 `signal/contactref` 直接读取焊盘网络。两者交叉核对主板 8 个、传感器板 12 个焊盘。脚本按明确标注的地、电源、数据、时钟功能配对，再核对清单里的 `recheck`。该脚本不调用线序求解器。两份 PCB 与原理图来自各自的同一版设计，未进行第三方测量。

以下 PowerShell 命令将文件下载至新建临时目录。运行最后一条应显示 `checkedPads=20`，配对为 1→4、2→3、3→2、4→1，退出 0。可另给一个不存在的目录作为第五个参数，仅重建两个 Grove 数据文件。

```powershell
$d = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
$qt = (Get-Content -Raw -Encoding UTF8 examples/qwiic/qt.json | ConvertFrom-Json).origin.url
$pcb = (Get-Content -Raw -Encoding UTF8 examples/grove/board-map.json | ConvertFrom-Json).a.url
$src = (Get-Content -Raw -Encoding UTF8 examples/grove/sht31.json | ConvertFrom-Json).origin.url
Invoke-WebRequest -UseBasicParsing -Uri $qt -OutFile "$d/qt.sch" -ErrorAction Stop
Invoke-WebRequest -UseBasicParsing -Uri $pcb -OutFile "$d/qt.brd" -ErrorAction Stop
Invoke-WebRequest -UseBasicParsing -Uri $src -OutFile "$d/seeed.zip" -ErrorAction Stop
if ((Get-FileHash -LiteralPath "$d/seeed.zip" -Algorithm SHA256).Hash -ne 'f1a1bdd4867fb59b913f34ba77bd74d6254193feedcac10f68cc5c315f1d8b7d') { throw 'Unexpected Seeed ZIP' }
Expand-Archive -LiteralPath "$d/seeed.zip" -DestinationPath "$d/seeed"
$sch = Get-ChildItem -LiteralPath "$d/seeed" -Recurse -Filter *.sch -File
$brd = Get-ChildItem -LiteralPath "$d/seeed" -Recurse -Filter *.brd -File
node examples/grove/verify-source.mjs "$d/qt.sch" "$d/qt.brd" $sch.FullName $brd.FullName
```

## 来源与许可

Adafruit Industries 的板由 Limor Fried / Ladyada 设计。主板摘录及对照表中 A 端的删减、转格式内容按[原许可 CC BY-SA 3.0](https://github.com/adafruit/Adafruit-QT-Py-RP2040-PCB/blob/5b6ebd1661fd5250b4f60bdba14d5c475259b7f4/license.txt)保留署名。Seeed Studio 的 SHT31 v1.0 原图图签写有 CC-BY-SA，许可链接指向 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)，图内另有一处简写为 Attribution 4.0。传感器板摘录及对照表 B 端按图签和链接保留署名及相同方式共享。原工程、图形、库及数据手册均由上游提供。仓库 MIT 许可只用于原创程序。
