# 验收记录与复跑

命令均从仓库根目录开始。日常验线只需要 Node.js。下文可核对归档、重做六针实时和三线离线自然语言试验、验证浏览器交互。每次输出请用新目录。

## 1. 无模型离线重放

```powershell
node qa/replay.mjs uart-replay
$LASTEXITCODE
Start-Process ./uart-replay/index.html
```

预期程序返回 0，`replay=true`，`liveRun=false`，`matchedFiles=5`。程序先对比[原始运行结果](../evidence/uart-live.json)与[仓库网表和声明](../examples/uart.json)的逐线判定，再重建 HTML、JSON、三张 CSV，并逐个比对[对应版本记录](../evidence/codex-model.json)的 SHA-256。原接 1、候选 0、独立表 0。此步骤使用已存的实时取证结果，不另起模型或 EDA 会话。HTML 的“工程实时采集”描述该记录的来源。重放程序的通过也不证明模型一定会选用本技能。

## 2. 在外部目录重新提问

**实测环境**　2026-12-21，Windows，Node.js 24.16.0，嘉立创 EDA 专业版 4.1.128.eafc08c8 半离线模式，Codex CLI 0.179.0。启动信息为 `provider: openai` 和 `model: gpt-6.3-astra`。本次用该账号的默认模型，只记录宿主披露的标识。重放程序还核对 CLI、判定内核、采集、报告与技能的 18 份源文件摘要，源代码只将 CRLF 统一成 LF，输出按原始字节比较，见[实测摘要](../evidence/codex-model.json)。只有 OpenAI 这一家模型供应商有此轮证据。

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
| 选用工具 | 自主发现项目内入口，使用清单、实时模式和新目录 | 明确选中 `pinweave-check`，只给了一次自然语言提问 |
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

第一次使用同一问题和相同输入时，模型识别了冲突，又自行补做模拟、添加文件和修改 HTML。这次交付不合格。增加明确的复验停止原因、技能指引和只读核对后，在全新目录中复测通过。两次的用户问题与三个输入逐字节相同。模型的额外动作可能随会话变化，校验脚本能识别差异，无法限制宿主的写入权限。记录不含人工盲测或实物接线。

## 4. 可选的浏览器回归

产品、Node.js 测试和离线报告都不依赖 Playwright。浏览器测试另需 Playwright 与可用的 Microsoft Edge。本轮使用 Playwright 1.66.1 和 Edge 159.0.4402.72。已配置依赖时直接运行最后一条命令。下面以装到新建临时工具目录为例。

```powershell
$tools = Join-Path ([IO.Path]::GetTempPath()) ("pinweave-browser-" + [guid]::NewGuid())
npm install --prefix "$tools" --no-save playwright@1.66.1
$env:NODE_PATH = Join-Path $tools "node_modules"
node qa/report-browser.cjs "$tools/验收"
```

可将 `PINWEAVE_BROWSER` 设为 `chromium` 使用 Playwright 自带的已安装 Chromium。本次未在该替代浏览器跑回归。脚本在 1440、390、360、768、1024 像素页面宽度各打开 16 份单独复制的断网报告，覆盖切换、试接、装配表出错、试接引入共网冲突、并联待核、拦下危险候选、缺证、锁定、长线束定位、非连续脚号、搜索、下载与打印。预期退出 0。截图、测试输入和打印文件只写入指定的新目录。
