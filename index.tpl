<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>线序镜 PinWeave · 接口复核</title>
<style>/*STYLE*/</style></head>
<body>
<header><div class="wrap top">
  <div class="brand"><svg width="37" height="37" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#102737"/><g fill="none" stroke-width="3" stroke-linecap="round"><path d="M7 11 C18 11 17 25 29 25" stroke="#fff"/><path d="M7 25 C19 25 17 11 29 11" stroke="#54e3bd"/></g></svg>线序镜 <span>PinWeave</span></div>
  <nav><button id="four">OLED 换型</button><button id="six">六针回归</button></nav>
  <button class="export" id="save"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>导出记录</button>
</div></header>
<main class="wrap">
  <div class="headline"><h1 id="title"></h1><span class="note">审图假设 · 未做实物测试</span></div>
  <div id="switches" aria-label="选择样例"></div>
  <section id="desk">
   <div class="diagram">
    <div class="bar"><span id="state"></span><button id="restore">恢复原接</button></div>
    <div id="drawing"></div>
    <div class="bar bottom"><span id="legend"></span><span id="delta"></span></div>
   </div>
   <article aria-live="polite" id="result"></article>
  </section>
  <section class="lower">
   <div class="caption"><h2>逐线证据</h2><span id="source"></span><button id="viewSheet">查看原理图</button><button id="csv">接线表 CSV ↓</button></div>
   <div id="rows"></div>
   <details id="conditions">
    <summary>输入依据与缺项测试</summary><div id="facts"></div>
    <div id="toggles">
    <label><input type="checkbox" id="noView"> 缺少外设观察面</label>
    <label><input type="checkbox" id="noDocs"> 资料版本未知</label>
    <label><input type="checkbox" id="noPull"> 外设上拉未知</label>
    <button id="clear">重置输入</button></div>
   </details>
  </section>
  <footer>根据嘉立创 EDA 网表和题设接口声明判定。接线前仍需核实模组规格、针 1、线束通断、上拉阻值及供电能力。<span>PinWeave　/　本地预览</span></footer>
</main>
<dialog id="modal" aria-labelledby="docTitle">
 <div class="caption"><h2 id="docTitle">原理图取证</h2><button id="closeDoc">关闭 ×</button></div>
 <div id="sheetNav"></div>
 <div id="sheetInfo"></div>
 <div class="crop" id="pageFrame">
  <div><img id="sheetImg" alt=""></div>
  <div><img id="peerImg" alt="同网端点"></div>
 </div>
 <div class="bar"><small id="sheetCaption"></small><button id="fit">查看整页</button></div>
 <p id="digest"></p>
</dialog>
<script>/*APP*/</script>
</body></html>
