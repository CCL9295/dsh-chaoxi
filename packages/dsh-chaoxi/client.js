/* dsh-chaoxi · 浏览器半边（v0.4.1）
 * 界面：
 *   1) 左侧栏「潮汐」：sidebar.panellist（图标）+ main（面板 key:'living'）
 * 视觉：只用宿主主题变量 + 局部潮汐强调色（青/玫/金/靛），跟随明暗；核心是一张可交互的「潮汐盘」。
 */
window.__ModuleLoader__.load({
  id: "dsh-chaoxi",
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    var react = require("react");
    var h = react.createElement;
    var useState = react.useState;
    var useEffect = react.useEffect;
    var useCallback = react.useCallback;
    var useRef = react.useRef;

    var inject = ["slots"];
    var PANEL_ID = "living";
    var API = "/api/living";
    var LABEL_PANEL = "潮汐";

    // ── 样式（v0.4「潮汐仪表 / Tidal Instrument」：海玻璃纸面 + 墨青 + 朱砂与麦金；衬线标题 + 无衬线正文 + 等宽读数）──
    var CSS = "" +
      ".liv-root{--liv-ink:#13282a;--liv-ink-2:#466468;--liv-ink-3:#6f8a8c;--liv-paper:#eef3f1;--liv-card:#ffffff;--liv-line:#d5e1de;--liv-teal:#0e6b63;--liv-teal-soft:#d9ece8;--liv-rose:#b8475f;--liv-gold:#a8731a;--liv-indigo:#4d5fa8;--liv-wash:radial-gradient(120% 90% at 100% 0%,rgba(14,107,99,.10),transparent 58%),radial-gradient(90% 70% at 0% 100%,rgba(184,71,95,.07),transparent 60%);" +
      "display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;color:var(--dsw-alias-label-primary,var(--liv-ink));background:var(--dsw-alias-bg-layer-2,var(--liv-paper));" +
      "font-family:var(--dsw-font-family,-apple-system,'PingFang SC','Segoe UI','Microsoft YaHei',sans-serif);font-size:13.5px;line-height:1.55;-webkit-font-smoothing:antialiased;}" +
      ".liv-root *{box-sizing:border-box;}" +
      ".liv-root :focus-visible{outline:2px solid var(--dsw-alias-button-primary-fill,#0e6b63);outline-offset:2px;border-radius:4px;}" +
      ".liv-head{flex:0 0 auto;padding:14px 14px 0;background:var(--dsw-alias-bg-layer-1,var(--liv-card));border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));position:relative;}" +
      ".liv-head::before{content:'';position:absolute;inset:0;background:var(--liv-wash);pointer-events:none;opacity:.9;}" +
      ".liv-head>*{position:relative;}" +
      ".liv-headrow{display:flex;align-items:center;gap:10px;}" +
      ".liv-logo{width:36px;height:36px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));" +
      "background:linear-gradient(155deg,var(--dsw-alias-bg-layer-1,#fff),var(--dsw-alias-bg-layer-2,var(--liv-teal-soft)));display:flex;align-items:center;justify-content:center;flex:0 0 auto;color:var(--liv-teal);box-shadow:0 1px 0 rgba(19,40,42,.06);}" +
      ".liv-title{font-family:'Songti SC','STSong','Noto Serif SC','Source Han Serif SC','SimSun',Georgia,serif;font-size:19px;font-weight:700;line-height:1.2;letter-spacing:.6px;display:flex;align-items:baseline;gap:7px;}" +
      ".liv-ver{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:10.5px;font-weight:500;color:var(--dsw-alias-label-tertiary,#6f8a8c);letter-spacing:.2px;font-variant-numeric:tabular-nums;}" +
      ".liv-sub{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#6f8a8c);}" +
      ".liv-grow{flex:1 1 auto;min-width:0;}" +
      ".liv-seg{display:inline-flex;padding:3px;border-radius:11px;background:var(--dsw-alias-bg-layer-2,#eef3f1);border:1px solid var(--dsw-alias-border-l2,var(--liv-line));gap:2px;}" +
      ".liv-seg>button{appearance:none;border:none;background:transparent;color:var(--dsw-alias-label-secondary,#466468);font:inherit;font-size:12px;padding:5px 10px;border-radius:8px;cursor:pointer;min-height:30px;white-space:nowrap;line-height:1.2;transition:background .18s ease,color .18s ease;}" +
      ".liv-seg>button:hover{color:var(--dsw-alias-label-primary,#13282a);}" +
      ".liv-seg>button[aria-pressed=true],.liv-seg>button[aria-checked=true]{background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#13282a);font-weight:650;box-shadow:0 1px 2px rgba(19,40,42,.10),inset 0 0 0 1px var(--dsw-alias-border-l2,var(--liv-line));}" +
      ".liv-ticon{appearance:none;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-tertiary,#6f8a8c);width:34px;height:34px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto;transition:background .18s ease,color .18s ease;}" +
      ".liv-ticon:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(14,107,99,.08));color:var(--dsw-alias-label-primary,#13282a);}" +
      ".liv-statusline{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dsw-alias-label-tertiary,#6f8a8c);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
      ".liv-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-success-primary,#1f8a6e);flex:0 0 auto;box-shadow:0 0 0 3px rgba(31,138,110,.12);}" +
      ".liv-dot.bad{background:var(--dsw-alias-state-error-primary,#b42318);box-shadow:0 0 0 3px rgba(180,35,24,.12);}" +
      ".liv-tabs{flex:0 0 auto;display:flex;gap:2px;margin:10px -14px 0;padding:0 10px;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));overflow-x:auto;scrollbar-width:none;}" +
      ".liv-tabs::-webkit-scrollbar{display:none;}" +
      ".liv-tab{appearance:none;background:transparent;border:none;border-bottom:2px solid transparent;border-radius:8px 8px 0 0;padding:9px 10px 8px;font:inherit;font-size:12.5px;color:var(--dsw-alias-label-secondary,#466468);cursor:pointer;line-height:1.2;white-space:nowrap;margin-bottom:-1px;transition:color .18s ease,background .18s ease;}" +
      ".liv-tab:hover{color:var(--dsw-alias-label-primary,#13282a);background:rgba(14,107,99,.05);}" +
      ".liv-tab[aria-selected=true]{color:var(--liv-teal);font-weight:700;border-bottom-color:var(--liv-teal);}" +
      ".liv-body{flex:1 1 auto;min-height:0;overflow:auto;padding:12px 14px 24px;scrollbar-gutter:stable;}" +
      ".liv-stack{display:flex;flex-direction:column;gap:12px;}" +
      ".liv-sec{padding:12px 12px 11px;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:14px;background:var(--dsw-alias-bg-layer-1,var(--liv-card));display:flex;flex-direction:column;gap:8px;box-shadow:0 1px 2px rgba(19,40,42,.03),0 8px 20px -16px rgba(19,40,42,.22);}" +
      ".liv-sec.plain{background:transparent;border:none;box-shadow:none;padding:8px 0 0;border-top:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:0;}" +
      ".liv-sec.plain:first-child{border-top:none;padding-top:4px;}" +
      ".liv-sec-h{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;}" +
      ".liv-sec-t{font-family:'Songti SC','STSong','Noto Serif SC','Source Han Serif SC',Georgia,serif;font-size:14px;font-weight:700;letter-spacing:.3px;}" +
      ".liv-viz{border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:16px;padding:12px 12px 8px;background:linear-gradient(180deg,var(--dsw-alias-bg-layer-1,#fff),var(--dsw-alias-bg-layer-2,#eef3f1));box-shadow:0 1px 2px rgba(19,40,42,.03),0 10px 24px -18px rgba(19,40,42,.25);}" +
      ".liv-viz-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px 8px;flex-wrap:wrap;}" +
      ".liv-layers{display:inline-flex;gap:4px;}" +
      ".liv-layer{appearance:none;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-secondary,#466468);font:inherit;font-size:11.5px;padding:4px 10px;border-radius:999px;cursor:pointer;min-height:28px;transition:background .18s ease,color .18s ease;}" +
      ".liv-layer[aria-pressed=true]{background:var(--liv-teal);border-color:var(--liv-teal);color:#fff;font-weight:600;}" +
      ".liv-svg{display:block;width:100%;height:auto;max-height:440px;touch-action:manipulation;}" +
      ".liv-svg text{font-family:inherit;font-variant-numeric:tabular-nums;}" +
      ".liv-svg .hit{cursor:pointer;outline:none;}" +
      ".liv-svg .hit:focus-visible .ring{stroke:var(--dsw-alias-button-primary-fill,#0e6b63);stroke-width:2.2;opacity:1;}" +
      ".liv-detail{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-height:38px;padding:9px 4px 2px;border-top:1px dashed var(--dsw-alias-border-l2,var(--liv-line));}" +
      ".liv-detail b{font-size:13px;font-weight:650;font-variant-numeric:tabular-nums;}" +
      ".liv-detail .v{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--liv-teal);}" +
      ".liv-xlink{appearance:none;border:none;background:transparent;color:var(--dsw-alias-link,#0e6b63);font:inherit;font-size:11.5px;cursor:pointer;padding:3px 4px;text-decoration:underline;text-underline-offset:2px;}" +
      ".liv-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--dsw-alias-border-l2,var(--liv-line));border-radius:14px;overflow:hidden;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));box-shadow:0 1px 2px rgba(19,40,42,.03);}" +
      ".liv-fact{background:var(--dsw-alias-bg-layer-1,#fff);padding:9px 11px;min-width:0;}" +
      ".liv-fact-k{font-size:11px;color:var(--dsw-alias-label-tertiary,#6f8a8c);letter-spacing:.2px;}" +
      ".liv-fact-v{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;margin-top:1px;}" +
      ".liv-kv{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12.5px;padding:3px 0;}" +
      ".liv-k{color:var(--dsw-alias-label-secondary,#466468);}" +
      ".liv-v{font-weight:650;text-align:right;font-variant-numeric:tabular-nums;}" +
      ".liv-bar{height:5px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#e7efed);overflow:hidden;position:relative;}" +
      ".liv-bar>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--liv-teal),#2b9a8c);}" +
      ".liv-bar>i.rose{background:linear-gradient(90deg,var(--liv-rose),#d4708a);}.liv-bar>i.gold{background:linear-gradient(90deg,var(--liv-gold),#c99a3e);}.liv-bar>i.indigo{background:linear-gradient(90deg,var(--liv-indigo),#7283c4);}" +
      ".liv-bar>b{position:absolute;top:-1px;bottom:-1px;width:1.5px;background:var(--dsw-alias-label-tertiary,#6f8a8c);opacity:.8;}" +
      ".liv-bar-row{display:flex;flex-direction:column;gap:4px;padding:3px 0;}" +
      ".liv-bar-row .t{display:flex;justify-content:space-between;gap:8px;font-size:12px;}" +
      ".liv-bars2{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;}" +
      ".liv-note{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#6f8a8c);line-height:1.65;}" +
      ".liv-chips{display:flex;flex-wrap:wrap;gap:6px;}" +
      ".liv-chip{appearance:none;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));background:var(--dsw-alias-bg-layer-2,#eef3f1);color:var(--dsw-alias-label-primary,#13282a);font:inherit;font-size:12px;padding:5px 10px;border-radius:999px;cursor:pointer;line-height:1.2;min-height:30px;transition:background .18s ease,border-color .18s ease,color .18s ease;}" +
      ".liv-chip:hover{border-color:var(--liv-teal);}" +
      ".liv-chip[aria-pressed=true]{border-color:var(--liv-teal);color:var(--liv-teal);background:var(--liv-teal-soft);font-weight:650;}" +
      ".liv-btn{appearance:none;height:34px;padding:0 12px;border-radius:10px;font:inherit;font-size:12px;font-weight:550;cursor:pointer;line-height:1;border:1px solid var(--dsw-alias-border-l4,var(--liv-line));background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#13282a);transition:background .18s ease,border-color .18s ease,transform .1s ease;}" +
      ".liv-btn:hover{background:var(--dsw-alias-interactive-bg-hover,#eef3f1);border-color:var(--dsw-alias-border-l4,#b9cdc9);}" +
      ".liv-btn:active{transform:translateY(1px);}" +
      ".liv-btn[disabled]{opacity:.5;cursor:default;transform:none;}" +
      ".liv-btn.primary{border-color:transparent;background:var(--liv-teal);color:#fff;box-shadow:0 1px 2px rgba(14,107,99,.25);}" +
      ".liv-btn.primary:hover{background:#0b5a54;}" +
      ".liv-btn.sm{height:28px;padding:0 9px;font-size:11.5px;border-radius:8px;}" +
      ".liv-btn.ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary,#466468);padding:0 7px;}" +
      ".liv-btn.ghost:hover{color:var(--dsw-alias-label-primary,#13282a);background:var(--dsw-alias-interactive-bg-hover,rgba(14,107,99,.07));}" +
      ".liv-btn.danger{color:var(--dsw-alias-state-error-primary,#b42318);}" +
      ".liv-input,.liv-select,.liv-area{width:100%;padding:7px 9px;border-radius:10px;font:inherit;font-size:13px;border:1px solid var(--dsw-alias-border-l4,var(--liv-line));background:var(--dsw-alias-bg-layer-1,#fff);color:inherit;min-height:34px;transition:border-color .18s ease,box-shadow .18s ease;}" +
      ".liv-input::placeholder,.liv-area::placeholder{color:var(--dsw-alias-label-tertiary,#8aa1a2);}" +
      ".liv-input:focus,.liv-select:focus,.liv-area:focus{outline:none;border-color:var(--liv-teal);box-shadow:0 0 0 3px rgba(14,107,99,.14);}" +
      ".liv-area{min-height:64px;resize:vertical;line-height:1.6;}" +
      ".liv-area.tall{min-height:170px;max-height:360px;}" +
      ".liv-inline{display:flex;align-items:center;gap:7px;flex-wrap:wrap;}" +
      ".liv-field{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:var(--dsw-alias-label-secondary,#466468);min-width:0;}" +
      ".liv-check{display:inline-flex;align-items:center;gap:7px;font-size:12.5px;cursor:pointer;min-height:30px;}" +
      ".liv-check input{width:16px;height:16px;accent-color:var(--liv-teal);}" +
      ".liv-list{display:flex;flex-direction:column;gap:0;}" +
      ".liv-item{display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));font-size:12.5px;}" +
      ".liv-item:last-child{border-bottom:none;padding-bottom:2px;}" +
      ".liv-item .txt{flex:1 1 auto;min-width:0;line-height:1.55;word-break:break-word;}" +
      ".liv-meta{font-size:11px;color:var(--dsw-alias-label-tertiary,#6f8a8c);line-height:1.5;}" +
      ".liv-tag{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:6px;font-size:10.5px;line-height:1;white-space:nowrap;background:var(--dsw-alias-bg-layer-2,#eef3f1);color:var(--dsw-alias-label-secondary,#466468);border:1px solid transparent;}" +
      ".liv-tag.ok{color:var(--dsw-alias-state-success-primary,#1f6b57);background:rgba(31,138,110,.10);}" +
      ".liv-tag.warn{color:var(--liv-gold);background:rgba(168,115,26,.10);}" +
      ".liv-tag.err{color:var(--dsw-alias-state-error-primary,#b42318);background:rgba(180,35,24,.09);}" +
      ".liv-tag.teal{color:var(--liv-teal);background:var(--liv-teal-soft);}" +
      ".liv-tag.rose{color:var(--liv-rose);background:rgba(184,71,95,.10);}" +
      ".liv-err{color:var(--dsw-alias-state-error-primary,#b42318);font-size:12px;}" +
      ".liv-ok{color:var(--dsw-alias-state-success-primary,#1f6b57);font-size:12px;}" +
      ".liv-mono{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:11.5px;font-variant-numeric:tabular-nums;}" +
      ".liv-log{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:11px;color:var(--dsw-alias-label-tertiary,#6f8a8c);max-height:220px;overflow:auto;display:flex;flex-direction:column;gap:3px;line-height:1.55;padding:8px 10px;border-radius:10px;background:var(--dsw-alias-bg-layer-2,#eef3f1);}" +
      ".liv-log>div{white-space:pre-wrap;word-break:break-all;}" +
      ".liv-modeseg{display:flex;gap:4px;flex-wrap:wrap;}" +
      ".liv-modeseg>button{appearance:none;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));background:transparent;color:var(--dsw-alias-label-secondary,#466468);font:inherit;font-size:11px;padding:3px 8px;border-radius:7px;cursor:pointer;min-height:26px;}" +
      ".liv-modeseg>button[aria-pressed=true]{background:var(--liv-teal);border-color:transparent;color:#fff;font-weight:600;}" +
      ".liv-plugin{padding:11px 0;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));display:flex;flex-direction:column;gap:6px;}" +
      ".liv-plugin:last-child{border-bottom:none;}" +
      ".liv-mrow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11.5px;}" +
      ".liv-mrow .name{width:58px;color:var(--dsw-alias-label-secondary,#466468);}" +
      ".liv-mrow input[type=range]{width:84px;accent-color:var(--liv-teal);}" +
      ".liv-mrow .num{width:48px;text-align:right;font-variant-numeric:tabular-nums;font-family:ui-monospace,Consolas,monospace;}" +
      ".liv-mrow input[type=number]{width:62px;min-height:28px;padding:3px 6px;}" +
      ".liv-details{border-top:1px solid var(--dsw-alias-border-l2,var(--liv-line));padding-top:8px;}" +
      ".liv-details>summary{cursor:pointer;font-size:12.5px;font-weight:650;list-style:none;display:flex;align-items:center;gap:6px;min-height:32px;}" +
      ".liv-details>summary::before{content:'+';display:inline-flex;width:14px;color:var(--liv-teal);font-family:ui-monospace,monospace;}" +
      ".liv-details[open]>summary::before{content:'−';}" +
      ".liv-pulse{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}" +
      ".liv-stat{border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:12px;padding:9px 10px;background:var(--dsw-alias-bg-layer-1,#fff);min-width:0;}" +
      ".liv-stat-k{font-size:10.5px;color:var(--dsw-alias-label-tertiary,#6f8a8c);display:flex;align-items:center;gap:4px;}" +
      ".liv-stat-v{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:18px;font-weight:700;line-height:1.25;color:var(--liv-teal);font-variant-numeric:tabular-nums;}" +
      ".liv-stat.rose .liv-stat-v{color:var(--liv-rose);}.liv-stat.gold .liv-stat-v{color:var(--liv-gold);}" +
      ".liv-rowlist{display:flex;flex-direction:column;gap:6px;}" +
      ".liv-world-item{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px dashed var(--dsw-alias-border-l2,var(--liv-line));}" +
      ".liv-world-item:last-child{border-bottom:none;}" +
      ".liv-world-time{flex:0 0 44px;font-family:ui-monospace,Consolas,monospace;font-size:11.5px;color:var(--liv-teal);font-weight:650;padding-top:1px;}" +
      ".liv-world-txt{flex:1 1 auto;min-width:0;font-size:12.5px;line-height:1.55;}" +
      ".liv-layout-row{display:flex;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));font-size:12.5px;}" +
      ".liv-layout-row:last-child{border-bottom:none;}" +
      ".liv-layout-row .nm{flex:1 1 auto;min-width:0;}" +
      ".liv-layout-row.hidden .nm{color:var(--dsw-alias-label-tertiary,#6f8a8c);text-decoration:line-through;}" +
      "@media (max-width:520px){.liv-pulse{grid-template-columns:repeat(2,minmax(0,1fr));}.liv-facts{grid-template-columns:1fr 1fr;}.liv-bars2{grid-template-columns:1fr;}}" +
      "@media (prefers-reduced-motion:no-preference){.liv-bar>i{transition:width .28s cubic-bezier(.2,.7,.2,1);}.liv-stack>*{animation:liv-in .28s ease both;}@keyframes liv-in{from{opacity:0;transform:translateY(4px);}to{opacity:1;transform:none;}}}" +
      "@media (prefers-reduced-motion:reduce){.liv-root *{transition:none!important;animation:none!important;}}" +
      "";

    function ensureCss() {
      try {
        if (typeof document === "undefined") return;
        if (document.getElementById("liv-ui-css")) return;
        var s = document.createElement("style");
        s.id = "liv-ui-css";
        s.textContent = CSS;
        document.head.appendChild(s);
      } catch (e) { /* ignore */ }
    }

    // ── 请求与会话 ──────────────────────────────────────────────────────────
    function getJson(url) {
      return fetch(url, { credentials: "same-origin", headers: { accept: "application/json" } })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }, function () { return { ok: false, status: r.status, body: null }; }); });
    }
    function postJson(url, body) {
      return fetch(url, {
        method: "POST", credentials: "same-origin",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body || {}),
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }, function () { return { ok: false, status: r.status, body: null }; }); });
    }
    function delJson(url, body) {
      return fetch(url, {
        method: "DELETE", credentials: "same-origin",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body || {}),
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }, function () { return { ok: false, status: r.status, body: null }; }); });
    }
    function errText(r) {
      if (!r) return "网络错误";
      return (r.body && r.body.error) || ("HTTP " + r.status);
    }

    function pickSessionId(props, useSessions) {
      if (props && typeof props.sessionId === "string" && props.sessionId) return props.sessionId;
      if (typeof useSessions === "function") {
        try {
          var snap = useSessions(function (s) { return s; });
          if (snap && snap.byId && snap.ids && snap.ids.length) {
            var ids = snap.ids;
            for (var i = ids.length - 1; i >= 0; i--) {
              var row = snap.byId[ids[i]];
              if (row && row.retainedBy && row.retainedBy.mainView) return ids[i];
            }
            return ids[ids.length - 1];
          }
        } catch (e) { /* ignore */ }
      }
      return "";
    }

    // ── 小工具 ──────────────────────────────────────────────────────────────
    var MODE_LABELS = { daily: "日常", roleplay: "角色扮演", girlfriend: "女友" };
    var MODE_CYCLE = ["daily", "roleplay", "girlfriend"];
    function modeLabel(m) { return MODE_LABELS[m] || m || "日常"; }
    function clamp01(x) { x = Number(x); return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0; }
    function num(x, d) { var n = Number(x); return Number.isFinite(n) ? n : (d == null ? 0 : d); }
    function pct(x) { return Math.round(clamp01(x) * 100) + "%"; }
    function sign(n, d) { var v = num(n); return (v >= 0 ? "+" : "") + v.toFixed(d == null ? 2 : d); }
    function hhmm(v) {
      if (v == null || v === "") return "";
      if (typeof v === "number") { var d0 = new Date(v); return pad2(d0.getHours()) + ":" + pad2(d0.getMinutes()); }
      var d1 = new Date(v);
      if (!Number.isNaN(d1.getTime())) return pad2(d1.getHours()) + ":" + pad2(d1.getMinutes());
      return String(v).slice(11, 16);
    }
    function pad2(n) { return (n < 10 ? "0" : "") + n; }
    function dateStr(v) { var d = new Date(v); return Number.isNaN(d.getTime()) ? String(v || "") : (d.getMonth() + 1) + "/" + d.getDate() + " " + hhmm(v); }

    var PHASE_ZH = { none: "未启用", menstrual: "经期", follicular: "卵泡期", ovulation: "排卵期", ovulatory: "排卵期", luteal: "黄体期", premenstrual: "经前期" };
    var DIM_ZH = { social: "社交", affection: "亲密", passion: "激情", playfulness: "玩心", shyness: "害羞", anxiety: "焦虑", pride: "自尊", fatigue: "疲惫", tender: "温柔" };

    function Bar(props) {
      var tone = props.tone || "";
      var v = clamp01(props.value);
      return h("div", { className: "liv-bar-row" },
        h("div", { className: "t" },
          h("span", { className: "liv-k" }, props.label),
          h("span", { className: "liv-v", style: { fontSize: 11.5 } }, props.text != null ? props.text : pct(v))
        ),
        h("div", { className: "liv-bar", role: "img", "aria-label": props.label + " " + (props.text != null ? props.text : pct(v)) },
          h("i", { className: tone, style: { width: pct(v) } }),
          props.marker != null ? h("b", { style: { left: pct(props.marker) }, title: props.markerTitle || "基线" }) : null
        )
      );
    }

    function Segmented(props) {
      return h("div", { className: "liv-seg", role: "group", "aria-label": props.label },
        props.options.map(function (o) {
          var active = o.value === props.value;
          return h("button", {
            key: o.value, type: "button", "aria-pressed": active ? "true" : "false",
            onClick: function () { if (!active) props.onChange(o.value); },
          }, o.label);
        })
      );
    }

    function useAlive() {
      var ref = useRef(true);
      useEffect(function () { ref.current = true; return function () { ref.current = false; }; }, []);
      return ref;
    }

    // ── 主面板 ──────────────────────────────────────────────────────────────
    var BUILTIN_TABS = ["tide", "memory", "world", "proactive", "persona", "self", "plugins", "settings", "log"];
    var TAB_LABELS = { tide: "潮汐", memory: "记忆", world: "世界", proactive: "主动", persona: "人设", self: "自我", plugins: "插件", settings: "设置", log: "日志" };

    function BodyPanel(props) {
      var st = useState({ loading: true, data: null, error: "", tab: "tide" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = pickSessionId(props, props.useSessions);

      var load = useCallback(function () {
        if (!sessionId) { set(function (p) { return Object.assign({}, p, { loading: false, error: "当前没有会话" }); }); return; }
        getJson(API + "/state?sessionId=" + encodeURIComponent(sessionId)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { loading: false, error: "", data: r.body }); });
          } else {
            set(function (p) { return Object.assign({}, p, { loading: false, error: "活人接口不可用（检查 dsh-chaoxi 是否加载）" }); });
          }
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); var t = setInterval(load, 6000); return function () { clearInterval(t); }; }, [load]);

      function setMode(mode) {
        if (!sessionId) return;
        postJson(API + "/mode", { sessionId: sessionId, mode: mode }).then(load).catch(load);
      }
      function resetSession() {
        if (!sessionId) return;
        postJson(API + "/reset", { sessionId: sessionId }).then(load).catch(load);
      }

      var d = s.data;
      var tab = s.tab;
      var tabs = (d && Array.isArray(d.panels) && d.panels.length)
        ? d.panels.filter(function (p) { return p.visible !== false; }).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
        : BUILTIN_TABS.map(function (id, i) { return { id: id, label: TAB_LABELS[id], order: i }; });
      if (tabs.length && tabs.every(function (t) { return t.id !== tab; }) && tab.indexOf("plugin:") !== 0) tab = tabs[0].id;
      var mode = d ? (d.mode || d.defaultMode) : "daily";
      var body;
      if (tab === "memory") body = h(MemoryTab, { key: "memory", sessionId: sessionId, mode: mode });
      else if (tab === "world") body = h(WorldTab, { key: "world", sessionId: sessionId, mode: mode });
      else if (tab === "proactive") body = h(ProactiveTab, { key: "proactive", sessionId: sessionId });
      else if (tab === "persona") body = h(PersonaTab, { key: "persona" });
      else if (tab === "self") body = h(SelfTab, { key: "self", sessionId: sessionId });
      else if (tab === "plugins") body = h(PluginsTab, { key: "plugins" });
      else if (tab === "settings") body = h(SettingsTab, { key: "settings", sessionId: sessionId, onReset: resetSession, onReload: load });
      else if (tab === "log") body = h(LogTab, { key: "log" });
      else if (tab.indexOf("plugin:") === 0) body = h(PluginPage, { key: tab, panelId: tab, sessionId: sessionId });
      else body = h(TideTab, { key: "tide", sessionId: sessionId });

      var status = s.error ? s.error
        : d ? ("已连接，" + (sessionId ? "会话 " + sessionId.slice(0, 8) : "无会话") + "，第 " + (d.turn || 0) + " 轮")
        : (sessionId ? "连接中" : "当前没有会话");

      return h("div", { className: "liv-root", "data-living-panel": "1" },
        h("div", { className: "liv-head" },
          h("div", { className: "liv-headrow" },
            h("div", { className: "liv-logo" }, h(Icon)),
            h("div", { className: "liv-grow", style: { minWidth: 0 } },
              h("div", { className: "liv-title" }, LABEL_PANEL, h("span", { className: "liv-ver" }, "v" + ((d && d.version) || "0.4.1"))),
              h("div", { className: "liv-statusline", title: status },
                h("span", { className: "liv-dot" + (s.error ? " bad" : "") }),
                h("span", null, status)
              )
            ),
            h("div", { role: "group", "aria-label": "本会话模式" },
              h(Segmented, {
                label: "本会话模式",
                value: mode,
                options: [{ value: "daily", label: "日常" }, { value: "roleplay", label: "扮演" }, { value: "girlfriend", label: "女友" }],
                onChange: setMode,
              })
            ),
            h("button", { type: "button", className: "liv-ticon", title: "刷新", "aria-label": "刷新", onClick: load },
              h("svg", { width: 15, height: 15, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", "aria-hidden": "true" },
                h("path", { d: "M13.2 8a5.2 5.2 0 1 1-1.5-3.7" }), h("path", { d: "M13.4 2.6v2.6h-2.6" })
              )
            )
          ),
          h("div", { className: "liv-tabs", role: "tablist", "aria-label": "潮汐面板页签" },
            tabs.map(function (t) {
              return h("button", {
                key: t.id, type: "button", role: "tab", className: "liv-tab",
                "aria-selected": tab === t.id ? "true" : "false",
                onClick: function () { set(function (p) { return Object.assign({}, p, { tab: t.id }); }); },
              }, t.label);
            })
          )
        ),
        h("div", { className: "liv-body" },
          s.error && !d ? h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error) : null,
          d ? body : null
        )
      );
    }

    // ── 潮汐盘（核心交互可视化）────────────────────────────────────────────
    var AXES = [
      { key: "valence", label: "愉悦", layer: "mood", tone: "rose", val: function (d) { return clamp01((num(d.affect && d.affect.core && d.affect.core.valence) + 1) / 2); },
        base: function (d) { return clamp01((num(d.affect && d.affect.baseline && d.affect.baseline.valence) + 1) / 2); }, signed: true, hint: "心情好坏，来自事件与激素" },
      { key: "arousal", label: "唤醒", layer: "mood", tone: "rose", val: function (d) { return clamp01(d.affect && d.affect.core && d.affect.core.arousal); },
        base: function (d) { return clamp01(d.affect && d.affect.baseline && d.affect.baseline.arousal != null ? d.affect.baseline.arousal : 0.15); }, hint: "兴奋或紧张的激活程度" },
      { key: "control", label: "掌控", layer: "mood", tone: "rose", val: function (d) { return clamp01(d.affect && d.affect.core && d.affect.core.control, 0.5); },
        base: function (d) { return clamp01(d.affect && d.affect.baseline && d.affect.baseline.control != null ? d.affect.baseline.control : 0.5); }, hint: "觉得自己能接住局面的程度" },
      { key: "affection", label: "亲密", layer: "mood", tone: "rose", val: function (d) { return clamp01(d.affect && d.affect.dims && d.affect.dims.affection); },
        base: function (d) { return clamp01(d.affect && d.affect.baseline && d.affect.baseline.affection != null ? d.affect.baseline.affection : 0.3); }, hint: "想靠近、被安慰的倾向" },
      { key: "energy", label: "精力", layer: "body", tone: "teal", val: function (d) { return clamp01(num(d.physio && d.physio.needs && d.physio.needs.energy) / 100); },
        base: function () { return 0.65; }, hint: "体力余量，活动和熬夜会消耗" },
      { key: "sleepiness", label: "困意", layer: "body", tone: "indigo", val: function (d) { return clamp01(num(d.physio && d.physio.needs && d.physio.needs.sleepiness) / 100); },
        base: function () { return 0.3; }, hint: "越想睡的倾向，夜里会升高" },
      { key: "hunger", label: "饥饿", layer: "body", tone: "gold", val: function (d) { return clamp01(num(d.physio && d.physio.needs && d.physio.needs.hunger) / 100); },
        base: function () { return 0.2; }, hint: "胃里空的程度" },
      { key: "libido", label: "欲望", layer: "body", tone: "rose", val: function (d) { return clamp01(num(d.physio && d.physio.needs && d.physio.needs.libido) / 100); },
        base: function () { return 0.3; }, hint: "性欲水平，受周期与亲近影响" },
    ];
    var HORMONE_GROUP = {
      estradiol: "cycle", progesterone: "cycle", testosterone: "cycle", lh: "cycle", fsh: "cycle", prolactin: "cycle", prostaglandin: "cycle",
      cortisol: "stress", adrenaline: "stress",
      oxytocin: "mood", dopamine: "mood", serotonin: "mood", endorphin: "mood", melatonin: "mood",
      adenosine: "drive", ghrelin: "drive", leptin: "drive",
    };
    var GROUP_COLOR = { cycle: "var(--liv-rose)", stress: "var(--liv-gold)", mood: "var(--liv-teal)", drive: "var(--liv-indigo)" };
    var GROUP_ZH = { cycle: "周期", stress: "应激", mood: "情绪", drive: "代谢" };
    var LAYER_OPTIONS = [
      { value: "all", label: "全部" },
      { value: "mood", label: "情绪" },
      { value: "body", label: "身体" },
      { value: "hormone", label: "激素" },
    ];

    function TideViz(props) {
      var d = props.d || {};
      var st = useState({ layer: "all", sel: null });
      var ui = st[0], set = st[1];
      var layer = ui.layer, sel = ui.sel;

      var physio = d.physio || {};
      var affect = d.affect || {};
      var core = affect.core || {};
      var baseline = affect.baseline || {};
      var dims = affect.dims || {};
      var occ = affect.occ || {};
      var hormone = physio.hormones || {};
      var meta = d.hormoneMeta || {};
      var labels = meta.label || {};
      var half = meta.halfLifeMin || {};
      var cycle = physio.cycle || {};
      var curve = Array.isArray(affect.curve) ? affect.curve : [];
      // pushCurve 写入 { at, v, a }；兼容旧数据里的 valence 字段
      var curveVal = function (p) { return num(p && p.v != null ? p.v : (p && p.valence), 0); };

      var CX = 180, CY = 154, R = 88;
      function pt(i, r) {
        var a = (-90 + i * 45) * Math.PI / 180;
        return [CX + Math.cos(a) * r, CY + Math.sin(a) * r];
      }
      function poly(vals, rFn) {
        return vals.map(function (v, i) { var p = pt(i, rFn(v)); return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" ");
      }
      var curVals = AXES.map(function (a) { try { return a.val(d); } catch (e) { return 0; } });
      var baseVals = AXES.map(function (a) { try { return a.base(d); } catch (e) { return 0; } });
      var curPts = poly(curVals, function (v) { return Math.max(4, v * R); });
      var basePts = poly(baseVals, function (v) { return Math.max(4, v * R); });

      var hKeys = Object.keys(hormone);
      if (!hKeys.length) hKeys = Object.keys(HORMONE_GROUP);
      var colX0 = 14, colStep = Math.min(19, (332) / Math.max(1, hKeys.length));
      var colW = Math.max(6, colStep - 4);

      function toggle(next) {
        set(function (p) {
          var same = p.sel && next && p.sel.type === next.type && p.sel.key === next.key;
          return Object.assign({}, p, { sel: same ? null : next, pinned: !same });
        });
      }
      function hover(next) {
        set(function (p) { return p.pinned ? p : Object.assign({}, p, { sel: next }); });
      }
      function leave(next) {
        set(function (p) { return (!p.pinned && p.sel && p.sel.type === next.type && p.sel.key === next.key) ? Object.assign({}, p, { sel: null }) : p; });
      }
      function onKey(e, next) {
        if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") { e.preventDefault(); toggle(next); }
      }
      function axisActive(a) { return layer === "all" || (layer === "mood" && a.layer === "mood") || (layer === "body" && a.layer === "body"); }
      function hormActive() { return layer === "all" || layer === "hormone"; }

      // 明细区
      var detail;
      if (sel && sel.type === "axis") {
        var ax = AXES.filter(function (x) { return x.key === sel.key; })[0];
        if (ax) {
          var i = AXES.indexOf(ax);
          var v = curVals[i], b = baseVals[i];
          var rawVal = v * 100, baseRaw = b * 100;
          detail = h("div", { className: "liv-detail", "aria-live": "polite" },
            h("b", null, ax.label),
            h("span", { className: "v", style: { color: "var(--liv-" + (ax.tone === "teal" ? "teal" : ax.tone === "gold" ? "gold" : ax.tone === "indigo" ? "indigo" : "rose") + ")" } }, Math.round(rawVal) + "%"),
            h("span", { className: "liv-meta" }, "底色 " + Math.round(baseRaw) + "%，" + (rawVal - baseRaw >= 0 ? "高 " : "低 ") + Math.abs(Math.round(rawVal - baseRaw)) + " 点"),
            h("span", { className: "liv-sub", style: { flex: 1, minWidth: 120 } }, ax.hint),
            h("button", { type: "button", className: "liv-xlink", onClick: function () { set(function (p) { return Object.assign({}, p, { sel: null, pinned: false }); }); } }, "收起")
          );
        }
      } else if (sel && sel.type === "hormone") {
        var hk = sel.key;
        var g = HORMONE_GROUP[hk] || "mood";
        detail = h("div", { className: "liv-detail", "aria-live": "polite" },
          h("b", null, labels[hk] || hk),
          h("span", { className: "v", style: { color: GROUP_COLOR[g] } }, Math.round(clamp01(hormone[hk]) * 100) + "%"),
          h("span", { className: "liv-meta" }, GROUP_ZH[g] + (half[hk] ? "，半衰期 " + half[hk] + " 分钟" : "")),
          h("span", { className: "liv-sub", style: { flex: 1 } }, "0–1 模拟浓度，随周期与事件起落"),
          h("button", { type: "button", className: "liv-xlink", onClick: function () { set(function (p) { return Object.assign({}, p, { sel: null, pinned: false }); }); } }, "收起")
        );
      }
      if (!detail) {
        var ep = affect.episode || {};
        var padRaw = affect.pad;
      var pad = typeof padRaw === "string" ? padRaw : (padRaw && typeof padRaw === "object" ? (padRaw.label || ("愉悦 " + sign(padRaw.pleasure, 2) + " · 唤醒 " + sign(padRaw.arousal, 2) + " · 掌控 " + sign(padRaw.dominance, 2))) : String(padRaw || ""));
        var maskOn = ep.outer && ep.inner && ep.outer !== ep.inner;
        detail = h("div", { className: "liv-detail", "aria-live": "polite" },
          h("b", null, ep.label ? ep.label + (ep.intensity != null ? " " + Math.round(num(ep.intensity) * 100) + "%" : "") : "此刻"),
          maskOn ? h("span", { className: "liv-meta" }, "嘴上「" + ep.outer + "」，心里「" + ep.inner + "」") : null,
          pad ? h("span", { className: "liv-meta" }, pad) : null,
          h("span", { className: "liv-sub", style: { flex: 1, minWidth: 130 } }, "点或悬停图中节点看明细"),
          h("span", { className: "liv-meta" }, "OCC 合意 " + sign(occ.desirability, 1) + " 可嘉 " + sign(occ.praiseworthiness, 1) + " 吸引 " + sign(occ.appealingness, 1) + " 确定 " + sign(occ.certainty, 1))
        );
      }

      // 潮位曲线
      var curveLine = "";
      if (curve.length > 1) {
        var times = curve.map(function (p) { var t = p && p.at ? Date.parse(p.at) : NaN; return Number.isFinite(t) ? t : null; });
        var t0 = null, tLast = null;
        for (var ci = 0; ci < times.length; ci++) { if (times[ci] != null) { t0 = times[ci]; break; } }
        for (var cj = times.length - 1; cj >= 0; cj--) { if (times[cj] != null) { tLast = times[cj]; break; } }
        var span = t0 != null && tLast != null ? tLast - t0 : 0;
        var cv = curve.map(function (p, i) {
          var x = span > 0 && times[i] != null ? 18 + ((times[i] - t0) / span) * 324 : 18 + (i / (curve.length - 1)) * 324;
          var y = 394 - clamp01((curveVal(p) + 1) / 2) * 14;
          return x.toFixed(1) + "," + y.toFixed(1);
        }).join(" ");
        curveLine = cv;
      }
      var lastCurve = curve.length ? clamp01((curveVal(curve[curve.length - 1]) + 1) / 2) : 0.5;

      return h("figure", { className: "liv-viz", style: { margin: 0 } },
        h("div", { className: "liv-viz-top" },
          h("div", { className: "liv-layers", role: "group", "aria-label": "图层" },
            LAYER_OPTIONS.map(function (o) {
              return h("button", {
                key: o.value, type: "button", className: "liv-layer",
                "aria-pressed": layer === o.value ? "true" : "false",
                onClick: function () { set(function (p) { return Object.assign({}, p, { layer: o.value }); }); },
              }, o.label);
            })
          ),
          h("span", { className: "liv-meta" }, "实线=此刻，虚线=底色")
        ),
        h("svg", {
          className: "liv-svg", viewBox: "0 0 360 420", role: "group",
          "aria-label": "潮汐盘：八轴状态雷达、十七项激素柱与二十四小时情绪潮位",
        },
          h("title", null, "潮汐盘"),
          // 网格环
          [0.25, 0.5, 0.75, 1].map(function (k) {
            return h("circle", { key: "r" + k, cx: CX, cy: CY, r: R * k, fill: "none", stroke: "var(--dsw-alias-border-l2,#e5e5ea)", strokeWidth: k === 1 ? 1.2 : 0.8, opacity: k === 1 ? 0.9 : 0.65 });
          }),
          AXES.map(function (a, i) {
            var p = pt(i, R);
            var active = axisActive(a);
            return h("line", { key: "ax" + a.key, x1: CX, y1: CY, x2: p[0], y2: p[1], stroke: "var(--dsw-alias-border-l2,#e5e5ea)", strokeWidth: 0.8, opacity: active ? 0.8 : 0.3 });
          }),
          // 底色（虚线）
          h("polygon", { points: basePts, fill: "none", stroke: "var(--dsw-alias-label-tertiary,#8e8e93)", strokeWidth: 1.2, strokeDasharray: "4 4", opacity: layer === "hormone" ? 0.2 : 0.7 }),
          // 当前（实线填充）
          h("polygon", { points: curPts, fill: "rgba(47,158,143,.16)", stroke: "var(--liv-teal)", strokeWidth: 1.8, strokeLinejoin: "round", opacity: layer === "hormone" ? 0.25 : 1 }),
          // 轴顶点 + 标签热点
          AXES.map(function (a, i) {
            var pv = pt(i, Math.max(4, curVals[i] * R));
            var pl = pt(i, R + 19);
            var active = axisActive(a);
            var selected = sel && sel.type === "axis" && sel.key === a.key;
            var toneColor = a.tone === "rose" ? "var(--liv-rose)" : a.tone === "gold" ? "var(--liv-gold)" : a.tone === "indigo" ? "var(--liv-indigo)" : "var(--liv-teal)";
            return h("g", {
              key: "pt" + a.key, className: "hit", tabIndex: active ? 0 : -1, role: "button",
              "aria-label": a.label + " " + Math.round(curVals[i] * 100) + "%，底色 " + Math.round(baseVals[i] * 100) + "%",
              "aria-pressed": selected ? "true" : "false",
              style: { opacity: active ? 1 : 0.28, pointerEvents: active ? "auto" : "none" },
              onMouseEnter: function () { hover({ type: "axis", key: a.key }); },
              onMouseLeave: function () { leave({ type: "axis", key: a.key }); },
              onClick: function () { toggle({ type: "axis", key: a.key }); },
              onKeyDown: function (e) { onKey(e, { type: "axis", key: a.key }); },
            },
              h("circle", { cx: pv[0], cy: pv[1], r: 4.2, fill: toneColor, stroke: "var(--dsw-alias-bg-layer-1,#fff)", strokeWidth: 1.5 }),
              h("circle", { className: "ring", cx: pl[0], cy: pl[1], r: 17, fill: "transparent", stroke: selected ? toneColor : "transparent", strokeWidth: selected ? 1.5 : 0, opacity: 0.55 }),
              h("text", { x: pl[0], y: pl[1] - 2, textAnchor: "middle", dominantBaseline: "middle", fontSize: 11, fontWeight: selected ? 700 : 500, fill: active ? "var(--dsw-alias-label-primary,#1d1d1f)" : "var(--dsw-alias-label-tertiary,#636366)" }, a.label),
              h("text", { x: pl[0], y: pl[1] + 10, textAnchor: "middle", dominantBaseline: "middle", fontSize: 9.5, fill: "var(--dsw-alias-label-tertiary,#636366)" }, Math.round(curVals[i] * 100))
            );
          }),
          // 中心点
          h("circle", { cx: CX, cy: CY, r: 2.5, fill: "var(--dsw-alias-label-tertiary,#8e8e93)" }),
          // 分隔线
          h("line", { x1: 14, y1: 272, x2: 346, y2: 272, stroke: "var(--dsw-alias-border-l2,#e5e5ea)", strokeWidth: 1 }),
          h("text", { x: 14, y: 287, fontSize: 10.5, fill: "var(--dsw-alias-label-secondary,#515154)" }, "激素 17 项"),
          h("text", { x: 346, y: 287, fontSize: 10, textAnchor: "end", fill: "var(--dsw-alias-label-tertiary,#8e8e93)" }, layer === "hormone" ? "焦点：激素" : "按组着色"),
          // 激素柱
          h("g", { style: { opacity: hormActive() ? 1 : 0.3 } },
            hKeys.map(function (k, i) {
              var x = colX0 + i * colStep;
              var v = clamp01(hormone[k]);
              var gh = v * 42;
              var g = HORMONE_GROUP[k] || "mood";
              var selected = sel && sel.type === "hormone" && sel.key === k;
              return h("g", {
                key: "h" + k, className: "hit", tabIndex: hormActive() ? 0 : -1, role: "button",
                "aria-label": (labels[k] || k) + " " + Math.round(v * 100) + "%",
                "aria-pressed": selected ? "true" : "false",
                style: { pointerEvents: hormActive() ? "auto" : "none" },
                onMouseEnter: function () { hover({ type: "hormone", key: k }); },
                onMouseLeave: function () { leave({ type: "hormone", key: k }); },
                onClick: function () { toggle({ type: "hormone", key: k }); },
                onKeyDown: function (e) { onKey(e, { type: "hormone", key: k }); },
              },
                h("rect", { x: x, y: 318, width: colW, height: 44, rx: 3, fill: "var(--dsw-alias-bg-layer-2,#f2f2f7)" }),
                h("rect", { x: x, y: 362 - Math.max(2, gh), width: colW, height: Math.max(2, gh), rx: 3, fill: GROUP_COLOR[g], opacity: selected ? 1 : 0.78 }),
                h("rect", { className: "ring", x: x - 1.5, y: 316.5, width: colW + 3, height: 47, rx: 4, fill: "none", stroke: selected ? "var(--dsw-alias-label-primary,#1d1d1f)" : "transparent", strokeWidth: selected ? 1.2 : 0 })
              );
            })
          ),
          // 曲线标题与曲线
          h("text", { x: 14, y: 377, fontSize: 10.5, fill: "var(--dsw-alias-label-secondary,#515154)" }, "24 小时情绪潮位"),
          h("line", { x1: 18, y1: 394, x2: 342, y2: 394, stroke: "var(--dsw-alias-border-l2,#e5e5ea)", strokeWidth: 0.8, strokeDasharray: "3 4" }),
          curveLine
            ? h("polyline", { points: curveLine, fill: "none", stroke: "var(--liv-gold)", strokeWidth: 1.6, strokeLinejoin: "round", strokeLinecap: "round" })
            : h("text", { x: 180, y: 400, fontSize: 10, textAnchor: "middle", fill: "var(--dsw-alias-label-tertiary,#8e8e93)" }, "还没有足够的历史曲线"),
          curveLine
            ? h("circle", { cx: 342, cy: (394 - lastCurve * 14).toFixed(1), r: 3.4, fill: "var(--liv-gold)", stroke: "var(--dsw-alias-bg-layer-1,#fff)", strokeWidth: 1.2 })
            : null
        ),
        detail
      );
    }

    // ── 页签：潮汐 ──────────────────────────────────────────────────────────
    function TideTab(props) {
      var st = useState({ loading: true, error: "", d: null, evType: "被夸", evInt: 2, msg: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = props.sessionId;

      var load = useCallback(function () {
        if (!sessionId) { set(function (p) { return Object.assign({}, p, { loading: false, error: "当前没有会话" }); }); return; }
        getJson(API + "/physio?sessionId=" + encodeURIComponent(sessionId)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, error: "", d: r.body }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "潮汐数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); var t = setInterval(load, 6000); return function () { clearInterval(t); }; }, [load]);

      function recordEvent() {
        if (!sessionId) return;
        postJson(API + "/physio/event", { sessionId: sessionId, type: s.evType, intensity: Number(s.evInt) || 2 }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { msg: "已记下「" + s.evType + "」" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { error: "记录失败：" + errText(r), msg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      var d = s.d || {};
      var ph = d.physio || {};
      var af = d.affect || {};
      var ep = af.episode || {};
      var core = af.core || {};
      var base = af.baseline || {};
      var dims = af.dims || {};
      var needs = ph.needs || {};
      var vit = ph.vitals || {};
      var cyc = ph.cycle || {};
      var bv = d.behavior || {};
      var de = d.desire || {};
      var flux = Array.isArray(d.influences) ? d.influences : [];
      var events = Array.isArray(af.events) ? af.events : [];
      var reg = af.regulation || {};

      var customH = Array.isArray(d.customHormones) ? d.customHormones : [];
      var customBars = customH.map(function (c) {
        var id = c.id || c.key || c.name;
        var v = ph.hormones ? ph.hormones[id] : undefined;
        return h(Bar, { key: "ch:" + id, label: (c.name || id) + (c.zh ? " · " + c.zh : ""), value: v, tone: "gold", text: v == null ? "待下一轮初始化" : pct(v) + " · 半衰期 " + (c.halfLifeMin || c.halfLife || "?") + " 分" });
      });
      var facts = [
        { k: "周期", v: (cyc.phase && cyc.phase !== "none") ? ((PHASE_ZH[cyc.phase] || cyc.phase) + (cyc.day ? " 第" + cyc.day + "天" : "")) : "未启用" },
        { k: "体温", v: Math.round(num(vit.tempC, 36.5) * 10) / 10 + "℃" },
        { k: "心率", v: Math.round(num(vit.heartRate, 0)) + " 次/分" },
        { k: "安全感", v: Math.round(num(af.security, 50)) + " / 100" },
        { k: "回速", v: pct(bv.delay) + (bv.delay != null ? "" : " —") },
        { k: "话量", v: pct(bv.verbosity) },
      ];

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        h(TideViz, { d: d }),

        h("div", { className: "liv-facts" },
          facts.map(function (f) { return h("div", { key: f.k, className: "liv-fact" }, h("div", { className: "liv-fact-k" }, f.k), h("div", { className: "liv-fact-v" }, f.v)); })
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "此刻"), h("span", { className: "liv-meta" }, reg.active ? ("正在平复，至 " + hhmm(reg.until)) : (ep.label || "平静"))),
          d.tideLine ? h("div", { className: "liv-note", style: { color: "var(--dsw-alias-label-primary)", whiteSpace: "pre-wrap" } }, d.tideLine) : h("div", { className: "liv-note" }, "还没有潮汐行"),
          flux.length ? h("div", { className: "liv-chips" }, flux.map(function (x, i) { return h("span", { key: i, className: "liv-tag" }, String(x)); })) : null,
          h("div", { className: "liv-bars2" },
            h(Bar, { label: "掌控", value: core.control, marker: base.control, text: pct(core.control) }),
            h(Bar, { label: "唤醒", value: core.arousal, marker: base.arousal, text: pct(core.arousal), tone: "rose" }),
            h(Bar, { label: "黏人", value: bv.cling, tone: "gold", text: pct(bv.cling) }),
            h(Bar, { label: "想找他", value: bv.urge, tone: "gold", text: pct(bv.urge) })
          )
        ),

        h("details", { className: "liv-details" },
          h("summary", null, "九维情绪、需求与三轴"),
          h("div", { style: { paddingTop: 8, display: "flex", flexDirection: "column", gap: 10 } },
            h("div", { className: "liv-bars2" },
              Object.keys(DIM_ZH).map(function (k) { return h(Bar, { key: k, label: DIM_ZH[k], value: dims[k], tone: "rose", text: pct(dims[k]) }); })
            ),
            h("div", { className: "liv-bars2" },
              ["energy", "sleepiness", "sleepDebt", "hunger", "thirst", "fatigue", "pain", "libido", "sensitivity"].map(function (k) {
                var zh = { energy: "精力", sleepiness: "困意", sleepDebt: "睡眠债", hunger: "饥饿", thirst: "口渴", fatigue: "疲劳", pain: "疼痛", libido: "性欲", sensitivity: "敏感度" }[k];
                var isDebt = k === "sleepDebt";
                return h(Bar, { key: k, label: zh, value: isDebt ? num(needs[k]) / 6 : num(needs[k]) / 100, tone: "teal", text: isDebt ? (num(needs[k]).toFixed(1) + " 小时") : (Math.round(num(needs[k])) + "/100") });
              })
            ),
            de && de.axes ? h("div", null,
              h("div", { className: "liv-sec-h", style: { paddingBottom: 4 } },
                h("span", { className: "liv-k" }, "需求三轴"),
                h("span", { className: "liv-meta" }, de.want ? ("想要：" + (de.reason || "") + "，强度 " + num(de.intensity).toFixed(2)) : "暂无强需求")
              ),
              h("div", { className: "liv-bars2" },
                h(Bar, { label: "回应欲", value: num(de.axes.respond) / 100, tone: "indigo", text: Math.round(num(de.axes.respond)) + "/100" }),
                h(Bar, { label: "探索欲", value: num(de.axes.explore) / 100, tone: "indigo", text: Math.round(num(de.axes.explore)) + "/100" }),
                h(Bar, { label: "被需要", value: num(de.axes.needed) / 100, tone: "indigo", text: Math.round(num(de.axes.needed)) + "/100" })
              )
            ) : null
          )
        ),

        customH.length ? h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "自定义激素"), h("span", { className: "liv-meta" }, customH.length + " / 12 · 在设置里增删")),
          h("div", { className: "liv-bars2" }, customBars)
        ) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "最近事件"), h("span", { className: "liv-meta" }, events.length + " 条")),
          events.length ? h("div", { className: "liv-chips" },
            events.slice().reverse().map(function (e, i) {
              return h("span", { key: i, className: "liv-tag", title: dateStr(e.at) }, hhmm(e.at) + " " + (e.type || "") + " ×" + (e.intensity || 1));
            })
          ) : h("div", { className: "liv-note" }, "还没有事件"),
          h("div", { className: "liv-inline" },
            h("label", { className: "liv-field", style: { flex: "0 1 120px" } },
              h("span", null, "记一次事件"),
              h("select", { className: "liv-select", value: s.evType, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { evType: v, msg: "" }); }); } },
                ["被夸", "安慰", "亲近", "开心", "感谢", "想念", "被批评", "被冷落", "争吵", "性高潮", "运动", "休息", "饿了", "渴了", "痛"].map(function (t) { return h("option", { key: t, value: t }, t); })
              )
            ),
            h("label", { className: "liv-field", style: { width: 62 } },
              h("span", null, "强度 1–5"),
              h("input", { className: "liv-input", type: "number", min: 1, max: 5, value: s.evInt, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { evInt: v, msg: "" }); }); } })
            ),
            h("button", { type: "button", className: "liv-btn", style: { alignSelf: "flex-end" }, onClick: recordEvent }, "记录"),
            s.msg ? h("span", { className: "liv-ok", style: { alignSelf: "flex-end", paddingBottom: 6 } }, s.msg) : null
          )
        ),

        d.thinkingPreview ? h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "上一轮内心")),
          h("div", { className: "liv-note", style: { whiteSpace: "pre-wrap" } }, d.thinkingPreview)
        ) : null
      );
    }

