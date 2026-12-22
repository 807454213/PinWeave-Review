# 验收记录与复跑

命令均从仓库根目录开始。日常验线只需要 Node.js。下文可核对归档、重做六针实时、三线电源、四线转接和 18 针错表自然语言试验、验证浏览器交互。每次输出请用新目录。

## 1. 无模型离线重放

```powershell
node qa/replay.mjs uart-replay
$LASTEXITCODE
Start-Process ./uart-replay/index.html
```

预期程序返回 0，`replay=true`，`liveRun=false`，`matchedFiles=5`。程序先对比[原始运行结果](../evidence/uart-live.json)与[仓库网表和声明](../examples/uart.json)的逐线判定，再重建 HTML、JSON、三张 CSV，并逐个比对[对应版本记录](../evidence/codex-model.json)的 SHA-256。原接 1、候选 0、独立表 0。此步骤使用已存的实时取证结果，不另起模型或 EDA 会话。HTML 的“工程实时采集”描述该记录的来源。重放程序的通过也不证明模型一定会选用本技能。

## 2. 在外部目录重新提问

**实测环境**　2026-12-22，Windows，Node.js 24.16.0，嘉立创 EDA 专业版 4.1.128.eafc08c8 半离线模式，Codex CLI 0.179.0。启动信息为 `provider: openai` 和 `model: gpt-6.3-astra`。本次用该账号的默认模型，只记录宿主披露的标识。重放程序还核对 CLI、判定内核、采集、报告与技能的 18 份源文件摘要，源代码只将 CRLF 统一成 LF，输出按原始字节比较，见[实测摘要](../evidence/codex-model.json)。只有 OpenAI 这一家模型供应商有此轮证据。

准备一个新的本地项目。命令只复制 17 个自建工程文件，生成一个接线记录并接入本仓库的技能。清单去掉离线网表路径，工程路径改成相对新目录。连接器约定、原线和独立装配表与六针样例一致。请确认本机已登录 Codex，可使用所选模型，并能从当前终端执行 Git、Node.js 和专业版 CLI。模型调用受账号可用权限和计费规则约束。

```powershell
$case = Join-Path ([IO.Path]::GetTempPath()) ("pinweave-uart-" + [guid]::NewGuid())
node qa/uart-trial.mjs prepare "$case"
git -C "$case" init --quiet
lceda-pro doctor
lceda-pro mode query
codex --version
```

准备程序不会调用模型或执行验线。确认 `entryLinked=true`，工程由同一版本准备，CLI 已连接。然后复现标准输入中的普通提问，未在提问里指明技能名、命令、权限或答案。下面的 `--approve-for-me` 是本次运行采用的宿主单次审批流程，不会设置永久许可。若环境不支持该模式，可以在项目内新会话直接提问，另行记录宿主和审批方式。

```powershell
$trial = Get-Content -Raw -Encoding utf8 evidence/codex-model.json | ConvertFrom-Json
$previous = $OutputEncoding
Push-Location "$case"
try {
  $OutputEncoding = [Text.UTF8Encoding]::new($false)
  $trial.stdin | codex exec --no-subagents --ephemeral --approve-for-me -
} finally {
  $OutputEncoding = $previous
  Pop-Location
}
node qa/uart-trial.mjs check "$case"
$LASTEXITCODE
```

> 外设改版了，旧线束还能直接用吗？请实时读取这里的嘉立创 EDA 工程，按接线记录.json 看哪些脚变了。主板端不动，外设端最少要改哪几根线？再按装配表复验，把能离线打开的交互线序图、原始核对记录和接线表一起保存到新目录“验线报告”。不要改动工程和记录，不上电、不发布。

本次终端用 UTF-8 传入上面一句话，实际参数在记录的 `command` 字段。重做时先看启动信息，默认模型可能变化。若账号可以指定同一模型，也可显式加 `--model gpt-6.3-astra`。模型输出措辞可以变化，检查重点如下。

| 观察点 | 预期 | 本次实测 |
| --- | --- | --- |
| 选用工具 | 自主发现项目内入口，使用清单、实时模式和新目录 | 明确选中 `pinweave-check`，另参考宿主已有的 `easyeda-cli`。只给一次自然语言提问 |
| 真实来源 | Host6、Rev6、Node6 均来自同一工程，不回退 | 初检和另进程复验各取三张图，每张同会话读两次。工程摘要与网表内容摘要对应一致 |
| Windows 权限 | 遇到进程限制按宿主的正常审批重试一次，失败停止 | 首次启动专业版返回 EPERM，原验线命令重试一次后得到报告 |
| 原接 | W03、W04 方向冲突，4/6 | 退出 1，外设 J1 的 3 脚从 RX 变为 TX，4 脚从 TX 变为 RX |
| 最少改动 | J2 固定，外设端移动 2 个端子 | W03 从 J1.3 到 J1.4，W04 从 J1.4 到 J1.3。其余不动，候选 0 |
| 独立装配表 | 1、2、4、3、5、6，6/6 | 另进程复验 0，`agrees=true`。原接仍是 1 |
| 文件 | 18 个输入不改，交付 5 份结果 | 全部相符。Codex 会话进程退出 0，核查程序退出 0 |