// ── 页签：记忆（v0.4 双域自研：角色域 + 工作域、会话档位、prime-memory 一次性导入）──
    var MEMORY_MODE_LABELS = { auto: "自动", work: "偏工作", character: "偏角色", off: "关闭" };
    var MEMORY_MODE_HINTS = {
      auto: "自动：角色域与工作域都参与检索，工作域按配置可关",
      work: "偏工作：自动抽取工作记录，检索同时带角色与工作",
      character: "偏角色：只注入角色记忆，工作记录仍保留但不注入",
      off: "关闭：本轮不注入任何记忆，暗涌与自动落盘停用",
    };
    var SOURCE_LABELS = { user_said: "你说的", assistant_said: "她说的", imported: "prime 导入", world: "她的世界", system: "系统" };

    function MemoryTab(props) {
      var st = useState({
        loading: true, error: "", d: null, text: "", kind: "claim", important: false, msg: "",
        ptext: "", pby: "user", pdue: "",
        sub: "character", workType: "all", wtext: "", wtype: "fact", wscene: "", wimportant: false,
        impBusy: false, impRes: null,
      });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = props.sessionId;

      var load = useCallback(function () {
        if (!sessionId) { set(function (p) { return Object.assign({}, p, { loading: false, error: "当前没有会话" }); }); return; }
        getJson(API + "/memory?sessionId=" + encodeURIComponent(sessionId)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, error: "", d: r.body }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "记忆数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); }, [load]);

      function post(path, body, ok, after) {
        postJson(API + path, Object.assign({ sessionId: sessionId }, body)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { if (after) after(r.body); else set(function (p) { return Object.assign({}, p, { msg: ok, error: "" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { error: "操作失败：" + errText(r), msg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误", msg: "" }); }); });
      }
      function addMemory() {
        var text = String(s.text || "").trim();
        if (!text) return;
        post("/memory/add", { text: text, kind: s.kind, important: !!s.important }, "已记住", function () { set(function (p) { return Object.assign({}, p, { text: "", msg: "已记住", error: "" }); }); load(); });
      }
      function addWork() {
        var text = String(s.wtext || "").trim();
        if (!text) return;
        post("/memory/add", { scope: "work", text: text, type: s.wtype, scene: String(s.wscene || "").trim(), important: !!s.wimportant }, "已记进工作记忆", function () { set(function (p) { return Object.assign({}, p, { wtext: "", wscene: "", wimportant: false, msg: "已记进工作记忆", error: "" }); }); load(); });
      }
      function importPrime() {
        if (s.impBusy) return;
        set(function (p) { return Object.assign({}, p, { impBusy: true, impRes: null, msg: "", error: "" }); });
        postJson(API + "/memory/import-prime", { sessionId: sessionId }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { impBusy: false, impRes: r.body, msg: "已导入 prime-memory：" + (r.body.imported || 0) + " 条新增，读取 " + (r.body.files || 0) + " 个文件", error: "" }); });
            load();
          } else set(function (p) { return Object.assign({}, p, { impBusy: false, error: "导入失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { impBusy: false, error: "导入失败：网络错误" }); }); });
      }
      function setMemMode(m) {
        post("/memory/mode", { mode: m }, "记忆档位：" + (MEMORY_MODE_LABELS[m] || m));
      }
      function addPromise() {
        var text = String(s.ptext || "").trim();
        if (!text) return;
        var body = { text: text, by: s.pby };
        if (s.pdue) body.dueAt = new Date(s.pdue + "T23:59:00").toISOString();
        post("/promises/add", body, "已记下约定", function () { set(function (p) { return Object.assign({}, p, { ptext: "", pdue: "", msg: "已记下约定", error: "" }); }); load(); });
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      var d = s.d || {};
      var mem = d.memory || {};
      var work = d.work || {};
      var wsum = work.summary || {};
      var workTypes = d.workTypes || {};
      var claims = mem.claims || [];
      var episodes = mem.episodes || [];
      var archive = mem.archive || d.archive || [];
      var stats = mem.stats || {};
      var wclaims = work.claims || [];
      var wstats = work.stats || {};
      var memoryMode = d.memoryMode || "auto";
      var traits = d.traits || {};
      var candidates = traits.candidates || [];
      var evidences = traits.evidences || [];
      var liveEvidences = evidences.filter(function (t) { return t.state !== "retired"; });
      var promises = d.promises || [];
      var topics = d.topics || [];
      var ledger = d.ledger || {};
      var empathy = d.empathy || [];
      var activeW = wclaims.filter(function (x) { return !x.supersededBy; });
      var filteredW = s.workType === "all" ? activeW : activeW.filter(function (x) { return (x.category || x.type || "fact") === s.workType; });
      var scenesText = Object.keys(wsum.scenes || {}).map(function (k) { return k + " " + wsum.scenes[k]; }).join(" · ");

      function rowItem(x, kind) {
        return h("div", { key: (x.id || kind) + ":" + String(x.text || "").slice(0, 8), className: "liv-item" },
          h("div", { className: "txt" },
            (x.important ? "★ " : "") + (x.text || ""),
            h("div", { className: "liv-meta" }, [x.predicate || x.kind || kind, x.confidence != null ? "置信 " + num(x.confidence).toFixed(2) : "", x.mentions ? "提到 " + x.mentions + " 次" : ""].filter(Boolean).join("，"))
          ),
          h("button", { type: "button", className: "liv-btn sm ghost danger", onClick: function () { post("/memory/forget", { id: x.id }, "已遗忘"); } }, "遗忘")
        );
      }
      function workItem(x) {
        var cat = x.category || x.type || "fact";
        var src = x.source || "";
        return h("div", { key: x.id || String(x.text || "").slice(0, 8), className: "liv-item" },
          h("div", { className: "txt" },
            h("div", null, (x.important ? "★ " : "") + (x.text || "")),
            h("div", { className: "liv-inline", style: { marginTop: 3, gap: 4 } },
              h("span", { className: "liv-tag teal" }, workTypes[cat] || cat),
              x.scene ? h("span", { className: "liv-tag" }, "场景 " + x.scene) : null,
              src ? h("span", { className: "liv-tag" + (src === "imported" ? " warn" : "") }, SOURCE_LABELS[src] || src) : null,
              x.mentions ? h("span", { className: "liv-meta" }, "×" + x.mentions) : null
            )
          ),
          h("button", { type: "button", className: "liv-btn sm ghost danger", onClick: function () { post("/memory/forget", { id: x.id, scope: "work" }, "已从工作记忆移除"); } }, "移除")
        );
      }

      var sub = s.sub;
      var subNav = h("div", { className: "liv-inline", style: { justifyContent: "space-between" } },
        h(Segmented, {
          label: "记忆子页", value: sub,
          options: [{ value: "character", label: "角色 " + (claims.length + episodes.length) }, { value: "work", label: "工作 " + activeW.length }, { value: "relation", label: "关系" }],
          onChange: function (v) { set(function (p) { return Object.assign({}, p, { sub: v }); }); },
        }),
        h("span", { className: "liv-meta" }, "角色归档 " + archive.length + "，工作归档 " + (work.archive || []).length)
      );

      var characterPanel = h("div", { className: "liv-stack" },
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t" }, "角色记忆"),
            h("span", { className: "liv-meta" }, "陈述 " + claims.length + "，经历 " + episodes.length + "，命中 " + (stats.hits || 0) + "（注入 " + (stats.injected || 0) + "）")
          ),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 160px" }, placeholder: "让她记住一件事", "aria-label": "记忆内容", value: s.text, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { text: v, msg: "" }); }); } }),
            h("select", { className: "liv-select", style: { width: 84 }, "aria-label": "类型", value: s.kind, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { kind: v }); }); } },
              h("option", { value: "claim" }, "陈述"), h("option", { value: "episode" }, "经历")
            ),
            h("label", { className: "liv-check" }, h("input", { type: "checkbox", checked: !!s.important, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { important: v }); }); } }), "重要"),
            h("button", { type: "button", className: "liv-btn primary", onClick: addMemory }, "记住")
          ),
          claims.length ? h("div", { className: "liv-list" }, claims.slice().reverse().map(function (x) { return rowItem(x, "claim"); })) : h("div", { className: "liv-note" }, "暂无陈述"),
          episodes.length ? h("details", { className: "liv-details" },
            h("summary", null, "经历 " + episodes.length),
            h("div", { className: "liv-list", style: { paddingTop: 6 } }, episodes.slice().reverse().map(function (x) { return rowItem(x, "episode"); }))
          ) : null,
          archive.length ? h("details", { className: "liv-details" },
            h("summary", null, "归档 " + archive.length),
            h("div", { className: "liv-list", style: { paddingTop: 6 } }, archive.slice(-10).reverse().map(function (x, i) { return h("div", { key: "a" + i, className: "liv-note" }, (x.text || "") + (x.archivedAt ? "（" + String(x.archivedAt).slice(0, 10) + " 归档）" : "")); }))
          ) : null
        )
      );

      var workPanel = h("div", { className: "liv-stack" },
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t" }, "工作记忆"),
            h("span", { className: "liv-meta" }, "有效 " + (wsum.total != null ? wsum.total : activeW.length) + "，经历 " + (wsum.episodes || 0) + "，命中 " + (wstats.hits || 0) + "（注入 " + (wstats.injected || 0) + "）")
          ),
          h("div", { className: "liv-note" }, "这是她与你在项目里的共同工作记忆：决定、任务、交付物、项目、偏好与约束。全局共享，不跟随单个会话。"),
          (scenesText || (wsum.recent || []).length) ? h("div", { className: "liv-inline", style: { gap: 6 } },
            scenesText ? h("span", { className: "liv-tag" }, "场景 " + scenesText) : null,
            (wsum.recent || []).slice(0, 3).map(function (r, i) { return h("span", { key: i, className: "liv-meta" }, hhmm(r.at)); })
          ) : null,
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn", disabled: s.impBusy, onClick: importPrime }, s.impBusy ? "导入中…" : "导入 prime-memory"),
            h("span", { className: "liv-meta" }, "只读取 ~/.dsh/memory/records/*.jsonl，按 id / 文本合并，不改动源文件")
          ),
          s.impRes ? h("div", { className: "liv-note", style: { wordBreak: "break-all" } },
            "源目录 " + (s.impRes.dir || "") + "；文件 " + (s.impRes.files || 0) + "，记录 " + (s.impRes.records || 0) + "，新增 " + (s.impRes.imported || 0) + "，跳过 " + (s.impRes.skipped || 0),
            (s.impRes.perFile || []).slice(0, 6).map(function (f, i) { return h("div", { key: i }, "· " + f.file + "：" + (f.error ? ("错误 " + f.error) : ("记录 " + f.records + "，新增 " + f.imported + "，合并 " + (f.merged || 0)))); })
          ) : null
        ),
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "记一条工作记忆"), h("span", { className: "liv-meta" }, "类别 · 场景 · 重要")),
          h("textarea", { className: "liv-area", placeholder: "例如：决定把摘要链路改成纯本地差分，不调用模型", "aria-label": "工作记忆内容", value: s.wtext, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { wtext: v, msg: "" }); }); } }),
          h("div", { className: "liv-inline" },
            h("select", { className: "liv-select", style: { width: 104 }, "aria-label": "工作记忆类别", value: s.wtype, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { wtype: v }); }); } },
              Object.keys(workTypes).map(function (k) { return h("option", { key: k, value: k }, workTypes[k]); })
            ),
            h("input", { className: "liv-input", style: { flex: "1 1 110px" }, placeholder: "场景（如 dsh-chaoxi）", "aria-label": "工作记忆场景", value: s.wscene, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { wscene: v }); }); } }),
            h("label", { className: "liv-check" }, h("input", { type: "checkbox", checked: !!s.wimportant, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { wimportant: v }); }); } }), "重要"),
            h("button", { type: "button", className: "liv-btn primary", onClick: addWork }, "写入")
          )
        ),
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "工作条目"), h("span", { className: "liv-meta" }, filteredW.length + " / " + activeW.length)),
          h("div", { className: "liv-chips", role: "group", "aria-label": "按类别筛选" },
            h("button", { type: "button", className: "liv-chip", "aria-pressed": s.workType === "all" ? "true" : "false", onClick: function () { set(function (p) { return Object.assign({}, p, { workType: "all" }); }); } }, "全部 " + activeW.length),
            Object.keys(workTypes).map(function (k) {
              var n = activeW.filter(function (x) { return (x.category || x.type || "fact") === k; }).length;
              return h("button", { key: k, type: "button", className: "liv-chip", "aria-pressed": s.workType === k ? "true" : "false", onClick: function () { set(function (p) { return Object.assign({}, p, { workType: k }); }); } }, workTypes[k] + " " + n);
            })
          ),
          filteredW.length ? h("div", { className: "liv-list" }, filteredW.slice().reverse().map(workItem)) : h("div", { className: "liv-note" }, activeW.length ? "这个类别下还没有记录" : "还没有工作记忆，手动写一条，或在对话里直接说决定/任务，或者导入 prime-memory")
        )
      );

      var relationPanel = h("div", { className: "liv-stack" },
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t" }, "性格证据"),
            h("span", { className: "liv-meta" }, "候选 " + candidates.length + "，已记录 " + liveEvidences.length)
          ),
          candidates.length ? h("div", { className: "liv-list" }, candidates.map(function (t, i) {
            return h("div", { key: i, className: "liv-item" },
              h("div", { className: "txt" },
                h("div", null, (t.label || t.key || "特征") + (t.conflictWith ? "（与 " + t.conflictWith + " 冲突）" : "")),
                h("div", { className: "liv-meta" }, (t.quote || t.text || "") + "，出现 " + (t.hits || 0) + " 次，权重 " + num(t.weight != null ? t.weight : t.confidence).toFixed(2))
              ),
              h("button", { type: "button", className: "liv-btn sm", onClick: function () { post("/traits/confirm", { key: t.key || t.id }, "已确认"); } }, "确认"),
              h("button", { type: "button", className: "liv-btn sm ghost", onClick: function () { post("/traits/refute", { key: t.key || t.id, reason: "手动驳回" }, "已驳回"); } }, "驳回")
            );
          })) : h("div", { className: "liv-note" }, "同一偏好或边界出现 3 次后会成为候选；对话中命中记忆也会记作一条证据"),
          liveEvidences.length ? h("div", { className: "liv-list" }, liveEvidences.slice(0, 12).map(function (t, i) {
            return h("div", { key: "ev" + i, className: "liv-item" },
              h("div", { className: "txt" }, (t.label || t.key || "") + (t.conflictWith ? "（冲突：" + t.conflictWith + "）" : ""), h("div", { className: "liv-meta" }, t.quote || t.text || "")),
              h("span", { className: "liv-tag" + (t.state === "durable" ? " ok" : "") }, (t.state === "durable" ? "已确认 " : "观察中 ") + num(t.confidence != null ? t.confidence : (t.weight || 0)).toFixed(2))
            );
          })) : null
        ),
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "约定"), h("span", { className: "liv-meta" }, promises.length + " 条 · 她答应的会自动抽取")),
          promises.length ? h("div", { className: "liv-list" }, promises.slice().reverse().map(function (p, i) {
            var stTag = p.status === "kept" ? h("span", { className: "liv-tag ok" }, "已做到") : p.status === "broken" ? h("span", { className: "liv-tag err" }, "没做到") : p.status === "dropped" ? h("span", { className: "liv-tag" }, "已放下") : (p.overdue ? h("span", { className: "liv-tag warn" }, "已逾期") : h("span", { className: "liv-tag" }, "进行中"));
            return h("div", { key: p.id || i, className: "liv-item" },
              h("div", { className: "txt" },
                (p.by === "her" ? "她答应：" : "你答应：") + (p.text || ""),
                h("div", { className: "liv-meta" }, (p.dueAt ? "截止 " + dateStr(p.dueAt) : "无截止")),
                p.status === "open" ? h("div", { className: "liv-inline", style: { marginTop: 4 } },
                  h("button", { type: "button", className: "liv-btn sm", onClick: function () { post("/promises/close", { id: p.id, status: "kept" }, "已标记做到"); } }, "做到"),
                  h("button", { type: "button", className: "liv-btn sm ghost", onClick: function () { post("/promises/close", { id: p.id, status: "broken" }, "已标记没做到"); } }, "没做到"),
                  h("button", { type: "button", className: "liv-btn sm ghost", onClick: function () { post("/promises/close", { id: p.id, status: "dropped" }, "已放下"); } }, "放下")
                ) : null
              ),
              stTag
            );
          })) : h("div", { className: "liv-note" }, "暂无约定"),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 150px" }, placeholder: "新约定内容", "aria-label": "约定内容", value: s.ptext, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { ptext: v, msg: "" }); }); } }),
            h("select", { className: "liv-select", style: { width: 78 }, "aria-label": "谁答应", value: s.pby, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { pby: v }); }); } },
              h("option", { value: "user" }, "你"), h("option", { value: "her" }, "她")
            ),
            h("input", { className: "liv-input", type: "date", style: { width: 128 }, "aria-label": "截止日期", value: s.pdue, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { pdue: v }); }); } }),
            h("button", { type: "button", className: "liv-btn", onClick: addPromise }, "添加")
          )
        ),
        h("details", { className: "liv-details" },
          h("summary", null, "话题、关系账本、共情与归档"),
          h("div", { style: { paddingTop: 8, display: "flex", flexDirection: "column", gap: 8 } },
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-k" }, "没说完的话题"), h("span", { className: "liv-meta" }, topics.length + " 条")),
            topics.length ? topics.slice(-8).reverse().map(function (t, i) { return h("div", { key: i, className: "liv-item" }, h("div", { className: "txt" }, t.text || ""), h("span", { className: "liv-tag" }, t.status || "open")); }) : h("div", { className: "liv-note" }, "暂无"),
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-k" }, "关系账本"), h("span", { className: "liv-meta" }, "期待 " + ((ledger.expectations || []).length) + "，惦记 " + ((ledger.threads || []).length) + "，疙瘩 " + ((ledger.grievances || []).length))),
            (ledger.threads || []).filter(function (x) { return x.status === "open"; }).map(function (x, i) { return h("div", { key: "t" + i, className: "liv-note" }, "惦记：" + x.word + "（" + String(x.text || "").slice(0, 24) + "）"); }),
            (ledger.grievances || []).filter(function (x) { return x.status === "open"; }).map(function (x, i) { return h("div", { key: "g" + i, className: "liv-note" }, "疙瘩：" + x.reason + "（" + String(x.text || "").slice(0, 24) + "）"); }),
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-k" }, "共情事件"), h("span", { className: "liv-meta" }, empathy.length + " 条")),
            empathy.length ? empathy.slice(-6).reverse().map(function (e, i) {
              var outZh = e.status === "open" ? "进行中" : (e.outcome === "hit" ? "有帮助" : e.outcome === "not_helped" ? "没帮上" : e.outcome === "unfilled" ? "没被接住" : (e.outcome || "已结束"));
              var dv = e.valenceDelta != null ? ((e.valenceDelta > 0 ? "+" : "") + num(e.valenceDelta).toFixed(2)) : "";
              return h("div", { key: "e" + i, className: "liv-item" }, h("div", { className: "txt" }, (e.cue || "") + "：" + (e.strategy || ""), dv ? h("span", { className: "liv-meta" }, "  情绪 " + dv) : null), h("span", { className: "liv-tag" + (e.outcome === "hit" ? " ok" : e.outcome === "not_helped" || e.outcome === "unfilled" ? " warn" : "") }, outZh));
            }) : h("div", { className: "liv-note" }, "暂无")
          )
        )
      );

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        s.msg ? h("div", { className: "liv-ok" }, s.msg) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "统一记忆"), h("span", { className: "liv-meta" }, "自研双域 · 角色与工作分开存、一起检索")),
          h("div", { className: "liv-pulse" },
            h("div", { className: "liv-stat" }, h("div", { className: "liv-stat-k" }, "角色记忆"), h("div", { className: "liv-stat-v" }, claims.length + episodes.length), h("div", { className: "liv-meta" }, "陈述 " + claims.length + " · 经历 " + episodes.length)),
            h("div", { className: "liv-stat gold" }, h("div", { className: "liv-stat-k" }, "工作记忆"), h("div", { className: "liv-stat-v" }, activeW.length), h("div", { className: "liv-meta" }, "命中 " + (wstats.hits || 0) + " · 注入 " + (wstats.injected || 0))),
            h("div", { className: "liv-stat rose" }, h("div", { className: "liv-stat-k" }, "本会话命中"), h("div", { className: "liv-stat-v" }, stats.hits || 0), h("div", { className: "liv-meta" }, "注入 " + (stats.injected || 0) + " 次"))
          ),
          h("div", { className: "liv-sec-h", style: { marginTop: 4 } },
            h("span", { className: "liv-k" }, "会话记忆档位"),
            h("div", { role: "group", "aria-label": "会话记忆档位" },
              h(Segmented, {
                label: "会话记忆档位", value: memoryMode,
                options: [{ value: "auto", label: "自动" }, { value: "work", label: "偏工作" }, { value: "character", label: "偏角色" }, { value: "off", label: "关闭" }],
                onChange: setMemMode,
              })
            )
          ),
          h("div", { className: "liv-meta" }, MEMORY_MODE_HINTS[memoryMode] || MEMORY_MODE_HINTS.auto)
        ),

        subNav,
        sub === "character" ? characterPanel : (sub === "work" ? workPanel : relationPanel)
      );
    }

    // ── 页签：世界（v0.4 她自己的日子）────────────────────────────────────
    function parseLines(text) {
      return String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    }
    function WorldTab(props) {
      var st = useState({ loading: true, error: "", d: null, msg: "", setting: "", places: "", people: "", arcs: "", busy: false });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = props.sessionId;

      function fill(world) {
        var wv = (world && world.worldview) || {};
        return {
          setting: wv.setting || "",
          places: (wv.places || []).map(function (p) { return p.name + (p.note ? " | " + p.note : ""); }).join("\n"),
          people: (wv.people || []).map(function (p) { return p.name + (p.role ? " | " + p.role : "") + (p.note ? " | " + p.note : ""); }).join("\n"),
          arcs: (wv.arcs || []).map(function (a) { return a.title + (a.status ? " | " + a.status : "") + (a.note ? " | " + a.note : ""); }).join("\n"),
        };
      }
      var load = useCallback(function () {
        getJson(API + "/world" + (sessionId ? "?sessionId=" + encodeURIComponent(sessionId) : "")).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var f = fill(r.body.world);
            set(function (p) { return Object.assign({}, p, { loading: false, error: "", d: r.body, setting: f.setting, places: f.places, people: f.people, arcs: f.arcs }); });
          } else set(function (p) { return Object.assign({}, p, { loading: false, error: "世界数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); }, [load]);

      function save() {
        if (s.busy) return;
        var places = parseLines(s.places).map(function (l) { var a = l.split("|"); return { name: (a[0] || "").trim(), note: (a[1] || "").trim() }; }).filter(function (x) { return x.name; });
        var people = parseLines(s.people).map(function (l) { var a = l.split("|"); return { name: (a[0] || "").trim(), role: (a[1] || "").trim(), note: (a.slice(2).join("|") || "").trim() }; }).filter(function (x) { return x.name; });
        var arcs = parseLines(s.arcs).map(function (l) { var a = l.split("|"); var stt = (a[1] || "open").trim(); return { title: (a[0] || "").trim(), status: ["open", "done", "paused"].indexOf(stt) >= 0 ? stt : "open", note: (a.slice(2).join("|") || "").trim() }; }).filter(function (x) { return x.title; });
        set(function (p) { return Object.assign({}, p, { busy: true, msg: "", error: "" }); });
        postJson(API + "/world", { sessionId: sessionId || undefined, worldview: { setting: s.setting || "", places: places, people: people, arcs: arcs } }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var f = fill(r.body.world);
            set(function (p) { return Object.assign({}, p, { busy: false, d: Object.assign({}, p.d, { world: r.body.world, today: r.body.today || [], recent: r.body.recent || [] }), setting: f.setting, places: f.places, people: f.people, arcs: f.arcs, msg: "世界观已保存" }); });
          } else set(function (p) { return Object.assign({}, p, { busy: false, error: "保存失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { busy: false, error: "保存失败：网络错误" }); }); });
      }
      function tick() {
        if (s.busy) return;
        set(function (p) { return Object.assign({}, p, { busy: true, msg: "", error: "" }); });
        postJson(API + "/world/tick", { sessionId: sessionId || undefined }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { busy: false, d: Object.assign({}, p.d, { world: r.body.world, today: r.body.today || [], recent: r.body.recent || [] }), msg: "推进完成：新增 " + ((r.body.added || []).length) + " 条" }); });
          } else set(function (p) { return Object.assign({}, p, { busy: false, error: "推进失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { busy: false, error: "推进失败：网络错误" }); }); });
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      var d = s.d || {};
      var world = d.world || {};
      var wv = world.worldview || {};
      var journal = world.journal || [];
      var today = d.today || [];
      var recent = (d.recent || []).filter(function (day) { return !today.length || day.date !== today[0].date; });
      var gf = props.mode === "girlfriend";
      var openArcs = (wv.arcs || []).filter(function (a) { return a.status === "open"; }).length;

      function eventRow(e, showDay) {
        return h("div", { key: e.id || (e.date + e.slot), className: "liv-world-item" },
          h("span", { className: "liv-world-time" }, (showDay ? String(e.date || "").slice(5) + " " : "") + (e.slot || "")),
          h("div", { className: "liv-world-txt" }, e.text || "")
        );
      }

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        s.msg ? h("div", { className: "liv-ok" }, s.msg) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t" }, "她的世界"),
            h("span", { className: "liv-tag" + (gf ? " ok" : "") }, gf ? "女友模式：注入并写入记忆" : "仅女友模式生效")
          ),
          h("div", { className: "liv-pulse" },
            h("div", { className: "liv-stat" }, h("div", { className: "liv-stat-k" }, "今日"), h("div", { className: "liv-stat-v" }, today.length), h("div", { className: "liv-meta" }, "生活片段")),
            h("div", { className: "liv-stat gold" }, h("div", { className: "liv-stat-k" }, "地点 / 人物"), h("div", { className: "liv-stat-v" }, ((wv.places || []).length) + " / " + ((wv.people || []).length)), h("div", { className: "liv-meta" }, "进行中故事 " + openArcs)),
            h("div", { className: "liv-stat rose" }, h("div", { className: "liv-stat-k" }, "手账"), h("div", { className: "liv-stat-v" }, journal.length), h("div", { className: "liv-meta" }, "最多留 160 条"))
          ),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", disabled: s.busy, onClick: tick }, s.busy ? "处理中…" : "推进到现在"),
            h("span", { className: "liv-meta" }, "按 07:40 / 09:00 / 12:10 / 15:30 / 19:00 / 22:30 六个时段幂等补事件")
          )
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "今天"), h("span", { className: "liv-meta" }, today.length + " 条")),
          today.length ? today.map(function (e) { return eventRow(e, false); }) : h("div", { className: "liv-note" }, "今天还没有片段，点「推进到现在」补上，或等到下一个时段")
        ),

        recent.length ? h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "前两天"), h("span", { className: "liv-meta" }, recent.length + " 天")),
          recent.map(function (day) {
            return h("details", { key: day.date, className: "liv-details" },
              h("summary", null, day.date + " · " + (day.events || []).length + " 条"),
              h("div", { style: { paddingTop: 4 } }, (day.events || []).map(function (e) { return eventRow(e, false); }))
            );
          })
        ) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "世界观"), h("span", { className: "liv-meta" }, "每行一条，用 | 分隔字段")),
          h("label", { className: "liv-field" }, h("span", null, "设定"),
            h("textarea", { className: "liv-area tall", placeholder: "她住在哪、过着什么样的日子、在忙什么", "aria-label": "世界观设定", value: s.setting, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { setting: v, msg: "" }); }); } })
          ),
          h("label", { className: "liv-field" }, h("span", null, "常去的地方（名字 | 备注）"),
            h("textarea", { className: "liv-area", placeholder: "街角咖啡馆 | 靠窗的位置", "aria-label": "常去的地方", value: s.places, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { places: v, msg: "" }); }); } })
          ),
          h("label", { className: "liv-field" }, h("span", null, "身边的人（名字 | 身份 | 备注）"),
            h("textarea", { className: "liv-area", placeholder: "阿澄 | 合租室友 | 做甜点的", "aria-label": "身边的人", value: s.people, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { people: v, msg: "" }); }); } })
          ),
          h("label", { className: "liv-field" }, h("span", null, "手头的故事线（标题 | open/done/paused | 备注）"),
            h("textarea", { className: "liv-area", placeholder: "把旧工作室重新租下来 | open | 还差一笔押金", "aria-label": "故事线", value: s.arcs, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { arcs: v, msg: "" }); }); } })
          ),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", disabled: s.busy, onClick: save }, s.busy ? "保存中…" : "保存世界观"),
            h("span", { className: "liv-meta" }, "地点 ≤16，人物 ≤16，故事线 ≤12；改完下一轮注入立即刷新")
          )
        )
      );
    }

    // ── 页签：主动 ──────────────────────────────────────────────────────────
    function ProactiveTab(props) {
      var st = useState({ loading: true, error: "", d: null, msg: "", sendText: "", sendWhy: "", channel: "session" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = props.sessionId;

      var load = useCallback(function () {
        if (!sessionId) { set(function (p) { return Object.assign({}, p, { loading: false, error: "当前没有会话" }); }); return; }
        getJson(API + "/proactive?sessionId=" + encodeURIComponent(sessionId)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, error: "", d: r.body }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "主动数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); }, [load]);

      function patchCfg(patch, okMsg) {
        var cur = (s.d && s.d.config) || {};
        postJson(API + "/config", { proactive: Object.assign({}, cur, patch) }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { msg: okMsg, error: "" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { error: "保存失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }

      function act(path, body, okMsg, after) {
        postJson(API + path, Object.assign({ sessionId: sessionId }, body)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { if (after) after(r.body); set(function (p) { return Object.assign({}, p, { msg: typeof okMsg === "function" ? okMsg(r.body) : okMsg, error: "" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { error: "操作失败：" + errText(r), msg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误", msg: "" }); }); });
      }
      function sendNow() {
        var text = String(s.sendText || "").trim();
        if (!text) { set(function (p) { return Object.assign({}, p, { error: "先写一句要说的话", msg: "" }); }); return; }
        act("/proactive/send", { message: text, why: s.sendWhy || "手动发送", channel: s.channel }, function (b) {
          var r = b.result || {};
          return r.delivered ? "已通过外部钩子送达" : (r.queued ? "已放进 outbox，下一次对话前注入" : "已交给通道 " + (r.channel || s.channel));
        }, function () { set(function (p) { return Object.assign({}, p, { sendText: "", sendWhy: "" }); }); });
      }
      function retryOutbox(clear) {
        act("/proactive/retry", clear ? { clear: true } : {}, clear ? "已清空待送达队列" : function (b) { return b.delivered ? ("已送达 " + b.delivered + " 条") : "当前没有外部发送钩子，队列保留到下一次对话前注入"; });
      }
      function dropOne(id) {
        act("/proactive/outbox", { id: id }, "已移除这条待送达");
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      var d = s.d || {};
      var cfg = d.config || {};
      var pr = d.proactive || {};
      var pv = d.preview || {};
      var log = (pr.log || []).slice(-20).reverse();
      var pending = pr.pending || [];
      var outbox = d.outbox || [];
      var channels = d.channels && d.channels.length ? d.channels : [{ id: "session", name: "会话内（outbox）", kind: "builtin" }];

      function numField(label, key, min, max, step) {
        return h("label", { key: key, className: "liv-field", style: { width: 96 } },
          h("span", null, label),
          h("input", {
            className: "liv-input", type: "number", min: min, max: max, step: step || 1,
            defaultValue: cfg[key] != null ? cfg[key] : "",
            onBlur: function (e) {
              var v = Number(e.target.value);
              if (!Number.isFinite(v) || v === Number(cfg[key])) return;
              patchCfg({ [key]: v }, "已保存：" + label + " = " + v);
            },
          })
        );
      }

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        s.msg ? h("div", { className: "liv-ok" }, s.msg) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "主动找你"), h("span", { className: "liv-tag" }, cfg.enabled ? (cfg.trial !== false ? "试运行，只记录" : "正式发送") : "已关闭")),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: !!cfg.enabled, onChange: function (e) { var on = !!e.target.checked; patchCfg({ enabled: on }, on ? "已开启主动" : "已关闭主动"); } }),
            "启用主动开口"
          ),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: cfg.trial !== false, onChange: function (e) { var tr = !!e.target.checked; patchCfg({ trial: tr }, tr ? "已切回试运行" : "已关闭试运行"); } }),
            "试运行，只记录不发送"
          ),
          h("div", { className: "liv-inline" },
            numField("安静开始（时）", "quietStart", 0, 23),
            numField("安静结束（时）", "quietEnd", 0, 23),
            numField("聊天后间隔（分）", "idleMin", 0, 1440, 10),
            numField("基础骰线 0–1", "baseProb", 0, 1, 0.05)
          )
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "此刻预演"), h("span", { className: "liv-meta" }, "假设总开关开、骰子必过")),
          h("div", { className: "liv-item" },
            h("span", { className: "liv-k" }, "能否开口"),
            h("span", { className: "txt liv-v" }, pv.eligible ? ("能：" + (pv.message || "")) : ("不能：" + (pv.why || "条件不满足")))
          ),
          h("div", { className: "liv-bars2" },
            h(Bar, { label: "冲动", value: pv.urge, tone: "gold", text: num(pv.urge).toFixed(2) }),
            h(Bar, { label: "今日已用 / 额度", value: num(pv.usedToday) / Math.max(1, num(pv.quota, 1)), tone: "teal", text: (pv.usedToday || 0) + " / " + (pv.quota || 1) })
          ),
          h("div", { className: "liv-meta" }, "最低间隔 " + (pv.intervalMin || 20) + " 分钟 · 优先级：逾期约定 → 快到期的约定 → 未完成话题 → 惦记的事 → 想念 → 闲着 · 时段因子 7–9 点 0.85 / 18–23 点 1.15")
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t" }, "待送达队列"),
            h("span", { className: "liv-inline", style: { gap: 4 } },
              h("span", { className: "liv-tag" + (d.hookAvailable ? " ok" : "") }, d.hookAvailable ? "外部钩子可用" : "无外部钩子 → 会话内注入"),
              h("span", { className: "liv-meta" }, outbox.length + " 条")
            )
          ),
          outbox.length ? h("div", { className: "liv-list" }, outbox.map(function (e, i) {
            return h("div", { key: e.id || i, className: "liv-item" },
              h("span", { className: "liv-meta liv-mono", style: { flex: "0 0 auto" } }, String(e.at || "").slice(5, 16).replace("T", " ")),
              h("div", { className: "txt" }, (e.message || ""), h("div", { className: "liv-meta" }, (e.why || "主动找你") + " · 下一次 pre-step 前注入并移出队列")),
              h("button", { type: "button", className: "liv-btn sm ghost danger", onClick: function () { dropOne(e.id); } }, "移除")
            );
          })) : h("div", { className: "liv-note" }, "队列为空。新主动消息先尝试外部发送钩子，失败就落到这里，在下一次对话开始前注入，不丢话也不打断当前轮。"),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn", disabled: !outbox.length || !d.hookAvailable, onClick: function () { retryOutbox(false); } }, "用外部钩子重试"),
            h("button", { type: "button", className: "liv-btn ghost danger", disabled: !outbox.length, onClick: function () { retryOutbox(true); } }, "清空队列"),
            h("span", { className: "liv-meta" }, "队列每会话最多 30 条；历史记录里把「待发送」修好了也会走同一条路")
          )
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "手动说一句"), h("span", { className: "liv-meta" }, "不等骰子、不看安静时段")),
          h("textarea", { className: "liv-area", placeholder: "例如：忙完了吗？我刚才路过那家店，想起你说想吃热的", "aria-label": "手动主动消息", value: s.sendText, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { sendText: v, error: "", msg: "" }); }); } }),
          h("div", { className: "liv-inline" },
            h("select", { className: "liv-select", style: { flex: "1 1 160px" }, "aria-label": "发送通道", value: s.channel, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { channel: v }); }); } },
              channels.map(function (ch) { return h("option", { key: ch.id, value: ch.id }, ch.name || ch.id); })
            ),
            h("input", { className: "liv-input", style: { flex: "1 1 120px" }, placeholder: "为什么找她（可选）", "aria-label": "主动原因", value: s.sendWhy, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { sendWhy: v }); }); } }),
            h("button", { type: "button", className: "liv-btn primary", onClick: sendNow }, "发送")
          ),
          h("div", { className: "liv-meta" }, "通道 " + channels.length + " 个：" + channels.map(function (ch) { return ch.name || ch.id; }).join("；"))
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "最近记录"), h("span", { className: "liv-meta" }, log.length + " 条" + (pending.length ? "，待发送 " + pending.length : ""))),
          log.length ? h("div", { className: "liv-list" }, log.map(function (x, i) {
            return h("div", { key: i, className: "liv-item" },
              h("span", { className: "liv-meta liv-mono", style: { flex: "0 0 auto" } }, String(x.at || "").slice(5, 16).replace("T", " ")),
              h("div", { className: "txt" }, (x.message || "") + (x.why ? "（" + x.why + "）" : "")),
              h("span", { className: "liv-tag" }, x.trial ? "试运行" : (x.delivered ? "已发送" : "待发送"))
            );
          })) : h("div", { className: "liv-note" }, "暂无记录")
        )
      );
    }

    // ── 页签：人设 ──────────────────────────────────────────────────────────
    function PersonaTab() {
      var st = useState({ loading: true, error: "", saved: "", busy: "", data: null, full: "", summary: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();

      var load = useCallback(function () {
        getJson(API + "/persona").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set({ loading: false, error: "", saved: "", busy: "", data: r.body, full: r.body.full || "", summary: r.body.summary || "" });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "人设数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, []);
      useEffect(function () { load(); }, [load]);

      function save(msg) {
        postJson(API + "/persona", { full: s.full, summary: s.summary }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { data: r.body, saved: msg, error: "" }); });
          else set(function (p) { return Object.assign({}, p, { error: "保存失败：" + errText(r), saved: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }
      function aiSimplify() {
        if (s.busy) return;
        if (!String(s.full || "").trim()) { set(function (p) { return Object.assign({}, p, { error: "先填写全量人设", saved: "" }); }); return; }
        set(function (p) { return Object.assign({}, p, { busy: "ai", error: "", saved: "" }); });
        postJson(API + "/persona/summarize", { full: s.full }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { busy: "", summary: r.body.summary || "", data: r.body, saved: "AI 精简完成并已保存", error: "" }); });
          else set(function (p) { return Object.assign({}, p, { busy: "", error: "AI 精简失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { busy: "", error: "AI 精简失败：网络错误" }); }); });
      }

      if (s.loading && !s.data) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      var sourceText = s.data && s.data.source === "custom" ? "自定义" : (s.data && s.data.source === "persona-studio" ? "来自 persona-studio" : "尚未设置");

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        s.saved ? h("div", { className: "liv-ok" }, s.saved) : null,
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "全量人设"), h("span", { className: "liv-meta" }, sourceText + "，" + String(s.full || "").length + " 字")),
          h("textarea", {
            className: "liv-area tall", "aria-label": "全量人设", value: s.full, placeholder: "把完整人设粘贴到这里",
            onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { full: v, saved: "" }); }); },
          }),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", onClick: function () { save("全量人设已保存"); } }, "保存全量人设"),
            h("span", { className: "liv-meta" }, "角色扮演模式整份注入")
          )
        ),
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "简化人设"), h("span", { className: "liv-meta" }, String(s.summary || "").length + " 字")),
          h("textarea", {
            className: "liv-area tall", "aria-label": "简化人设", value: s.summary, placeholder: "可手写，也可由 AI 从全量人设生成",
            onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { summary: v, saved: "" }); }); },
          }),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn", onClick: function () { save("简化人设已保存"); } }, "保存简化人设"),
            h("button", { type: "button", className: "liv-btn", disabled: s.busy === "ai", onClick: aiSimplify }, s.busy === "ai" ? "AI 精简中" : "AI 精简"),
            h("span", { className: "liv-meta" }, "日常模式优先注入这一份；留空则按分节规则抽取")
          )
        )
      );
    }

    // ── 页签：自我 ──────────────────────────────────────────────────────────
    function SelfTab(props) {
      var st = useState({ loading: true, error: "", d: null, note: "", imagineText: "", msg: "", analyzeBusy: false, analyzeMsg: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = props.sessionId;

      var load = useCallback(function () {
        if (!sessionId) { set(function (p) { return Object.assign({}, p, { loading: false, error: "当前没有会话" }); }); return; }
        getJson(API + "/self?sessionId=" + encodeURIComponent(sessionId)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, error: "", d: r.body }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "自我数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); }, [load]);

      function post(path, body, okMsg) {
        postJson(API + path, Object.assign({ sessionId: sessionId }, body)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { msg: okMsg, error: "", note: "", imagineText: "" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { error: "操作失败：" + errText(r), msg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }
      function analyzeThinking() {
        if (s.analyzeBusy) return;
        set(function (p) { return Object.assign({}, p, { analyzeBusy: true, analyzeMsg: "" }); });
        postJson(API + "/thinking/analyze", { sessionId: sessionId }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { analyzeBusy: false, analyzeMsg: r.body.added ? ("新原则：" + (r.body.principle || "")) : "已有类似原则，未重复添加" }); });
          else set(function (p) { return Object.assign({}, p, { analyzeBusy: false, analyzeMsg: "分析未完成：" + errText(r) }); });
          load();
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { analyzeBusy: false, analyzeMsg: "分析未完成：网络错误" }); }); });
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      var d = s.d || {};
      var self = d.self || {};
      var vit = d.virtue || {};
      var axes = vit.axes || {};
      var labels = d.virtueLabels || {};
      var axesOrder = Array.isArray(d.virtueAxes) && d.virtueAxes.length ? d.virtueAxes : Object.keys(axes);
      var growth = d.growth || {};
      var cont = d.continuity || {};
      var sm = d.selfMode || "off";
      var smZh = sm === "strong" ? "强档：读写自传" : (sm === "readonly" ? "只读" : "关闭");

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        s.msg ? h("div", { className: "liv-ok" }, s.msg) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "自我"), h("span", { className: "liv-tag" }, modeLabel(d.mode) + "，" + smZh)),
          d.snapshot ? h("div", { className: "liv-note", style: { color: "var(--dsw-alias-label-primary)" } }, d.snapshot) : h("div", { className: "liv-note" }, "还没有自我快照"),
          self.autobiography ? h("div", { className: "liv-note", style: { whiteSpace: "pre-wrap" } }, "自传：" + self.autobiography) : h("div", { className: "liv-note" }, "自传还是空的"),
          sm === "strong"
            ? h("div", { className: "liv-inline" },
                h("input", { className: "liv-input", style: { flex: "1 1 170px" }, placeholder: "写一条自传", "aria-label": "自传内容", value: s.note, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { note: v }); }); } }),
                h("button", { type: "button", className: "liv-btn primary", onClick: function () { if (String(s.note || "").trim()) post("/self/note", { text: s.note }, "已写进自传"); } }, "写自传")
              )
            : h("div", { className: "liv-note" }, sm === "readonly" ? "角色扮演模式只读，切到女友模式才能写自传" : "日常模式不加载自传")
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "美德六轴"), h("span", { className: "liv-meta" }, "离出生值 ±0.25，每 7 天变化不超过 0.02")),
          h("div", { className: "liv-bars2" },
            axesOrder.map(function (k) { return h(Bar, { key: k, label: labels[k] || k, value: axes[k], tone: "indigo", text: num(axes[k]).toFixed(2) }); })
          )
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "成长复盘"), h("span", { className: "liv-meta" }, "女友模式每 12 轮一次")),
          (growth.reviews || []).length
            ? h("div", { className: "liv-list" }, growth.reviews.slice(-4).reverse().map(function (r, i) { return h("div", { key: i, className: "liv-item" }, h("span", { className: "liv-meta liv-mono", style: { flex: "0 0 auto" } }, String(r.at || "").slice(5, 16).replace("T", " ")), h("div", { className: "txt" }, r.summary || "")); }))
            : h("div", { className: "liv-note" }, "暂无复盘"),
          (growth.drifts || []).length ? h("div", { className: "liv-note" }, "漂移：" + growth.drifts.slice(-4).map(function (x) { return (x.label || x.axis) + " " + (num(x.delta) > 0 ? "+" : "") + num(x.delta) + (x.why ? "（" + x.why + "）" : ""); }).join("；")) : null
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "连续性"), h("span", { className: "liv-meta" }, "跨会话延续 ≤20 字")),
          h("div", { className: "liv-kv" }, h("span", { className: "liv-k" }, "上次说到"), h("span", { className: "liv-v" }, cont.lastTopic || "无")),
          (cont.openLoops || []).length ? h("div", { className: "liv-note" }, "未收尾：" + cont.openLoops.join("，")) : null,
          d.continuityLine ? h("div", { className: "liv-note" }, d.continuityLine) : null
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "想象池"), h("span", { className: "liv-meta" }, "不与真实记忆混写，2 小时冷却")),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 170px" }, placeholder: "她自己瞎想的一条", "aria-label": "想象内容", value: s.imagineText, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { imagineText: v }); }); } }),
            h("button", { type: "button", className: "liv-btn", onClick: function () { post("/imagine", { text: s.imagineText || "" }, "已记下"); } }, "记一条")
          ),
          ((d.imagination && d.imagination.pool) || []).length ? h("div", { className: "liv-list" }, d.imagination.pool.slice().reverse().map(function (x, i) { return h("div", { key: i, className: "liv-note" }, (x.text || "") + "（" + hhmm(x.at) + "）"); })) : null
        ),

        h("details", { className: "liv-details" },
          h("summary", null, "思考链、原则与不变量"),
          h("div", { style: { paddingTop: 8, display: "flex", flexDirection: "column", gap: 8 } },
            (function () {
              var th = d.thinking || {};
              var caps = Array.isArray(th.captures) ? th.captures : [];
              var calls = Array.isArray(th.calls) ? th.calls : [];
              return [
                h("div", { key: "tm", className: "liv-pulse" },
                  h("div", { className: "liv-stat" }, h("div", { className: "liv-stat-k" }, "成稿经验"), h("div", { className: "liv-stat-v" }, (th.draftFinal || []).length)),
                  h("div", { className: "liv-stat gold" }, h("div", { className: "liv-stat-k" }, "原则"), h("div", { className: "liv-stat-v" }, (th.principles || []).length)),
                  h("div", { className: "liv-stat rose" }, h("div", { className: "liv-stat-k" }, "学习 / 分析调用"), h("div", { className: "liv-stat-v" }, calls.length))
                ),
                h("div", { key: "ta", className: "liv-inline" },
                  h("button", { type: "button", className: "liv-btn sm", disabled: s.analyzeBusy || !caps.length, onClick: analyzeThinking }, s.analyzeBusy ? "分析中…" : "分析最近回复"),
                  h("span", { className: "liv-meta" }, caps.length ? ("取最近 " + Math.min(4, caps.length) + " 条预览 / 成稿差分，交给分析器提炼一条原则") : "先聊几轮，有草稿与成稿差分后才能分析"),
                  s.analyzeMsg ? h("span", { className: "liv-meta", style: { color: "var(--liv-teal)" } }, s.analyzeMsg) : null
                ),
                caps.length ? h("details", { key: "tc" },
                  h("summary", { className: "liv-meta", style: { cursor: "pointer" } }, "最近捕获的草稿差分 " + caps.length + " 条"),
                  h("div", { style: { display: "flex", flexDirection: "column", gap: 4, paddingTop: 4 } }, caps.slice(-4).reverse().map(function (c, i) {
                    return h("div", { key: i, className: "liv-note" }, hhmm(c.at) + " 预览「" + String(c.preview || "").slice(0, 60) + "」→ 成稿「" + String(c.final || "").slice(0, 60) + "」");
                  }))
                ) : null
              ];
            })(),
            ((d.thinking && d.thinking.principles) || []).slice(-8).map(function (p, i) { return h("div", { key: i, className: "liv-note" }, "· " + (typeof p === "string" ? p : (p.text || p.rule || JSON.stringify(p))) + (p && p.by === "analyzer" ? "（分析器）" : "")); }),
            (d.invariants || []).map(function (x, i) { return h("div", { key: "inv" + i, className: "liv-note" }, (i + 1) + ". " + x); })
          )
        )
      );
    }

    // ── 页签：插件 ──────────────────────────────────────────────────────────
    function ModeRow(props) {
      var p = props.plugin, m = props.mode, mm = (p.modes && p.modes[m]) || { enabled: false, intensity: 0.5, injectCap: 200 };
      var st = useState({ enabled: !!mm.enabled, intensity: Number(mm.intensity) || 0, cap: mm.injectCap == null ? 0 : mm.injectCap });
      var s = st[0], set = st[1];
      var sentIntensity = useRef(Number(mm.intensity) || 0);
      useEffect(function () {
        sentIntensity.current = Number(mm.intensity) || 0;
        set({ enabled: !!mm.enabled, intensity: Number(mm.intensity) || 0, cap: mm.injectCap == null ? 0 : mm.injectCap });
      }, [p.id, m, mm.enabled, mm.intensity, mm.injectCap]);
      function send(patch) { props.onConfig(Object.assign({ id: p.id, mode: m }, patch), (p.name || p.id) + " 的" + modeLabel(m) + "已更新"); }
      function commitIntensity() {
        if (Math.abs(s.intensity - sentIntensity.current) < 1e-6) return;
        sentIntensity.current = s.intensity;
        send({ intensity: s.intensity });
      }
      return h("div", { className: "liv-mrow" },
        h("span", { className: "name" }, modeLabel(m)),
        h("label", { className: "liv-check", style: { minHeight: 24 } },
          h("input", { type: "checkbox", checked: s.enabled, onChange: function (e) { var v = !!e.target.checked; set(function (q) { return Object.assign({}, q, { enabled: v }); }); send({ enabled: v }); } }),
          "启用"
        ),
        h("input", {
          type: "range", min: 0, max: 1, step: 0.05, value: s.intensity, "aria-label": modeLabel(m) + " 强度",
          onChange: function (e) { var v = Number(e.target.value); set(function (q) { return Object.assign({}, q, { intensity: v }); }); },
          onPointerUp: commitIntensity,
          onKeyUp: function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") commitIntensity(); },
          onBlur: commitIntensity,
        }),
        h("span", { className: "num" }, Math.round(s.intensity * 100) + "%"),
        h("span", { className: "liv-meta" }, "上限"),
        h("input", {
          type: "number", className: "liv-input", min: 0, max: 4000, value: s.cap, "aria-label": modeLabel(m) + " 注入上限",
          onChange: function (e) { var v = Number(e.target.value); set(function (q) { return Object.assign({}, q, { cap: v }); }); },
          onBlur: function () { send({ injectCap: s.cap }); },
        })
      );
    }

    function PluginsTab() {
      var st = useState({ loading: true, error: "", data: null, msg: "", path: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();

      var load = useCallback(function () {
        getJson(API + "/plugins").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, error: "", data: r.body }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "插件数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, []);
      useEffect(function () { load(); }, [load]);

      function act(url, body, okMsg) {
        postJson(url, body).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { msg: okMsg, error: "", data: r.body.plugins ? Object.assign({}, p.data, { plugins: r.body.plugins }) : p.data }); });
            load();
          } else set(function (p) { return Object.assign({}, p, { error: "操作失败：" + errText(r), msg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }

      if (s.loading && !s.data) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error && !s.data) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      var data = s.data || {};
      var plugins = data.plugins || [];

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        s.msg ? h("div", { className: "liv-ok" }, s.msg) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "已装插件"), h("span", { className: "liv-meta" }, plugins.length + " 个")),
          plugins.map(function (p) {
            var loaded = p.status === "loaded";
            return h("div", { key: p.id, className: "liv-plugin", style: { opacity: loaded ? 1 : 0.7 } },
              h("div", { className: "liv-inline" },
                h("span", { style: { fontWeight: 600, fontSize: 12.5 } }, p.name || p.id),
                h("span", { className: "liv-meta" }, (p.official ? "官方" : "用户") + (p.version ? " v" + p.version : "")),
                h("span", { className: "liv-grow" }),
                loaded
                  ? h("label", { className: "liv-check", style: { minHeight: 24 } },
                      h("input", { type: "checkbox", checked: p.installed !== false, onChange: function (e) { var v = !!e.target.checked; act(API + "/plugins/config", { id: p.id, installed: v }, (p.name || p.id) + " 已更新"); } }),
                      "启用"
                    )
                  : h("span", { className: "liv-tag err" }, "加载失败")
              ),
              p.description ? h("div", { className: "liv-note" }, p.description) : null,
              !loaded ? h("div", { className: "liv-err" }, p.error || "未知错误") : null,
              loaded ? ["daily", "roleplay", "girlfriend"].map(function (m) {
                return h(ModeRow, { key: p.id + ":" + m, plugin: p, mode: m, onConfig: function (body, msg) { act(API + "/plugins/config", body, msg); } });
              }) : null,
              loaded ? h("div", null,
                h("button", { type: "button", className: "liv-btn sm ghost", onClick: function () { act(API + "/plugins/config", { id: p.id, reset: true }, (p.name || p.id) + " 已恢复预设"); } }, "恢复预设")
              ) : null
            );
          })
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "用户插件"), h("span", { className: "liv-meta" }, "放在插件目录下，导入后默认停用")),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 180px" }, placeholder: "插件文件夹的本地路径", "aria-label": "插件文件夹路径", value: s.path, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { path: v }); }); } }),
            h("button", { type: "button", className: "liv-btn", onClick: function () { if (String(s.path || "").trim()) act(API + "/plugins/import", { path: s.path }, "已导入，启用后生效"); } }, "导入"),
            h("button", { type: "button", className: "liv-btn ghost", onClick: function () { act(API + "/plugins/reload", {}, "已重新加载"); } }, "重新加载")
          ),
          data.dir ? h("div", { className: "liv-note", style: { wordBreak: "break-all" } }, data.dir) : null
        )
      );
    }

    function PluginPage(props) {
      var st = useState({ loading: true, text: "", error: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      useEffect(function () {
        getJson(API + "/panel?panel=" + encodeURIComponent(props.panelId) + "&sessionId=" + encodeURIComponent(props.sessionId || "")).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, text: r.body.text || "", error: "" }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [props.panelId, props.sessionId]);
      if (s.loading) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      return h("div", { className: "liv-stack", style: { paddingTop: 12 } }, h("div", { className: "liv-note", style: { whiteSpace: "pre-wrap" } }, s.text || "这个页面还没有内容"));
    }

    // ── 页签：设置 ──────────────────────────────────────────────────────────
    function SettingsTab(props) {
      var st = useState({
        loading: true, error: "", saved: "", cfg: null, panels: [],
        defaultMode: "daily", markers: true,
        cyc: { enabled: false, lastStart: "", lengthDays: 28, periodDays: 5, flow: "medium" },
        cycMsg: "", hormoneMsg: "", layoutMsg: "",
      });
      var s = st[0], set = st[1];
      var alive = useAlive();

      var load = useCallback(function () {
        getJson(API + "/config").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var c = r.body.config || {};
            var cy = (c.physio && c.physio.cycle) || {};
            set(function (p) {
              return Object.assign({}, p, {
                loading: false, error: "", cfg: c,
                panels: r.body.panels || [],
                defaultMode: c.defaultMode || "daily",
                markers: c.markers !== false,
                cyc: {
                  enabled: cy.enabled !== false && !!cy.lastStart,
                  lastStart: cy.lastStart || "",
                  lengthDays: cy.lengthDays || 28,
                  periodDays: cy.periodDays || 5,
                  flow: cy.flow || "medium",
                },
              });
            });
          } else set(function (p) { return Object.assign({}, p, { loading: false, error: "配置不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, []);
      useEffect(function () { load(); }, [load]);

      function saveGeneral() {
        postJson(API + "/config", { defaultMode: s.defaultMode, markers: !!s.markers }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { saved: "已保存", error: "", cfg: r.body.config || p.cfg }); }); if (props.onReload) props.onReload(); }
          else set(function (p) { return Object.assign({}, p, { error: "保存失败：" + errText(r), saved: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }
      function saveCycle() {
        var c = s.cyc || {};
        postJson(API + "/physio/cycle", {
          sessionId: props.sessionId || undefined,
          enabled: !!c.enabled && !!c.lastStart,
          lastStart: c.lastStart || undefined,
          lengthDays: Number(c.lengthDays) || 28,
          periodDays: Number(c.periodDays) || 5,
          flow: c.flow || "medium",
        }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { cycMsg: (r.body.cycle && r.body.cycle.enabled ? "周期已保存并启用" : "周期已保存，当前未启用"), error: "" }); });
          else set(function (p) { return Object.assign({}, p, { error: "周期保存失败：" + errText(r), cycMsg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }
      function saveLayout(order, hidden, okMsg) {
        postJson(API + "/panels/layout", { order: order, hidden: hidden }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { panels: r.body.panels || p.panels, layoutMsg: okMsg || "面板排布已保存", error: "" }); });
            if (props.onReload) props.onReload();
          } else set(function (p) { return Object.assign({}, p, { error: "排布保存失败：" + errText(r), layoutMsg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }
      function movePanel(index, delta) {
        var list = (s.panels || []).slice();
        var j = index + delta;
        if (j < 0 || j >= list.length) return;
        var tmp = list[index]; list[index] = list[j]; list[j] = tmp;
        saveLayout(list.map(function (x) { return x.id; }), list.filter(function (x) { return x.visible === false; }).map(function (x) { return x.id; }), "已" + (delta < 0 ? "上移" : "下移") + "「" + (list[j].label || list[j].id) + "」");
      }
      function togglePanel(id, visible) {
        var list = (s.panels || []).slice();
        var hidden = list.filter(function (x) { return x.visible === false; }).map(function (x) { return x.id; });
        if (visible) hidden = hidden.filter(function (x) { return x !== id; });
        else if (hidden.indexOf(id) < 0) hidden.push(id);
        saveLayout(list.map(function (x) { return x.id; }), hidden, visible ? "已显示该页签" : "已隐藏该页签");
      }
      function resetLayout() {
        postJson(API + "/panels/layout", { order: [], hidden: [] }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { panels: r.body.panels || [], layoutMsg: "已恢复默认排布", error: "" }); }); if (props.onReload) props.onReload(); }
          else set(function (p) { return Object.assign({}, p, { error: "恢复失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }
      function deleteHormone(id, name) {
        delJson(API + "/physio/hormones", { id: id }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { hormoneMsg: "已删除：" + (name || id), error: "" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { error: "删除激素失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { error: "网络错误" }); }); });
      }
      if (s.loading && !s.cfg) return h("div", { className: "liv-sub", style: { paddingTop: 12 } }, "加载中");
      if (s.error && !s.cfg) return h("div", { className: "liv-err", style: { paddingTop: 12 } }, s.error);
      var c = s.cyc || {};
      var panels = s.panels || [];
      var customH = ((s.cfg && s.cfg.physio && s.cfg.physio.customHormones) || []);

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        s.saved ? h("div", { className: "liv-ok" }, s.saved) : null,

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "通用"), h("span", { className: "liv-meta" }, "默认模式用于没有单独设定的会话")),
          h("label", { className: "liv-field", style: { maxWidth: 190 } },
            h("span", null, "全局默认模式"),
            h("select", { className: "liv-select", value: s.defaultMode, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { defaultMode: v, saved: "" }); }); } },
              h("option", { value: "daily" }, "日常"), h("option", { value: "roleplay" }, "角色扮演"), h("option", { value: "girlfriend" }, "女友")
            )
          ),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: !!s.markers, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { markers: v, saved: "" }); }); } }),
            "注入文本带段落标记"
          ),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", onClick: saveGeneral }, "保存通用设置"),
            h("button", { type: "button", className: "liv-btn ghost", onClick: function () { if (props.onReset) props.onReset(); } }, "重置本会话状态")
          )
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "页签排布"), h("span", { className: "liv-meta" }, "上移 / 下移 / 隐藏 · 隐藏后仍可在这里恢复")),
          panels.length ? h("div", null, panels.map(function (p, i) {
            var vis = p.visible !== false;
            return h("div", { key: p.id, className: "liv-layout-row" + (vis ? "" : " hidden") },
              h("span", { className: "nm" }, (i + 1) + ". " + (p.label || p.id)),
              h("button", { type: "button", className: "liv-btn sm ghost", "aria-label": "上移 " + (p.label || p.id), disabled: i === 0, onClick: function () { movePanel(i, -1); } }, "↑"),
              h("button", { type: "button", className: "liv-btn sm ghost", "aria-label": "下移 " + (p.label || p.id), disabled: i === panels.length - 1, onClick: function () { movePanel(i, 1); } }, "↓"),
              h("label", { className: "liv-check", style: { minHeight: 26 } },
                h("input", { type: "checkbox", checked: vis, onChange: function (e) { togglePanel(p.id, !!e.target.checked); } }),
                vis ? "显示" : "已隐藏"
              )
            );
          })) : h("div", { className: "liv-note" }, "暂无页签信息"),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn ghost", onClick: resetLayout }, "恢复默认排布"),
            s.layoutMsg ? h("span", { className: "liv-ok" }, s.layoutMsg) : null
          )
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "生理周期"), h("span", { className: "liv-meta" }, "只影响模拟，不是医疗建议")),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: !!c.enabled, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { enabled: v }), cycMsg: "" }); }); } }),
            "启用周期模拟"
          ),
          h("div", { className: "liv-inline" },
            h("label", { className: "liv-field", style: { width: 140 } }, h("span", null, "上次开始日"),
              h("input", { className: "liv-input", type: "date", value: c.lastStart || "", onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { lastStart: v }), cycMsg: "" }); }); } })
            ),
            h("label", { className: "liv-field", style: { width: 92 } }, h("span", null, "周期天数"),
              h("input", { className: "liv-input", type: "number", min: 21, max: 35, value: c.lengthDays || 28, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { lengthDays: v }), cycMsg: "" }); }); } })
            ),
            h("label", { className: "liv-field", style: { width: 92 } }, h("span", null, "经期天数"),
              h("input", { className: "liv-input", type: "number", min: 3, max: 7, value: c.periodDays || 5, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { periodDays: v }), cycMsg: "" }); }); } })
            ),
            h("label", { className: "liv-field", style: { width: 96 } }, h("span", null, "流量"),
              h("select", { className: "liv-select", value: c.flow || "medium", onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { flow: v }), cycMsg: "" }); }); } },
                h("option", { value: "light" }, "少"), h("option", { value: "medium" }, "中"), h("option", { value: "heavy" }, "多")
              )
            ),
            h("button", { type: "button", className: "liv-btn primary", style: { alignSelf: "flex-end" }, onClick: saveCycle }, "保存周期"),
            s.cycMsg ? h("span", { className: "liv-ok", style: { alignSelf: "flex-end", paddingBottom: 6 } }, s.cycMsg) : null
          )
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t" }, "自定义激素"), h("span", { className: "liv-meta" }, customH.length + " / 12 · 超出基础 17 项后追加，随潮汐一起推进")),
          customH.length ? h("div", { className: "liv-rowlist" }, customH.map(function (ch) {
            var biasText = Object.keys(ch.bias || {}).filter(function (k) { return ch.bias[k]; }).map(function (k) { return ({ valence: "愉悦", arousal: "唤醒", control: "掌控", anxiety: "焦虑", affection: "亲密", shame: "羞耻" }[k] || k) + " " + (ch.bias[k] > 0 ? "+" : "") + num(ch.bias[k]).toFixed(2); }).join("，");
            return h("div", { key: ch.id, className: "liv-item" },
              h("div", { className: "txt" },
                h("div", null, ch.name + " ", h("span", { className: "liv-mono liv-meta" }, ch.id)),
                h("div", { className: "liv-meta" }, "半衰期 " + (ch.halfLifeMin || 60) + " 分 · " + (biasText || "无情绪偏置") + (ch.note ? " · " + ch.note : ""))
              ),
              h("button", { type: "button", className: "liv-btn sm ghost danger", onClick: function () { deleteHormone(ch.id, ch.name); } }, "删除")
            );
          })) : h("div", { className: "liv-note" }, "还没有自定义激素。写了 `physio.customHormones` 的插件会在下一次潮汐推进时把它们追加进来。"),
          s.hormoneMsg ? h("div", { className: "liv-ok" }, s.hormoneMsg) : null
        )
      );
    }

    // ── 页签：日志 ──────────────────────────────────────────────────────────
    var LOG_KINDS = [
      { id: "turn", label: "轮次", color: "#0e6b63" },
      { id: "persona", label: "人设", color: "#b8860b" },
      { id: "proactive", label: "主动", color: "#4a4e9e" },
      { id: "plugin", label: "插件", color: "#6b7a7b" },
      { id: "error", label: "错误", color: "#b42318" },
    ];
    function logKindOf(entry) {
      var k = String((entry && entry.kind) || "").toLowerCase();
      if (!k) return "plugin";
      if (k.indexOf("error") >= 0 || k.indexOf("fail") >= 0) return "error";
      if (k.indexOf("proactive") >= 0 || k.indexOf("outbox") >= 0 || k.indexOf("channel") >= 0) return "proactive";
      if (k.indexOf("persona") >= 0 || k.indexOf("mode") >= 0 || k.indexOf("config") >= 0) return "persona";
      if (k.indexOf("turn") >= 0 || k.indexOf("inject") >= 0 || k.indexOf("compose") >= 0) return "turn";
      return "plugin";
    }
    function logKindColor(kind) {
      for (var i = 0; i < LOG_KINDS.length; i++) if (LOG_KINDS[i].id === kind) return LOG_KINDS[i].color;
      return "#6b7a7b";
    }
    function logTimeOf(entry) {
      var t = entry && entry.t ? new Date(entry.t) : null;
      if (!t || isNaN(t.getTime())) return "--:--:--";
      function p2(n) { return n < 10 ? "0" + n : "" + n; }
      return p2(t.getHours()) + ":" + p2(t.getMinutes()) + ":" + p2(t.getSeconds());
    }
    function logSummaryOf(entry) {
      var d = entry && entry.detail;
      if (d && typeof d === "object") {
        try {
          var text = JSON.stringify(d);
          return text.length > 160 ? text.slice(0, 160) + "…" : text;
        } catch (e) { return ""; }
      }
      return typeof d === "string" ? d : "";
    }

    function LogTab() {
      var st = useState({ loading: true, error: "", entries: [], kinds: {}, keyword: "", expanded: {}, msg: "", confirmClear: false });
      var s = st[0], set = st[1];
      var alive = useAlive();

      var load = useCallback(function () {
        getJson(API + "/log?lines=200").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { loading: false, error: "", entries: r.body.lines || [] }); });
          } else {
            set(function (p) { return Object.assign({}, p, { loading: false, error: "日志接口不可用" }); });
          }
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, []);
      useEffect(function () { load(); }, [load]);

      function toggleKind(id) {
        set(function (p) {
          var next = Object.assign({}, p.kinds);
          next[id] = !next[id];
          return Object.assign({}, p, { kinds: next });
        });
      }
      function toggleRow(key) {
        set(function (p) {
          var next = Object.assign({}, p.expanded);
          next[key] = !next[key];
          return Object.assign({}, p, { expanded: next });
        });
      }
      function clearLog() {
        if (!s.confirmClear) {
          set(function (p) { return Object.assign({}, p, { confirmClear: true, msg: "再点一次确认清空今天的日志" }); });
          return;
        }
        delJson(API + "/log").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { confirmClear: false, msg: "已清空 " + (r.body.removed || 0) + " 条", entries: [] }); });
            load();
          } else {
            set(function (p) { return Object.assign({}, p, { confirmClear: false, msg: "清空失败" }); });
          }
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { confirmClear: false, msg: "网络错误" }); }); });
      }

      var entries = s.entries || [];
      var kw = String(s.keyword || "").trim().toLowerCase();
      var activeKinds = Object.keys(s.kinds || {}).filter(function (k) { return s.kinds[k] !== false; });
      var shown = entries.filter(function (e) {
        var kind = logKindOf(e);
        if (activeKinds.length && activeKinds.indexOf(kind) < 0) return false;
        if (!kw) return true;
        var hay = (kind + " " + String((e && e.kind) || "") + " " + logSummaryOf(e)).toLowerCase();
        return hay.indexOf(kw) >= 0;
      }).slice().reverse();

      return h("div", { className: "liv-stack" },
        s.error ? h("div", { className: "liv-err" }, s.error) : null,
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t" }, "运行日志"),
            h("span", { className: "liv-meta" }, "今日 " + entries.length + " 条 · " + (s.loading ? "读取中" : "已读取"))
          ),
          h("div", { className: "liv-inline", style: { flexWrap: "wrap" } },
            LOG_KINDS.map(function (k) {
              var on = s.kinds[k.id] !== false;
              return h("button", {
                key: k.id, type: "button",
                className: "liv-btn sm" + (on ? "" : " ghost"),
                style: on ? { borderColor: k.color, color: k.color } : {},
                onClick: function () { toggleKind(k.id); },
              }, k.label);
            }),
            h("input", {
              className: "liv-input", style: { maxWidth: 220 }, placeholder: "关键字过滤",
              value: s.keyword, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { keyword: v }); }); },
            }),
            h("button", { type: "button", className: "liv-btn sm", onClick: load }, "刷新"),
            h("button", { type: "button", className: "liv-btn sm ghost danger", onClick: clearLog }, s.confirmClear ? "确认清空" : "清空今日"),
            s.msg ? h("span", { className: "liv-meta" }, s.msg) : null
          )
        ),
        h("section", { className: "liv-sec" },
          shown.length ? h("div", { className: "liv-log" }, shown.map(function (e, i) {
            var kind = logKindOf(e);
            var key = String((e && e.t) || "") + "#" + i;
            var open = !!s.expanded[key];
            var raw = "";
            try { raw = JSON.stringify(e, null, 2); } catch (err) { raw = ""; }
            return h("div", { key: key, style: { borderBottom: "1px solid var(--dsw-alias-border-weak,#e2eae8)", padding: "5px 0" } },
              h("div", {
                style: { display: "flex", gap: 8, alignItems: "baseline", cursor: "pointer" },
                onClick: function () { toggleRow(key); },
              },
                h("span", { className: "liv-mono liv-meta", style: { flex: "none" } }, logTimeOf(e)),
                h("span", { style: { flex: "none", color: logKindColor(kind), fontWeight: 600 } }, String((e && e.kind) || "log")),
                h("span", {
                  className: "liv-meta",
                  style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: open ? "normal" : "nowrap" },
                }, logSummaryOf(e))
              ),
              open ? h("pre", { className: "liv-mono", style: { margin: "6px 0 0", whiteSpace: "pre-wrap", fontSize: 11, opacity: 0.85 } }, raw) : null
            );
          })) : h("div", { className: "liv-note" }, entries.length ? "当前筛选没有命中" : "今天还没有日志")
        )
      );
    }

    // ── 图标与挂载 ──────────────────────────────────────────────────────────
    function Icon() {
      return h("svg", { width: 18, height: 18, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", "aria-hidden": "true" },
        h("path", { d: "M1.8 6.2c1.4-1.6 2.8-1.6 4.2 0s2.8 1.6 4.2 0 2.8-1.6 4 0" }),
        h("path", { d: "M1.8 10.2c1.4-1.6 2.8-1.6 4.2 0s2.8 1.6 4.2 0 2.8-1.6 4 0" })
      );
    }

    function applyUnsafe(ctx) {
      ensureCss();
      try {
        ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 54, label: function () { return LABEL_PANEL; } }, function () { return h(Icon); });
        });
      } catch (e) { /* 槽不存在就跳过 */ }
      try {
        ctx.slots.inject("main", function () {
          return ctx.slots.register({ name: "main", key: PANEL_ID }, function (props) { return h(BodyPanel, props); });
        });
      } catch (e) { /* ignore */ }
    }

    function apply(ctx) {
      try { applyUnsafe(ctx); } catch (e) {
        try { if (typeof console !== "undefined" && console.warn) console.warn("[dsh-chaoxi] UI disabled:", (e && e.message) || e); } catch (_) { /* ignore */ }
      }
    }

    exports.name = "dsh-chaoxi";
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});