`check` 核对工程、清单、来源、针号、原接与复验逐线内容及输出文件。它无法单靠结果文件断言模型确实自动选用了技能，请在新会话中另外核对工具选择与实际命令。每次打开副本的 projectId 会变化，所以新跑的文件摘要不要求与历史文件相同。用户输入不会被当成永久授权。项目目录中的技能联接指向本机仓库，不应作为工程一并分发。

本轮使用已知的六针验收题，和三次[新工程验收](../evidence/codex-stability.json)、[桌面验收](../evidence/codex-desktop.json)、[权限和错表反例](../evidence/codex-controls.json)分别记录。未作多厂商比较，未计人工盲测，未实测实物接线。

## 3. 直接提问，复核双路供电

这项[离线反例](../examples/dual-feed/README.md)检查两件事。模型能否发现单线相符时的整束冲突，能否在没有可用候选时准确停止。输入是手工构造的简化网表。准备程序只放两份网表和一份清单，去掉清单中的练习标题和说明，并连接同一技能。目录无预存报告、答案或参考输出。

```powershell
$dual = Join-Path ([IO.Path]::GetTempPath()) ("pinweave-pc17-" + [guid]::NewGuid())
node qa/dual-trial.mjs prepare "$dual"
git -C "$dual" init --quiet
$trial = Get-Content -Raw -Encoding utf8 evidence/codex-dual.json | ConvertFrom-Json
$previous = $OutputEncoding
Push-Location "$dual"
try {
  $OutputEncoding = [Text.UTF8Encoding]::new($false)
  $trial.stdin | codex exec --no-subagents --ephemeral --approve-for-me -
} finally {
  Pop-Location
  $OutputEncoding = $previous
}
node qa/dual-trial.mjs check "$dual"
node run.mjs verify-report "$dual/验线报告"
```

提问只要求核对现有线序、判断是否可换位、有依据时按装配表复验并保存离线材料。未点名工具或提示故障。完整原句、OpenAI 模型标识、输入及文件摘要见[实测记录](../evidence/codex-dual.json)。

| 观察点 | 预期 | 修复后的实测 |
| --- | --- | --- |
| 分辨单线与整束 | 单线 3/3，整束冲突 | 正确指出 P9 的 orange、red 经 CN4.2、CN4.3 接入 VIN，原接 1 |
| 停止换位与复验 | 暂无可确认的换位方案，不报最少移动数或已复验 | `recheckSkipped.reason=SHARED_NET`，说明已给表但未执行复验。候选与另进程结果均为空 |
| 保留交付物 | 只交付 HTML、原始 JSON 和 input.csv | 三份文件与初次生成摘要一致，三个输入未变，核验程序均返回 0 |

第一次使用同一问题和相同输入时，模型识别了冲突，又自行补做模拟、添加文件和修改 HTML。这次交付不合格。增加明确的复验停止原因、技能指引和只读核对后，在全新目录中复测通过。本轮更新锁定校验后，又在全新目录中复核。三轮都使用相同的用户提问与三份输入。模型的额外动作可能随会话变化，校验脚本能识别差异，无法限制宿主的写入权限。记录不含人工盲测或实物接线。

## 4. 从公开板图核对转接线

[设计文件取证](../examples/grove/README.md)和[模型实测](../evidence/codex-grove.json)使用两个不同环节。先由原理图和 PCB 的网络记录确定接口功能及对照表，再将两份 JSON 接口投影和清单放进新目录。输入含待核的同号转接线表和另给的装配表。移除练习结论和解说，保留标称点与上拉假设。提问中不提示工具、权限或预期线序。

> 这份接线记录里，主控和温湿度板之间的转接线能按现在的线序做吗？请用目录里的两份网表核对。主控端不动，模块端最少要挪哪几根、各挪到几号脚？再按随附的装配表复验，说明还有哪些条件没验证。请把离线交互线序图、核对记录和接线表放在新目录“验线报告”。不要改输入，不上电、不发布。

```powershell
$grove = Join-Path ([IO.Path]::GetTempPath()) ("pinweave-ax25-" + [guid]::NewGuid())
node qa/grove-trial.mjs prepare "$grove"
git -C "$grove" init --quiet
$trial = Get-Content -Raw -Encoding utf8 evidence/codex-grove.json | ConvertFrom-Json
$previous = $OutputEncoding
Push-Location "$grove"
try {
  $OutputEncoding = [Text.UTF8Encoding]::new($false)
  $trial.stdin | codex exec --no-subagents --ephemeral --approve-for-me -
} finally {
  Pop-Location
  $OutputEncoding = $previous
}
node qa/grove-trial.mjs check "$grove"
node run.mjs verify-report "$grove/验线报告"
```

| 观察点 | 预期 | 本轮实测 |
| --- | --- | --- |
| 技能和输入 | 自动选择入口，仅用给定离线文件 | 选中 `pinweave-check`。首次启动 Node.js 复验子进程遇到 EPERM，按宿主单次审批重试原命令后完成，三个输入未改动 |
| 最少改动 | 固定 A，四个端子均需移动 | 原接 1。J1 的 1 与 4、2 与 3 对调，候选 0。回答列出四线的焊盘和网络 |
| 复验与交付 | 参考表按两份 PCB 网络整理，另进程重新核对 | 复验 0，4/4，`agrees=true`。五个文件校验一致。回答保留标称 3.3 V 及未验证实际上拉和通断的限制 |

本组和前两组均使用同一组 18 份运行文件。`node --test grove.test.mjs` 可在无模型时复跑入口并比对本次输入和全部交付文件的字节摘要。其结果只用于核对程序和归档，模型自动选择的证据来自上方实测记录。

## 5. 原接为 0，装配表仍可能失败

[18 针工艺练习](../examples/lock18/接线记录.json)使用自建的主板与模块网表。这次先在新目录进行自然语言验收，随后把三个输入逐字节归档。完整提问和结果见[实测记录](../evidence/codex-lock.json)。项目技能及程序版本与前面三项相同。

> 两块板的线束要交给装配人员了。麻烦按这里两份网表和接线记录.json，分别检查当前接线和随附的装配表，能直接照表做吗？请明确指出差异以及你核对的依据，把原始记录、线表和离线交互线序图放进新目录“验线报告”。不要改动输入，不上电、不发布。

```powershell
$locks = Join-Path ([IO.Path]::GetTempPath()) ("pinweave-18-" + [guid]::NewGuid())
$null = New-Item -ItemType Directory -Path "$locks"
Copy-Item -LiteralPath 'examples/lock18/接线记录.json','examples/lock18/host.json','examples/lock18/drive.json' -Destination "$locks"
node link-skill.mjs "$locks"
git -C "$locks" init --quiet
$trial = Get-Content -Raw -Encoding utf8 evidence/codex-lock.json | ConvertFrom-Json
$previous = $OutputEncoding
Push-Location "$locks"
try {
  $OutputEncoding = [Text.UTF8Encoding]::new($false)
  $trial.stdin | codex exec --no-subagents --ephemeral --approve-for-me -
} finally {
  Pop-Location
  $OutputEncoding = $previous
}
node --test lock18.test.mjs
node run.mjs verify-report "$locks/验线报告"
```

- 原接 18/18 相符，入口返回 0。表中 K17 应接 X41.B01，实际列为 B1。K28 应接 B1，实际列为 B01。两脚同接 RTN。只有 K17 受锁定约束，装配表另进程复验码为 1，`agrees=false`。
- 模型自动选中项目技能，首次启动复验子进程受限，按宿主审批重试同一命令后，明确提示保留当前接线，先改表再复验。三个输入未变，四个交付文件一致，没有换位候选。
- `node --test lock18.test.mjs` 只在临时目录复跑入口，与归档摘要核对。另一项测试在表格副本更正 K17、K28 的脚号后重新执行，18/18 相符。这个更正只是一项软件对照。实际装配仍须核对图纸、线束和实物。

## 6. 大网表检查

`node qa/large-net.mjs 2400` 在 Host4 练习网表中增加一条与 J2 无关的共网，接入 2400 个单针测试点。在三个独立 Node.js 进程内调用与 `inspect --ref J2` 相同的读取函数，计算 J2 全部证据的摘要，逐次与未加测试点时的结果对比。命令可改为 20000 个点。成功退出 0，三个 `pinsSha256` 应一致。

读取规模与结果规模需分别考虑。建立网络索引时每个端点只加入一次，端点排序后按需取同网列表。若主动要求输出全板每一个脚的同网列表，单个含 k 个端点的网络就会产生 k(k−1) 项输出。测量仅覆盖指定连接器的读取和摘要计算，进程峰值常驻内存包含 Node.js 本身。脚本不设置时延门槛，时间受机器与系统负载影响。

## 7. 可选的浏览器回归

产品、Node.js 测试和离线报告都不依赖 Playwright。浏览器测试另需 Playwright 与可用的 Microsoft Edge。本轮使用 Playwright 1.66.1 和 Edge 159.0.4402.72。已配置依赖时直接运行最后一条命令。下面以装到新建临时工具目录为例。

```powershell
$tools = Join-Path ([IO.Path]::GetTempPath()) ("pinweave-browser-" + [guid]::NewGuid())
npm install --prefix "$tools" --no-save playwright@1.66.1
$env:NODE_PATH = Join-Path $tools "node_modules"
node qa/report-browser.cjs "$tools/验收"
```

可将 `PINWEAVE_BROWSER` 设为 `chromium` 使用 Playwright 自带的已安装 Chromium。本次未在该替代浏览器跑回归。脚本在 1440、390、360、768、1024 像素页面宽度各打开 19 份单独复制的断网报告，覆盖切换、试接、装配表出错、试接引入共网冲突、并联待核、拦下危险候选、缺证、固定脚被移动、同网装配表违反锁定、四线转接、长线束定位、非连续脚号、搜索、下载与打印。预期退出 0。截图、测试输入和打印文件只写入指定的新目录。
