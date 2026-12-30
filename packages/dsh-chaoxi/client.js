/* dsh-chaoxi · 浏览器半边（v0.4.1.1）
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
    var CSS = `
.liv-root{--liv-ink:#1e2438;--liv-ink-2:#4b5670;--liv-ink-3:#7c87a1;--liv-paper:#eef1f9;--liv-card:#ffffff;--liv-line:#e1e6f2;--liv-line-strong:#cbd3e6;--liv-teal:#4c6ef5;--liv-primary-bg:#4c6ef5;--liv-primary-bg-hover:#3d5be0;--liv-teal-soft:#e8edff;--liv-rose:#d65b8c;--liv-gold:#c08a2e;--liv-indigo:#6b7cf0;--liv-a-teal:#4c6ef5;--liv-a-rose:#d65b8c;--liv-a-gold:#b9822a;--liv-a-indigo:#6b7cf0;--liv-a-plugin:#6f7f9e;--liv-a-ok:#1f8a6e;--liv-a-err:#c43b4e;--liv-log-turn:#4c6ef5;--liv-log-persona:#b9822a;--liv-log-proactive:#6b7cf0;--liv-log-plugin:#6f7f9e;--liv-log-error:#c43b4e;--liv-r-sm:12px;--liv-r:16px;--liv-shadow-1:0 1px 2px rgba(30,40,80,.04),0 8px 22px -16px rgba(30,40,80,.22);--liv-wash:radial-gradient(120% 90% at 100% 0%,rgba(108,124,240,.13),transparent 58%),radial-gradient(90% 70% at 0% 100%,rgba(214,91,140,.08),transparent 60%);--dsw-alias-bg-layer-1:var(--liv-card);--dsw-alias-bg-layer-2:var(--liv-paper);--dsw-alias-border-l2:var(--liv-line);--dsw-alias-border-l4:var(--liv-line-strong);--dsw-alias-label-primary:var(--liv-ink);--dsw-alias-label-secondary:var(--liv-ink-2);--dsw-alias-label-tertiary:var(--liv-ink-3);--dsw-alias-interactive-bg-hover:rgba(76,110,245,.08);--dsw-alias-button-primary-fill:var(--liv-teal);--dsw-alias-link:var(--liv-a-teal);display:flex;flex-direction:column;height:100%;min-height:0;overflow:hidden;color:var(--liv-ink);background:linear-gradient(180deg,#f3f5fc 0%,#e9eefb 100%);font-family:var(--dsw-font-family,-apple-system,'PingFang SC','Microsoft YaHei','Segoe UI',sans-serif);font-size:14px;line-height:1.6;-webkit-font-smoothing:antialiased}
.liv-root *{box-sizing:border-box}
.liv-root :focus-visible{outline:2px solid var(--dsw-alias-button-primary-fill,var(--liv-teal));outline-offset:2px;border-radius:4px}
.liv-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.liv-head{flex:0 0 auto;padding:14px 14px 0;background:var(--dsw-alias-bg-layer-1,var(--liv-card));border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));position:relative}
.liv-head::before{content:'';position:absolute;inset:0;background:var(--liv-wash);pointer-events:none;opacity:.9}
.liv-head>*{position:relative}
.liv-headrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.liv-logo{width:36px;height:36px;border-radius:12px;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));background:linear-gradient(155deg,var(--dsw-alias-bg-layer-1,var(--liv-card)),var(--dsw-alias-bg-layer-2,var(--liv-teal-soft)));display:flex;align-items:center;justify-content:center;flex:0 0 auto;color:var(--liv-a-teal)}
.liv-title{font-family:'Noto Serif SC','Source Han Serif SC','Songti SC','STSong','SimSun','Microsoft YaHei',Georgia,serif;font-size:20px;font-weight:700;line-height:1.25;letter-spacing:.4px;display:flex;align-items:baseline;gap:7px}
.liv-ver{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:12px;font-weight:500;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));letter-spacing:.2px;font-variant-numeric:tabular-nums}
.liv-sub,.liv-meta{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));line-height:1.55}
.liv-note{font-size:12.5px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));line-height:1.65;max-width:78ch}
.liv-grow{flex:1 1 auto;min-width:0}
.liv-seg{display:inline-flex;padding:3px;border-radius:11px;background:var(--dsw-alias-bg-layer-2,var(--liv-paper));border:1px solid var(--dsw-alias-border-l2,var(--liv-line));gap:2px}
.liv-seg>button{appearance:none;border:none;background:transparent;color:var(--dsw-alias-label-secondary,var(--liv-ink-2));font:inherit;font-size:12.5px;padding:5px 10px;border-radius:8px;cursor:pointer;min-height:32px;white-space:nowrap;line-height:1.2}
.liv-seg>button:hover{color:var(--dsw-alias-label-primary,var(--liv-ink))}
.liv-seg>button[aria-pressed=true],.liv-seg>button[aria-checked=true]{background:var(--dsw-alias-bg-layer-1,var(--liv-card));color:var(--dsw-alias-label-primary,var(--liv-ink));font-weight:650;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2,var(--liv-line))}
.liv-ticon{appearance:none;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));width:36px;height:36px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto}
.liv-ticon:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(12,100,93,.08));color:var(--dsw-alias-label-primary,var(--liv-ink))}
.liv-statusline{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.liv-dot{width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-success-primary,#1f8a6e);flex:0 0 auto}
.liv-dot.bad{background:var(--dsw-alias-state-error-primary,#b42318)}
.liv-tabs{flex:0 0 auto;display:flex;gap:2px;margin:10px -14px 0;padding:0 10px 2px;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-border-l4,var(--liv-line)) transparent}
.liv-tabs::-webkit-scrollbar{height:5px;display:block}
.liv-tabs::-webkit-scrollbar-thumb{background:var(--dsw-alias-border-l4,var(--liv-line));border-radius:999px}
.liv-tab{appearance:none;background:transparent;border:none;border-bottom:2px solid transparent;border-radius:8px 8px 0 0;padding:9px 10px 8px;font:inherit;font-size:13px;color:var(--dsw-alias-label-secondary,var(--liv-ink-2));cursor:pointer;line-height:1.2;white-space:nowrap;margin-bottom:-1px;min-height:40px}
.liv-tab:hover{color:var(--dsw-alias-label-primary,var(--liv-ink));background:rgba(12,100,93,.05)}
.liv-tab[aria-selected=true]{color:var(--liv-a-teal);font-weight:700;border-bottom-color:var(--liv-a-teal)}
.liv-body{flex:1 1 auto;min-height:0;overflow:auto;padding:14px 14px 28px;scrollbar-gutter:stable}
.liv-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px;align-items:start;max-width:1240px;margin:0 auto}
.liv-stack{display:flex;flex-direction:column;gap:12px;min-width:0}
.liv-c3{grid-column:span 3}.liv-c4{grid-column:span 4}.liv-c5{grid-column:span 5}.liv-c6{grid-column:span 6}.liv-c7{grid-column:span 7}.liv-c8{grid-column:span 8}.liv-c9{grid-column:span 9}.liv-c12{grid-column:span 12}
.liv-side{position:sticky;top:0;align-self:start}
.liv-sec,.liv-viz{border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:var(--liv-r);background:var(--dsw-alias-bg-layer-1,var(--liv-card));padding:11px 12px;display:flex;flex-direction:column;gap:9px;min-width:0}
.liv-sec.plain{background:transparent;border:none;padding:8px 0 0;border-top:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:0}
.liv-sec.plain:first-child{border-top:none;padding-top:4px}
.liv-sec-h{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-bottom:7px;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line))}
.liv-sec-t{font-family:'Noto Serif SC','Source Han Serif SC','Songti SC','STSong','SimSun','Microsoft YaHei',Georgia,serif;font-size:15px;font-weight:700;letter-spacing:.2px;line-height:1.35}
.liv-sec.mini{padding:10px;gap:7px}
.liv-subcard{border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:var(--liv-r-sm);padding:10px;display:flex;flex-direction:column;gap:8px;min-width:0;background:var(--dsw-alias-bg-layer-1,var(--liv-card))}
.liv-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.liv-viz{padding:12px 12px 8px}
.liv-viz-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px 8px;flex-wrap:wrap}
.liv-layers{display:inline-flex;gap:6px;flex-wrap:wrap}
.liv-layer{appearance:none;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));background:var(--dsw-alias-bg-layer-1,var(--liv-card));color:var(--dsw-alias-label-secondary,var(--liv-ink-2));font:inherit;font-size:12px;padding:4px 10px;border-radius:999px;cursor:pointer;min-height:32px}
.liv-layer[aria-pressed=true]{background:var(--liv-primary-bg);border-color:var(--liv-primary-bg);color:#fff;font-weight:600}
.liv-svg{display:block;width:100%;height:auto;max-height:460px;touch-action:manipulation}
.liv-svg text{font-family:inherit;font-variant-numeric:tabular-nums}
.liv-svg .hit{cursor:pointer;outline:none}
.liv-svg .hit:focus-visible .ring{stroke:var(--liv-a-teal);stroke-width:2.2;opacity:1}
.liv-detail{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;min-height:38px;padding:9px 4px 2px;border-top:1px dashed var(--dsw-alias-border-l2,var(--liv-line))}
.liv-detail b{font-size:13px;font-weight:650;font-variant-numeric:tabular-nums}
.liv-detail .v{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--liv-a-teal)}
.liv-xlink{appearance:none;border:none;background:transparent;color:var(--dsw-alias-link,var(--liv-a-teal));font:inherit;font-size:12px;cursor:pointer;padding:4px;min-height:28px;text-decoration:underline;text-underline-offset:2px}
.liv-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--dsw-alias-border-l2,var(--liv-line));border-radius:var(--liv-r-sm);overflow:hidden;border:1px solid var(--dsw-alias-border-l2,var(--liv-line))}
.liv-fact{background:var(--dsw-alias-bg-layer-1,var(--liv-card));padding:9px 10px;min-width:0}
.liv-fact-k{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));letter-spacing:.1px}
.liv-fact-v{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:13px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;margin-top:1px}
.liv-kv{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;padding:3px 0}
.liv-k{color:var(--dsw-alias-label-secondary,var(--liv-ink-2))}
.liv-v{font-weight:650;text-align:right;font-variant-numeric:tabular-nums}
.liv-bar{height:6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,var(--liv-teal-soft));overflow:hidden;position:relative}
.liv-bar>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--liv-teal),#2b9a8c)}
.liv-bar>i.rose{background:linear-gradient(90deg,var(--liv-rose),#cf7087)}.liv-bar>i.gold{background:linear-gradient(90deg,var(--liv-gold),#bd8a2e)}.liv-bar>i.indigo{background:linear-gradient(90deg,var(--liv-indigo),#7686c9)}
.liv-bar>b{position:absolute;top:-1px;bottom:-1px;width:1.5px;background:var(--dsw-alias-label-tertiary,var(--liv-ink-3));opacity:.85}
.liv-bar-row{display:flex;flex-direction:column;gap:4px;padding:3px 0;min-width:0}
.liv-bar-row .t{display:flex;justify-content:space-between;gap:8px;font-size:12.5px}
.liv-bars2{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px}
.liv-chips{display:flex;flex-wrap:wrap;gap:6px}
.liv-chip{appearance:none;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));background:var(--dsw-alias-bg-layer-2,var(--liv-paper));color:var(--dsw-alias-label-primary,var(--liv-ink));font:inherit;font-size:12.5px;padding:5px 10px;border-radius:999px;cursor:pointer;line-height:1.2;min-height:32px}
.liv-chip:hover{border-color:var(--liv-a-teal)}
.liv-chip[aria-pressed=true]{border-color:var(--liv-a-teal);color:var(--liv-a-teal);background:var(--liv-teal-soft);font-weight:650}
.liv-btn{appearance:none;min-height:36px;padding:0 12px;border-radius:9px;font:inherit;font-size:13px;font-weight:550;cursor:pointer;line-height:1.2;border:1px solid var(--dsw-alias-border-l4,var(--liv-line));background:var(--dsw-alias-bg-layer-1,var(--liv-card));color:var(--dsw-alias-label-primary,var(--liv-ink))}
.liv-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--liv-paper));border-color:var(--dsw-alias-border-l4,var(--liv-line))}
.liv-btn[disabled]{opacity:.55;cursor:not-allowed}
.liv-btn.primary{border-color:transparent;background:var(--liv-primary-bg);color:#fff}
.liv-btn.primary:hover{background:var(--liv-primary-bg-hover)}
.liv-btn.sm{min-height:32px;padding:0 10px;font-size:12.5px;border-radius:8px}
.liv-btn.ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary,var(--liv-ink-2));padding:0 8px}
.liv-btn.ghost:hover{color:var(--dsw-alias-label-primary,var(--liv-ink));background:var(--dsw-alias-interactive-bg-hover,rgba(12,100,93,.07))}
.liv-btn.danger{color:var(--dsw-alias-state-error-primary,var(--liv-a-err))}
.liv-input,.liv-select,.liv-area{width:100%;padding:8px 10px;border-radius:9px;font:inherit;font-size:14px;border:1px solid var(--dsw-alias-border-l4,var(--liv-line));background:var(--dsw-alias-bg-layer-1,var(--liv-card));color:inherit;min-height:36px}
.liv-input::placeholder,.liv-area::placeholder{color:var(--dsw-alias-label-tertiary,var(--liv-ink-3))}
.liv-input:focus,.liv-select:focus,.liv-area:focus{outline:none;border-color:var(--liv-a-teal);box-shadow:0 0 0 3px rgba(12,100,93,.14)}
.liv-input:focus-visible,.liv-select:focus-visible,.liv-area:focus-visible{outline:2px solid var(--dsw-alias-button-primary-fill,var(--liv-teal));outline-offset:1px}
.liv-area{min-height:68px;resize:vertical;line-height:1.6}
.liv-area.tall{min-height:170px;max-height:360px}
.liv-inline{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.liv-field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary,var(--liv-ink-2));min-width:0}
.liv-check{display:inline-flex;align-items:center;gap:7px;font-size:13px;cursor:pointer;min-height:32px}
.liv-check input{width:17px;height:17px;accent-color:var(--liv-teal)}
.liv-list{display:flex;flex-direction:column;gap:0}
.liv-item{display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));font-size:13px}
.liv-item:last-child{border-bottom:none;padding-bottom:2px}
.liv-item .txt{flex:1 1 auto;min-width:0;line-height:1.55;word-break:break-word}
.liv-tag{display:inline-flex;align-items:center;min-height:22px;padding:1px 7px;border-radius:6px;font-size:12px;line-height:1.2;white-space:nowrap;background:var(--dsw-alias-bg-layer-2,var(--liv-paper));color:var(--dsw-alias-label-secondary,var(--liv-ink-2));border:1px solid transparent}
.liv-tag.ok{color:var(--dsw-alias-state-success-primary,var(--liv-a-ok));background:rgba(31,138,110,.10)}.liv-tag.warn{color:var(--liv-a-gold);background:rgba(125,86,15,.10)}.liv-tag.err{color:var(--dsw-alias-state-error-primary,var(--liv-a-err));background:rgba(161,40,29,.09)}.liv-tag.teal{color:var(--liv-a-teal);background:var(--liv-teal-soft)}.liv-tag.rose{color:var(--liv-a-rose);background:rgba(168,61,85,.10)}
.liv-err{color:var(--dsw-alias-state-error-primary,var(--liv-a-err));font-size:12.5px}.liv-ok{color:var(--dsw-alias-state-success-primary,var(--liv-a-ok));font-size:12.5px}
.liv-mono{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:12px;font-variant-numeric:tabular-nums}
.liv-log{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:12px;color:var(--dsw-alias-label-secondary,var(--liv-ink-2));display:flex;flex-direction:column;gap:2px;line-height:1.55}
.liv-log>div{white-space:pre-wrap;word-break:break-word}
.liv-plugin{padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));display:flex;flex-direction:column;gap:8px}
.liv-plugin:last-child{border-bottom:none}
.liv-plugin-top{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0}
.liv-plugin-details{flex:1 1 auto;min-width:0}
.liv-plugin-details>summary{list-style:none;cursor:pointer;min-height:32px;display:flex;align-items:center;gap:6px}
.liv-plugin-details>summary::-webkit-details-marker{display:none}
.liv-plugin-details>summary .chev{display:inline-block;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));font-size:10px;width:12px;flex:0 0 auto}
.liv-plugin-details[open]>summary .chev{transform:rotate(90deg)}
.liv-mrow{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px}
.liv-mrow .name{width:58px;color:var(--dsw-alias-label-secondary,var(--liv-ink-2))}
.liv-mrow input[type=range]{width:84px;accent-color:var(--liv-teal)}
.liv-mrow .num{width:48px;text-align:right;font-variant-numeric:tabular-nums;font-family:ui-monospace,Consolas,monospace}
.liv-mrow input[type=number]{width:68px;min-height:32px;padding:3px 6px}
.liv-details{border-top:1px solid var(--dsw-alias-border-l2,var(--liv-line));padding-top:8px}
.liv-details>summary{cursor:pointer;font-size:13px;font-weight:650;list-style:none;display:flex;align-items:center;gap:6px;min-height:34px}
.liv-details>summary::-webkit-details-marker{display:none}
.liv-details>summary::before{content:'+';display:inline-flex;width:14px;color:var(--liv-a-teal);font-family:ui-monospace,monospace}
.liv-details[open]>summary::before{content:'−'}
.liv-pulse{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.liv-stat{border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:var(--liv-r-sm);padding:9px 10px;background:var(--dsw-alias-bg-layer-1,var(--liv-card));min-width:0}
.liv-stat-k{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));display:flex;align-items:center;gap:4px}
.liv-stat-v{font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:18px;font-weight:700;line-height:1.25;color:var(--liv-a-teal);font-variant-numeric:tabular-nums}
.liv-stat.rose .liv-stat-v{color:var(--liv-a-rose)}.liv-stat.gold .liv-stat-v{color:var(--liv-a-gold)}
.liv-rowlist{display:flex;flex-direction:column;gap:6px}
.liv-world-item{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px dashed var(--dsw-alias-border-l2,var(--liv-line))}
.liv-world-item:last-child{border-bottom:none}
.liv-world-time{flex:0 0 48px;font-family:ui-monospace,Consolas,monospace;font-size:12px;color:var(--liv-a-teal);font-weight:650;padding-top:1px}
.liv-world-txt{flex:1 1 auto;min-width:0;font-size:13px;line-height:1.55}
.liv-layout-row{display:flex;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line));font-size:13px;cursor:grab;flex-wrap:wrap}
.liv-layout-row.dragging{opacity:.45}
.liv-layout-row.dragover{box-shadow:inset 0 2px 0 var(--liv-a-teal)}
.liv-drag-handle{flex:none;color:var(--liv-ink-3);font-family:ui-monospace,monospace;font-size:12px;letter-spacing:-2px;user-select:none}
.liv-layout-row:last-child{border-bottom:none}
.liv-layout-row .nm{flex:1 1 auto;min-width:0}
.liv-layout-row.hidden .nm{color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));text-decoration:line-through}
.liv-sec>summary{cursor:pointer;font-size:13px;font-weight:650;min-height:32px;display:flex;align-items:center;gap:6px;list-style:none}
.liv-sec>summary::-webkit-details-marker{display:none}
.liv-sec>summary::before{content:'+';display:inline-flex;width:14px;color:var(--liv-a-teal);font-family:ui-monospace,monospace}
.liv-sec[open]>summary::before{content:'−'}
.liv-num,.liv-fact-v,.liv-stat-v,.liv-v,.liv-world-time{font-variant-numeric:tabular-nums}
.liv-tab-enter{animation:liv-tabin .22s ease both}
@keyframes liv-tabin{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
.liv-persona{padding:0;overflow:hidden}
.liv-pcard-body{padding:11px 12px 12px;display:flex;flex-direction:column;gap:8px}
.liv-portrait{position:relative;margin:0;aspect-ratio:4/5;max-height:320px;width:100%;background:linear-gradient(160deg,var(--dsw-alias-bg-layer-2,var(--liv-teal-soft)),var(--dsw-alias-bg-layer-1,var(--liv-card)));display:flex;align-items:center;justify-content:center;overflow:hidden;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line))}
.liv-portrait img{width:100%;height:100%;object-fit:contain;display:block}
.liv-portrait-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));font-size:12.5px;width:100%;height:100%;position:relative}
.liv-portrait-letter{position:absolute;font-family:'Noto Serif SC','Source Han Serif SC','Songti SC','STSong','SimSun','Microsoft YaHei',Georgia,serif;font-size:120px;line-height:1;font-weight:700;color:var(--dsw-alias-label-primary,var(--liv-ink));opacity:.09;pointer-events:none;user-select:none}
.liv-portrait-tools{position:absolute;right:8px;bottom:8px;display:flex;gap:6px;z-index:1}
.liv-portrait-tools .liv-btn{background:var(--dsw-alias-bg-layer-1,var(--liv-card))}
.liv-pname{font-family:'Noto Serif SC','Source Han Serif SC','Songti SC','STSong','SimSun','Microsoft YaHei',Georgia,serif;font-size:21px;font-weight:700;line-height:1.25;color:var(--dsw-alias-label-primary,var(--liv-ink))}
.liv-psign{font-size:12.5px;color:var(--dsw-alias-label-secondary,var(--liv-ink-2));line-height:1.5;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.liv-pstats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.liv-pstat{border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:var(--liv-r-sm);padding:6px 7px;background:var(--dsw-alias-bg-layer-1,var(--liv-card));min-width:0}
.liv-pstat-k{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));white-space:nowrap}
.liv-pstat-v{font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.liv-pstat-v small{font-size:12px;font-weight:500;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3))}
.liv-pmeta-line{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12px;color:var(--dsw-alias-label-secondary,var(--liv-ink-2));align-items:center}
.liv-pmeta-line .today{color:var(--liv-a-rose);font-weight:700}
.liv-pstatus{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:12px;padding:6px 8px;border-radius:var(--liv-r-sm);background:var(--dsw-alias-bg-layer-2,rgba(12,100,93,.05));color:var(--dsw-alias-label-secondary,var(--liv-ink-2))}
.liv-pstatus .now{font-family:ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums;color:var(--liv-a-teal);font-weight:700}
.liv-pback-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.liv-pback-cell{position:relative;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));border-radius:var(--liv-r-sm);padding:6px 8px;padding-right:32px;min-height:48px;background:var(--dsw-alias-bg-layer-1,var(--liv-card));min-width:0}
.liv-pback-cell .k{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));display:block}
.liv-pback-cell .v{font-size:13px;font-weight:650;display:block;margin-top:2px;overflow-wrap:anywhere}
.liv-pback-cell .x{position:absolute;right:2px;top:2px;appearance:none;border:none;background:transparent;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));cursor:pointer;font-size:14px;line-height:1;width:28px;height:28px;border-radius:6px;padding:0}
.liv-pback-cell .x:hover{background:rgba(161,40,29,.10);color:var(--liv-a-rose)}
.liv-form-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.liv-pfield{display:flex;flex-direction:column;gap:3px;min-width:0;font-size:12px;color:var(--dsw-alias-label-secondary,var(--liv-ink-2))}
.liv-pfield-main{display:flex;flex-direction:column;gap:3px;flex:1 1 auto;min-width:0}
.liv-pfield-row{display:flex;align-items:flex-end;gap:8px}
.liv-pfield-row .liv-input,.liv-pfield-row .liv-select{flex:1 1 auto;min-width:0;width:100%}
.liv-pf-label{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}
.liv-pf-tag{display:inline-flex;align-items:center;min-height:20px;padding:0 5px;border-radius:4px;font-size:12px;line-height:1.2;font-weight:600;color:var(--liv-a-rose);background:rgba(168,61,85,.10);border:1px solid rgba(168,61,85,.22)}
.liv-eye{appearance:none;border:1px solid var(--dsw-alias-border-l2,var(--liv-line));background:transparent;color:var(--dsw-alias-label-tertiary,var(--liv-ink-3));border-radius:8px;width:32px;height:32px;min-width:32px;padding:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.liv-eye[aria-pressed=true]{color:var(--liv-a-teal);border-color:var(--liv-a-teal);background:var(--dsw-alias-bg-layer-2,rgba(12,100,93,.06))}
.liv-form-group{display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed var(--dsw-alias-border-l2,var(--liv-line))}
.liv-form-group:first-of-type{border-top:none;padding-top:0}
.liv-form-legend{font-size:12px;font-weight:700;color:var(--liv-a-teal);letter-spacing:.4px}
.liv-plugin-filter{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.liv-plugin-row{display:flex;align-items:center;gap:8px;min-height:36px;flex-wrap:wrap}
.liv-plugin-row .pname{font-weight:650;font-size:13px}
.liv-plugin-row .slots{display:flex;gap:3px;flex-wrap:wrap}
.liv-slot-chip{font-size:12px;padding:1px 5px;border-radius:5px;background:var(--dsw-alias-bg-layer-2,rgba(12,100,93,.06));color:var(--dsw-alias-label-secondary,var(--liv-ink-2));border:1px solid var(--dsw-alias-border-l2,var(--liv-line))}
.liv-plugin-detail{padding:8px 0 2px 18px;display:flex;flex-direction:column;gap:8px}
.liv-plugin-mode{flex:0 0 auto;font-size:12.5px;white-space:nowrap;padding:0 2px}
.liv-numfield{width:118px;flex:0 0 auto;gap:8px}
.liv-field-err{display:block;line-height:1.4;margin-top:2px}
.liv-log-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.liv-log-row{padding:7px 0;border-bottom:1px solid var(--dsw-alias-border-l2,var(--liv-line))}
.liv-log-line{display:flex;gap:8px;align-items:baseline;cursor:pointer;font-family:ui-monospace,'Cascadia Mono',Consolas,monospace;font-size:12px}
.liv-log-line .kdot{width:7px;height:7px;border-radius:50%;flex:0 0 auto;display:inline-block;margin-right:4px}
.liv-log-sum{min-width:0;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.5}
.liv-log-row.open .liv-log-sum{-webkit-line-clamp:unset;display:block;overflow:visible}
.liv-inline-msg{flex-basis:100%}
@media(max-width:1180px){.liv-c3,.liv-c5,.liv-c7{grid-column:span 6}.liv-persona{position:static}.liv-form-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:820px){.liv-grid{grid-template-columns:repeat(6,minmax(0,1fr))}.liv-c4,.liv-c7,.liv-c8,.liv-c9,.liv-c12{grid-column:span 6}.liv-c3,.liv-c5,.liv-c6{grid-column:span 3}.liv-side{position:static}}
@media(max-width:560px){.liv-grid{grid-template-columns:1fr}.liv-grid>*{grid-column:auto!important}.liv-form-grid,.liv-pback-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:420px){.liv-pulse{grid-template-columns:repeat(2,minmax(0,1fr))}.liv-facts{grid-template-columns:1fr 1fr}.liv-bars2{grid-template-columns:1fr}.liv-form-grid,.liv-pback-grid{grid-template-columns:1fr}}
@media(pointer:coarse){.liv-btn,.liv-btn.sm,.liv-tab,.liv-chip,.liv-layer,.liv-seg>button,.liv-input,.liv-select,.liv-area{min-height:44px;font-size:16px}.liv-ticon,.liv-eye,.liv-pback-cell .x{width:44px;height:44px;min-width:44px}.liv-pback-cell{padding-right:48px}.liv-check,.liv-xlink,.liv-details>summary,.liv-plugin-details>summary,.liv-sec>summary{min-height:44px}.liv-inline,.liv-chips,.liv-layer,.liv-form-grid,.liv-seg,.liv-tabs,.liv-log-tools{gap:8px}.liv-log-line{min-height:44px;padding:8px 0;align-items:center}.liv-layout-row{min-height:44px}.liv-mrow input[type=number]{min-height:44px}}
@media(prefers-reduced-motion:no-preference){.liv-bar>i{transition:width .28s cubic-bezier(.2,.7,.2,1)}}
@media(prefers-reduced-motion:reduce){.liv-root *{transition:none!important;animation:none!important}}
@media(prefers-color-scheme:dark){.liv-root{--liv-ink:#e8ecf8;--liv-ink-2:#b4bdd4;--liv-ink-3:#8b96b0;--liv-paper:#10131c;--liv-card:#171b28;--liv-line:#252c3f;--liv-line-strong:#39435c;--liv-teal:#8ea2ff;--liv-primary-bg:#4c6ef5;--liv-primary-bg-hover:#3d5be0;--liv-wash:radial-gradient(120% 90% at 100% 0%,rgba(108,124,240,.16),transparent 58%),radial-gradient(90% 70% at 0% 100%,rgba(214,91,140,.08),transparent 60%);--liv-a-teal:#9db0ff;--liv-a-rose:#f2a3c0;--liv-a-gold:#e8c07a;--liv-a-indigo:#aab7ff;--liv-a-plugin:#9fb0c9;--liv-a-ok:#7ee0c2;--liv-a-err:#ffb0a6;--liv-teal-soft:#232b47;--liv-log-turn:#9db0ff;--liv-log-persona:#e8c07a;--liv-log-proactive:#aab7ff;--liv-log-plugin:#9fb0c9;--liv-log-error:#ff9b8f;background:linear-gradient(180deg,#121622 0%,#0e111a 100%)}}
[data-theme="dark"] .liv-root,[data-mode="dark"] .liv-root,.dark .liv-root{--liv-ink:#e8ecf8;--liv-ink-2:#b4bdd4;--liv-ink-3:#8b96b0;--liv-paper:#10131c;--liv-card:#171b28;--liv-line:#252c3f;--liv-line-strong:#39435c;--liv-teal:#8ea2ff;--liv-primary-bg:#4c6ef5;--liv-primary-bg-hover:#3d5be0;--liv-wash:radial-gradient(120% 90% at 100% 0%,rgba(108,124,240,.16),transparent 58%),radial-gradient(90% 70% at 0% 100%,rgba(214,91,140,.08),transparent 60%);--liv-a-teal:#9db0ff;--liv-a-rose:#f2a3c0;--liv-a-gold:#e8c07a;--liv-a-indigo:#aab7ff;--liv-a-plugin:#9fb0c9;--liv-a-ok:#7ee0c2;--liv-a-err:#ffb0a6;--liv-teal-soft:#232b47;--liv-log-turn:#9db0ff;--liv-log-persona:#e8c07a;--liv-log-proactive:#aab7ff;--liv-log-plugin:#9fb0c9;--liv-log-error:#ff9b8f;background:linear-gradient(180deg,#121622 0%,#0e111a 100%)}
/* v0.4.2 美观补丁：蓝紫纸面底色 + 白卡 + 无衬线标题 + 窄栏防折行 + 空立绘头像圈 */
.liv-root{--liv-tone-soft:#eef2ff}
.liv-head{background:rgba(255,255,255,.9);border-bottom:1px solid var(--liv-line)}
.liv-title,.liv-sec-t,.liv-pname,.liv-portrait-letter{font-family:inherit;letter-spacing:0}
.liv-title{font-size:21px;font-weight:800}
.liv-sec-t{font-size:14.5px;font-weight:750}
.liv-pname{font-size:20px}
.liv-head::before{opacity:.55}
.liv-body{padding:16px 16px 30px}
.liv-sec,.liv-viz,.liv-subcard{border-color:var(--liv-line);box-shadow:var(--liv-shadow-1)}
.liv-sec{border-radius:var(--liv-r);background:var(--liv-card)}
.liv-viz{padding:12px 12px 6px;border-radius:18px;background:linear-gradient(180deg,#ffffff 0%,#f7f9ff 100%)}
.liv-svg{max-height:360px}
.liv-subcard{background:#fbfcff;border-radius:var(--liv-r-sm)}
.liv-subcard .liv-bars2{grid-template-columns:1fr}
.liv-sec>.liv-grid{width:100%;margin:0}
.liv-fact-v{white-space:normal;line-height:1.3}
.liv-pstats .liv-pstat,.liv-facts .liv-fact{background:#fbfcff}
.liv-tag{background:#eef2ff;border:1px solid #e1e8ff;color:var(--liv-ink-2)}
.liv-persona{border-radius:18px}
.liv-logo{background:linear-gradient(150deg,#e8edff,#f5f7ff);color:var(--liv-teal);border-color:#dfe6ff}
.liv-portrait:has(.liv-portrait-empty){aspect-ratio:auto;min-height:164px;max-height:180px;background:radial-gradient(120% 120% at 20% 0%,#e6ecff 0%,#f2f5ff 60%,#fbfcff 100%)}
.liv-portrait-empty{gap:10px;color:var(--liv-ink-3)}
.liv-portrait-empty .liv-portrait-letter{position:static;width:60px;height:60px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;line-height:1;color:#fff;opacity:1;background:linear-gradient(150deg,#6b82ff,#98a8ff);box-shadow:0 8px 18px -10px rgba(76,110,245,.65)}
.liv-btn{box-shadow:0 1px 2px rgba(30,40,80,.05)}
.liv-btn.ghost,.liv-ticon{box-shadow:none}
.liv-btn.primary{box-shadow:0 4px 12px -6px rgba(76,110,245,.6)}
.liv-chip{background:#f4f6ff;border-color:#e1e8ff}
.liv-chip[aria-pressed=true]{background:var(--liv-teal-soft);border-color:var(--liv-teal);color:var(--liv-teal)}
.liv-layer{background:#fff}
.liv-tab[aria-selected=true]{color:var(--liv-teal);border-bottom-color:var(--liv-teal)}
.liv-pstatus{background:#f3f6ff;border:1px solid #e3e9ff}
@media(prefers-color-scheme:dark){
.liv-head{background:rgba(23,27,40,.9)}
.liv-viz{background:linear-gradient(180deg,#171b28 0%,#141826 100%)}
.liv-subcard,.liv-pstats .liv-pstat,.liv-facts .liv-fact{background:#1a1f2e}
.liv-tag{background:#232b47;border-color:#2b3454;color:var(--liv-ink-2)}
.liv-logo{background:linear-gradient(150deg,#232b47,#1a2032);border-color:#2b3454}
.liv-portrait:has(.liv-portrait-empty){background:radial-gradient(120% 120% at 20% 0%,#232b47 0%,#1a2032 60%,#171b28 100%)}
.liv-chip{background:#1a1f2e;border-color:#2b3454}
.liv-layer{background:#171b28}
.liv-pstatus{background:#1c2233;border-color:#2a3350}
}
`;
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

    function pickSessionId(props, snap) {
      if (props && typeof props.sessionId === "string" && props.sessionId) return props.sessionId;
      if (snap && snap.byId && snap.ids && snap.ids.length) {
        var ids = snap.ids;
        for (var i = ids.length - 1; i >= 0; i--) {
          var row = snap.byId[ids[i]];
          if (row && row.retainedBy && row.retainedBy.mainView) return ids[i];
        }
        return ids[ids.length - 1];
      }
      return "";
    }
    function noopUseSessions() { return null; }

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

    // ── v0.4.1 人物资料字段与推算 ────────────────────────────────────────────
    var PROFILE_TEXT_KEYS = ["name", "nickname", "birthday", "zodiac", "cup", "bloodType", "hair", "eyes", "note"];
    var PROFILE_NUM_KEYS = ["age", "heightCm", "weightKg", "bustCm", "waistCm", "hipCm", "legCm", "armCm", "shoulderCm", "thighCm", "footCm"];
    var PROFILE_FIELDS = [
      { key: "name", label: "姓名", type: "text", group: "基本", placeholder: "她的名字" },
      { key: "nickname", label: "昵称", type: "text", group: "基本", placeholder: "平时怎么叫她" },
      { key: "birthday", label: "生日", type: "date", group: "基本" },
      { key: "age", label: "年龄", type: "number", group: "基本", step: 1, placeholder: "可由生日推算" },
      { key: "heightCm", label: "身高 cm", type: "number", group: "基本", step: 0.5, placeholder: "如 165" },
      { key: "weightKg", label: "体重 kg", type: "number", group: "基本", step: 0.1, placeholder: "如 52" },
      { key: "zodiac", label: "星座", type: "text", group: "基本", placeholder: "可由生日推算" },
      { key: "bloodType", label: "血型", type: "text", group: "基本", placeholder: "如 O" },
      { key: "cup", label: "罩杯", type: "text", group: "形体", placeholder: "如 C" },
      { key: "bustCm", label: "胸围 cm", type: "number", group: "形体", step: 0.1 },
      { key: "waistCm", label: "腰围 cm", type: "number", group: "形体", step: 0.1 },
      { key: "hipCm", label: "臀围 cm", type: "number", group: "形体", step: 0.1 },
      { key: "legCm", label: "腿长 cm", type: "number", group: "形体", step: 0.1 },
      { key: "armCm", label: "手长 cm", type: "number", group: "形体", step: 0.1 },
      { key: "shoulderCm", label: "肩宽 cm", type: "number", group: "形体", step: 0.1 },
      { key: "thighCm", label: "大腿围 cm", type: "number", group: "形体", step: 0.1 },
      { key: "footCm", label: "脚码 cm", type: "number", group: "形体", step: 0.1 },
      { key: "hair", label: "发色", type: "text", group: "外观", placeholder: "如 墨黑长直" },
      { key: "eyes", label: "瞳色", type: "text", group: "外观", placeholder: "如 金橙" },
      { key: "note", label: "备注 / 一句话", type: "textarea", group: "外观", placeholder: "一句签名或补充" },
    ];
    var PROFILE_FIELD_MAP = {};
    PROFILE_FIELDS.forEach(function (f) { PROFILE_FIELD_MAP[f.key] = f; });
    var PROFILE_BACK_KEYS = ["cup", "bustCm", "waistCm", "hipCm", "legCm", "armCm", "shoulderCm", "thighCm", "footCm", "bloodType", "hair", "eyes"];
    function emptyProfile() {
      var p = {};
      PROFILE_TEXT_KEYS.forEach(function (k) { p[k] = ""; });
      PROFILE_NUM_KEYS.forEach(function (k) { p[k] = null; });
      return p;
    }
    function calcAgeFromBirthday(birthday, now) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthday || ""));
      if (!m) return null;
      var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      var dt = now || new Date();
      var age = dt.getFullYear() - y;
      var before = (dt.getMonth() + 1 < mo) || (dt.getMonth() + 1 === mo && dt.getDate() < d);
      if (before) age -= 1;
      return age >= 0 && age <= 200 ? age : null;
    }
    var ZODIAC_TABLE = [[1, 20, "水瓶座"], [2, 19, "双鱼座"], [3, 21, "白羊座"], [4, 20, "金牛座"], [5, 21, "双子座"], [6, 22, "巨蟹座"], [7, 23, "狮子座"], [8, 23, "处女座"], [9, 23, "天秤座"], [10, 24, "天蝎座"], [11, 23, "射手座"], [12, 22, "摩羯座"]];
    function calcZodiacFromBirthday(birthday) {
      var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(birthday || ""));
      if (!m) return "";
      var mo = Number(m[1]), d = Number(m[2]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return "";
      var cur = ZODIAC_TABLE[mo - 1];
      if (d >= cur[1]) return cur[2];
      return ZODIAC_TABLE[(mo - 2 + 12) % 12][2];
    }
    function profileValueText(profile, key) {
      var p = profile || {};
      var f = PROFILE_FIELD_MAP[key] || { label: key, type: "text" };
      var v = p[key];
      if (v == null || v === "") return "";
      if (f.type === "number") {
        var suffix = key === "age" ? " 岁" : (key === "weightKg" ? " kg" : " cm");
        return String(v) + suffix;
      }
      return String(v);
    }
    function readPortraitFile(file, cb) {
      if (!file || !/^image\/(png|jpeg|webp)$/.test(String(file.type || ""))) { cb("只支持 PNG / JPEG / WebP 图片"); return; }
      var fr = new FileReader();
      fr.onerror = function () { cb("读取图片失败"); };
      fr.onload = function () {
        var raw = String(fr.result || "");
        if (!/^data:image\/(png|jpeg|webp);base64,/.test(raw)) { cb("图片格式不可用"); return; }
        if (raw.length <= 2.5 * 1024 * 1024 && file.size <= 1.8 * 1024 * 1024) { cb("", raw); return; }
        var img = new Image();
        img.onerror = function () { cb("图片解码失败"); };
        img.onload = function () {
          try {
            var maxDim = 1600;
            var scale = Math.min(1, maxDim / Math.max(1, img.width || maxDim), maxDim / Math.max(1, img.height || maxDim));
            var w = Math.max(1, Math.round((img.width || maxDim) * scale));
            var h = Math.max(1, Math.round((img.height || maxDim) * scale));
            var canvas = document.createElement("canvas");
            canvas.width = w; canvas.height = h;
            var g = canvas.getContext("2d");
            if (!g) { cb("浏览器不支持图片压缩"); return; }
            g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
            g.drawImage(img, 0, 0, w, h);
            var out = "", q = 0.88;
            while (q >= 0.5) {
              out = canvas.toDataURL("image/jpeg", q);
              if (Math.floor((out.length - out.indexOf(",") - 1) * 3 / 4) <= 2 * 1024 * 1024) break;
              q -= 0.08;
            }
            if (!out || Math.floor((out.length - out.indexOf(",") - 1) * 3 / 4) > 2 * 1024 * 1024) { cb("图片压缩后仍超过 2MB"); return; }
            cb("", out);
          } catch (e) { cb("图片处理失败"); }
        };
        img.src = raw;
      };
      fr.readAsDataURL(file);
    }

    // ── 潮汐首页左栏：人物卡（正面基础信息 / 背面详细数据）──────────────────
    function PersonaCard(props) {
      var st = useState({ loading: true, error: "", data: null, portrait: "", busy: false, imgErr: false, flash: "", now: Date.now() });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var fileRef = useRef(null);
      var flagChain = useRef(null);
      var pendingFocus = useRef(false);
      var frontBtnRef = useRef(null);
      var backBtnRef = useRef(null);
      var faceInit = "front";
      try { var lf = typeof localStorage !== "undefined" ? localStorage.getItem("living.personaFace") : ""; if (lf === "back") faceInit = "back"; } catch (e) { /* ignore */ }
      var faceSt = useState(faceInit);
      var face = faceSt[0], setFace = faceSt[1];

      var load = useCallback(function () {
        getJson(API + "/persona").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, error: "", data: r.body }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "人物资料不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "人物资料读取失败" }); }); });
        getJson(API + "/portrait").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { portrait: r.body.dataUrl || "", imgErr: false }); });
          }
        }).catch(function () { /* 无立绘不报错 */ });
      }, []);
      useEffect(function () { load(); }, [load]);
      useEffect(function () { var t = setInterval(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { now: Date.now() }); }); }, 60000); return function () { clearInterval(t); }; }, []);

      function flip(next) {
        pendingFocus.current = true;
        setFace(next);
        try { if (typeof localStorage !== "undefined") localStorage.setItem("living.personaFace", next); } catch (e) { /* ignore */ }
      }
      useEffect(function () {
        if (!pendingFocus.current) return;
        pendingFocus.current = false;
        var el = face === "back" ? backBtnRef.current : frontBtnRef.current;
        if (el && el.focus) el.focus();
      }, [face]);
      var profile = (s.data && s.data.profile) || emptyProfile();
      var flags = (s.data && s.data.fieldFlags) || {};

      function saveFlags(patch, okMsg) {
        set(function (p) {
          var nextFlags = Object.assign({}, (p.data && p.data.fieldFlags) || {}, patch);
          return Object.assign({}, p, { data: Object.assign({}, p.data, { fieldFlags: nextFlags }), flash: okMsg || "", error: "" });
        });
        flagChain.current = (flagChain.current || Promise.resolve()).then(function () {
          return postJson(API + "/persona", { fieldFlags: patch }).then(function (r) {
            if (!alive.current) return;
            if (r.ok && r.body && r.body.ok) {
              set(function (p) {
                var curFlags = (p.data && p.data.fieldFlags) || {};
                var srvFlags = (r.body && r.body.fieldFlags) || {};
                var merged = Object.assign({}, curFlags);
                Object.keys(patch).forEach(function (k) { merged[k] = Object.prototype.hasOwnProperty.call(srvFlags, k) ? srvFlags[k] : patch[k]; });
                return Object.assign({}, p, { data: Object.assign({}, p.data || {}, r.body, { fieldFlags: merged }), flash: okMsg || "", error: "" });
              });
            } else { set(function (p) { return Object.assign({}, p, { error: "字段开关保存失败：" + errText(r), flash: "" }); }); load(); }
          }).catch(function () {
            if (!alive.current) return;
            set(function (p) { return Object.assign({}, p, { error: "字段开关保存失败：网络错误", flash: "" }); });
            load();
          });
        });
      }
      function hideField(key) {
        saveFlags((function () { var patch = {}; patch[key] = false; return patch; })(), "已隐藏「" + ((PROFILE_FIELD_MAP[key] || {}).label || key) + "」");
      }
      function setAllFields(show) {
        var patch = {};
        PROFILE_BACK_KEYS.forEach(function (k) { patch[k] = show; });
        saveFlags(patch, show ? "已显示全部背面字段" : "已收起人物卡背面字段，并停止这些字段的注入");
      }
      function uploadPortrait(file) {
        if (s.busy) return;
        set(function (p) { return Object.assign({}, p, { busy: true, error: "", flash: "" }); });
        readPortraitFile(file, function (err, dataUrl) {
          if (!alive.current) return;
          if (err) { set(function (p) { return Object.assign({}, p, { busy: false, error: err }); }); return; }
          postJson(API + "/portrait", { dataUrl: dataUrl }).then(function (r) {
            if (!alive.current) return;
            if (r.ok && r.body && r.body.ok) {
              set(function (p) { return Object.assign({}, p, { busy: false, portrait: r.body.dataUrl || dataUrl, imgErr: false, flash: "立绘已更新", error: "" }); });
            } else set(function (p) { return Object.assign({}, p, { busy: false, error: "立绘保存失败：" + errText(r) }); });
          }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { busy: false, error: "立绘保存失败：网络错误" }); }); });
        });
      }
      function removePortrait() {
        if (s.busy) return;
        set(function (p) { return Object.assign({}, p, { busy: true, error: "", flash: "" }); });
        delJson(API + "/portrait").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { busy: false, portrait: "", imgErr: false, flash: "立绘已删除", error: "" }); });
          else set(function (p) { return Object.assign({}, p, { busy: false, error: "删除失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { busy: false, error: "删除失败：网络错误" }); }); });
      }

      var d = props.d || {};
      var ph = d.physio || {};
      var needs = ph.needs || {};
      var cyc = ph.cycle || {};
      var af = d.affect || {};
      var name = profile.name || profile.nickname || "";
      var letter = name ? name.slice(0, 1) : "她";
      var now = new Date(s.now);
      var nowText = pad2(now.getHours()) + ":" + pad2(now.getMinutes());
      var age = profile.age != null ? profile.age : calcAgeFromBirthday(profile.birthday, now);
      var zodiac = profile.zodiac || calcZodiacFromBirthday(profile.birthday);
      var isBirthdayToday = false;
      if (profile.birthday) {
        var bm = /^\d{4}-(\d{2})-(\d{2})$/.exec(profile.birthday);
        if (bm) isBirthdayToday = Number(bm[1]) === now.getMonth() + 1 && Number(bm[2]) === now.getDate();
      }
      var bodyFlags = [];
      if (num(needs.hunger) >= 65) bodyFlags.push("饿");
      if (num(needs.sleepiness) >= 65) bodyFlags.push("困");
      if (num(needs.thirst) >= 65) bodyFlags.push("渴");
      if (num(needs.fatigue) >= 65) bodyFlags.push("累");
      var moodText = (af.episode && af.episode.label) || "平静";
      var periodText = (cyc.phase && cyc.phase !== "none") ? ((PHASE_ZH[cyc.phase] || cyc.phase) + (cyc.day ? " 第" + cyc.day + "天" : "")) : "未启用";

      function frontBody() {
        return h("div", { className: "liv-pcard-body", key: "front" },
          h("div", null,
            h("div", { className: "liv-pname" }, name || "未填姓名"),
            profile.note ? h("div", { className: "liv-psign" }, profile.note) : (!name ? h("div", { className: "liv-psign" }, "在人设页补上她的资料") : null)
          ),
          h("div", { className: "liv-pstats" },
            h("div", { className: "liv-pstat" }, h("div", { className: "liv-pstat-k" }, "年龄"), h("div", { className: "liv-pstat-v" }, age != null ? String(age) : "未填", age != null ? h("small", null, " 岁") : null)),
            h("div", { className: "liv-pstat" }, h("div", { className: "liv-pstat-k" }, "身高"), h("div", { className: "liv-pstat-v" }, profile.heightCm != null ? String(profile.heightCm) : "未填", profile.heightCm != null ? h("small", null, " cm") : null)),
            h("div", { className: "liv-pstat" }, h("div", { className: "liv-pstat-k" }, "体重"), h("div", { className: "liv-pstat-v" }, profile.weightKg != null ? String(profile.weightKg) : "未填", profile.weightKg != null ? h("small", null, " kg") : null))
          ),
          h("div", { className: "liv-pmeta-line" },
            h("span", { className: isBirthdayToday ? "today" : "" }, profile.birthday ? ("生日 " + profile.birthday + (isBirthdayToday ? " · 今天" : "")) : "生日未填"),
            h("span", null, zodiac ? ("星座 " + zodiac) : "星座未填")
          ),
          h("div", { className: "liv-pstatus" },
            h("span", { className: "now" }, nowText),
            h("span", null, "情绪 " + moodText),
            h("span", null, "身体 " + (bodyFlags.length ? bodyFlags.join(" / ") : "平稳")),
            h("span", null, "生理期 " + periodText)
          ),
          h("div", { className: "liv-inline" },
            h("button", { ref: frontBtnRef, type: "button", className: "liv-btn sm ghost", "aria-label": "查看详细数据", onClick: function () { flip("back"); } }, "⌄ 详细数据"),
            s.flash ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.flash) : null
          )
        );
      }
      function backBody() {
        var shown = PROFILE_BACK_KEYS.filter(function (k) { return flags[k] !== false; });
        return h("div", { className: "liv-pcard-body", key: "back" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "详细数据"),
            h("span", { className: "liv-inline", style: { gap: 4 } },
              h("button", { type: "button", className: "liv-btn sm ghost", onClick: function () { setAllFields(true); } }, "显示全部"),
              h("button", { type: "button", className: "liv-btn sm ghost", onClick: function () { setAllFields(false); } }, "收起全部")
            )
          ),
          shown.length ? h("div", { className: "liv-pback-grid" }, shown.map(function (k) {
            var f = PROFILE_FIELD_MAP[k] || { label: k };
            var txt = profileValueText(profile, k);
            return h("div", { key: k, className: "liv-pback-cell" },
              h("span", { className: "k" }, f.label),
              h("span", { className: "v" }, txt || "未填"),
              h("button", { type: "button", className: "x", title: "隐藏此项", "aria-label": "隐藏字段 " + f.label, onClick: function () { hideField(k); } }, "×")
            );
          })) : h("div", { className: "liv-note" }, "背面字段已全部收起，点「显示全部」恢复。"),
          h("div", { className: "liv-inline" },
            h("button", { ref: backBtnRef, type: "button", className: "liv-btn sm ghost", "aria-label": "返回正面", onClick: function () { flip("front"); } }, "⌃ 返回"),
            s.flash ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.flash) : null
          )
        );
      }

      return h("section", { className: "liv-sec liv-persona liv-c4 liv-side", "aria-label": "人物卡" },
        h("div", { className: "liv-portrait" },
          (s.portrait && !s.imgErr)
            ? h("img", { src: s.portrait, alt: (name || "她") + "的立绘", onError: function () { set(function (p) { return Object.assign({}, p, { imgErr: true }); }); } })
            : h("div", { className: "liv-portrait-empty" },
                h("span", { className: "liv-portrait-letter", "aria-hidden": "true" }, letter),
                h("span", null, s.loading ? "读取立绘…" : (s.imgErr ? "立绘加载失败，可重新上传" : "未设置立绘"))
              ),
          h("div", { className: "liv-portrait-tools" },
            h("input", {
              ref: fileRef, type: "file", className: "liv-sr", tabIndex: -1, "aria-hidden": "true",
              accept: "image/png,image/jpeg,image/webp",
              onChange: function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) uploadPortrait(f); }
            }),
            h("button", {
              type: "button", className: "liv-btn sm", disabled: s.busy,
              "aria-label": s.portrait ? "更换立绘" : "上传立绘",
              onClick: function () { if (fileRef.current) fileRef.current.click(); }
            }, s.busy ? "处理中…" : (s.portrait ? "更换立绘" : "上传立绘")),
            s.portrait ? h("button", { type: "button", className: "liv-btn sm ghost danger", disabled: s.busy, onClick: removePortrait }, "删除立绘") : null
          )
        ),
        s.error ? h("div", { className: "liv-err", role: "alert", style: { padding: "8px 12px 0" } }, s.error) : null,
        face === "back" ? backBody() : frontBody()
      );
    }

    function Bar(props) {
      var tone = props.tone || "";
      var v = clamp01(props.value);
      return h("div", { className: "liv-bar-row" },
        h("div", { className: "t" },
          h("span", { className: "liv-k" }, props.label),
          h("span", { className: "liv-v", style: { fontSize: 12 } }, props.text != null ? props.text : pct(v))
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
      var st = useState({ loading: true, data: null, error: "", tab: "tide", modeErr: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionsHook = (props && typeof props.useSessions === "function") ? props.useSessions : noopUseSessions;
      var sessionsSnap = sessionsHook(function (s) { return s; });
      var sessionId = pickSessionId(props, sessionsSnap);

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
        postJson(API + "/mode", { sessionId: sessionId, mode: mode }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { modeErr: "" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { modeErr: "切换模式失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { modeErr: "切换模式失败：网络错误" }); }); });
      }
      function resetSession() {
        if (!sessionId) return Promise.reject(new Error("当前没有会话"));
        return postJson(API + "/reset", { sessionId: sessionId }).then(function (r) {
          load();
          if (r.ok && r.body && r.body.ok) return true;
          throw new Error(errText(r));
        }, function () { load(); throw new Error("网络错误"); });
      }
      function focusTab(id) {
        if (typeof document === "undefined") return;
        var el = document.getElementById("liv-tab-" + id);
        if (el && el.focus) el.focus();
      }
      function onTabKey(e, index) {
        var next = -1;
        if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (e.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        var id = tabs[next].id;
        set(function (p) { return Object.assign({}, p, { tab: id }); });
        focusTab(id);
      }

      var d = s.data;
      var tab = s.tab;
      var tabs = (d && Array.isArray(d.panels) && d.panels.length)
        ? d.panels.filter(function (p) { return p.visible !== false; }).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
        : BUILTIN_TABS.map(function (id, i) { return { id: id, label: TAB_LABELS[id], order: i }; });
      if (tabs.length && tabs.every(function (t) { return t.id !== tab; })) tab = tabs[0].id;
      useEffect(function () {
        if (d && tab !== s.tab) set(function (p) { return Object.assign({}, p, { tab: tab }); });
      }, [d, tab, s.tab]);
      var mode = d ? (d.mode || d.defaultMode) : "daily";
      var body = null;
      if (tab === "memory") body = h(MemoryTab, { key: "memory", sessionId: sessionId, mode: mode });
      else if (tab === "proactive") body = h(ProactiveTab, { key: "proactive", sessionId: sessionId });
      else if (tab === "self") body = h(SelfTab, { key: "self", sessionId: sessionId });
      else if (tab === "plugins") body = h(PluginsTab, { key: "plugins", sessionId: sessionId, mode: mode, onOpenPluginPage: function (id) { var full = id.indexOf("plugin:") === 0 ? id : "plugin:" + id; set(function (p) { return Object.assign({}, p, { tab: full }); }); } });
      else if (tab === "settings") body = h(SettingsTab, { key: "settings", sessionId: sessionId, onReset: resetSession, onReload: load });
      else if (tab === "log") body = h(LogTab, { key: "log" });
      else if (tab.indexOf("plugin:") === 0) body = h(PluginPage, { key: tab, panelId: tab, sessionId: sessionId });
      else if (tab !== "persona" && tab !== "world") body = h(TideTab, { key: "tide", sessionId: sessionId, onOpenLog: function () { set(function (p) { return Object.assign({}, p, { tab: "log" }); }); } });

      var status = s.error ? s.error
        : d ? ("已连接，" + (sessionId ? "会话 " + sessionId.slice(0, 8) : "无会话") + "，第 " + (d.turn || 0) + " 轮")
        : (sessionId ? "连接中" : "当前没有会话");

      return h("div", { className: "liv-root", "data-living-panel": "1" },
        h("div", { className: "liv-head" },
          h("div", { className: "liv-headrow" },
            h("div", { className: "liv-logo" }, h(Icon)),
            h("div", { className: "liv-grow", style: { minWidth: 0 } },
              h("div", { className: "liv-title", role: "heading", "aria-level": 1 }, LABEL_PANEL, h("span", { className: "liv-ver" }, "v" + ((d && d.version) || "0.4.1.1"))),
              h("div", { className: "liv-statusline", title: status, role: "status", "aria-live": "polite" },
                h("span", { className: "liv-dot" + (s.error ? " bad" : ""), "aria-hidden": "true" }),
                h("span", null, status)
              )
            ),
            h(Segmented, {
              label: "本会话模式",
              value: mode,
              options: [{ value: "daily", label: "日常" }, { value: "roleplay", label: "角色扮演" }, { value: "girlfriend", label: "女友" }],
              onChange: setMode,
            }),
            h("button", { type: "button", className: "liv-ticon", title: "刷新", "aria-label": "刷新", onClick: load },
              h("svg", { width: 15, height: 15, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", "aria-hidden": "true" },
                h("path", { d: "M13.2 8a5.2 5.2 0 1 1-1.5-3.7" }), h("path", { d: "M13.4 2.6v2.6h-2.6" })
              )
            )
          ),
          s.modeErr ? h("div", { className: "liv-err", role: "alert", style: { paddingBottom: 6 } }, s.modeErr) : null,
          h("div", { className: "liv-tabs", role: "tablist", "aria-label": "潮汐面板页签" },
            tabs.map(function (t, i) {
              var selected = tab === t.id;
              return h("button", {
                key: t.id, id: "liv-tab-" + t.id, type: "button", role: "tab", className: "liv-tab",
                "aria-selected": selected ? "true" : "false",
                "aria-controls": "liv-tabpanel",
                tabIndex: selected ? 0 : -1,
                onClick: function () { set(function (p) { return Object.assign({}, p, { tab: t.id }); }); },
                onKeyDown: function (e) { onTabKey(e, i); },
              }, t.label);
            })
          )
        ),
        h("div", { className: "liv-body", id: "liv-tabpanel", role: "tabpanel", tabIndex: 0, "aria-labelledby": "liv-tab-" + tab },
          s.error && !d ? h("div", { className: "liv-err", role: "alert", style: { paddingTop: 12 } }, s.error) : null,
          d ? body : null,
          d ? h("div", { key: "persona-panel", style: { display: tab === "persona" ? "" : "none" }, "aria-hidden": tab === "persona" ? undefined : "true" }, h(PersonaTab, { key: "persona" })) : null,
          d ? h("div", { key: "world-panel", style: { display: tab === "world" ? "" : "none" }, "aria-hidden": tab === "world" ? undefined : "true" }, h(WorldTab, { key: "world", sessionId: sessionId, mode: mode })) : null
        )
      );
    }

    // ── 潮汐盘（核心交互可视化）────────────────────────────────────────────
    var AXES = [
      { key: "valence", label: "愉悦", layer: "mood", tone: "rose", val: function (d) { return clamp01((num(d.affect && d.affect.core && d.affect.core.valence) + 1) / 2); },
        base: function (d) { return clamp01((num(d.affect && d.affect.baseline && d.affect.baseline.valence) + 1) / 2); }, signed: true, hint: "心情好坏，来自事件与激素" },
      { key: "arousal", label: "唤醒", layer: "mood", tone: "rose", val: function (d) { return clamp01(d.affect && d.affect.core && d.affect.core.arousal != null ? d.affect.core.arousal : 0.15); },
        base: function (d) { return clamp01(d.affect && d.affect.baseline && d.affect.baseline.arousal != null ? d.affect.baseline.arousal : 0.15); }, hint: "兴奋或紧张的激活程度" },
      { key: "control", label: "掌控", layer: "mood", tone: "rose", val: function (d) { return clamp01(d.affect && d.affect.core && d.affect.core.control != null ? d.affect.core.control : 0.5); },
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
    var GROUP_COLOR = { cycle: "var(--liv-rose)", stress: "var(--liv-gold)", mood: "var(--liv-teal)", drive: "var(--liv-indigo)", custom: "var(--liv-a-plugin)" };
    var GROUP_ZH = { cycle: "周期", stress: "应激", mood: "情绪", drive: "代谢", custom: "自定义" };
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
      var detailText = "";
      if (sel && sel.type === "axis") {
        var ax = AXES.filter(function (x) { return x.key === sel.key; })[0];
        if (ax) {
          var i = AXES.indexOf(ax);
          var v = curVals[i], b = baseVals[i];
          var rawVal = v * 100, baseRaw = b * 100;
          detailText = ax.label + " " + Math.round(rawVal) + "%";
          detail = h("div", { className: "liv-detail" },
            h("b", null, ax.label),
            h("span", { className: "v", style: { color: "var(--liv-" + (ax.tone === "teal" ? "teal" : ax.tone === "gold" ? "gold" : ax.tone === "indigo" ? "indigo" : "rose") + ")" } }, Math.round(rawVal) + "%"),
            h("span", { className: "liv-meta" }, "底色 " + Math.round(baseRaw) + "%，" + (rawVal - baseRaw >= 0 ? "高 " : "低 ") + Math.abs(Math.round(rawVal - baseRaw)) + " 点"),
            h("span", { className: "liv-sub", style: { flex: 1, minWidth: 120 } }, ax.hint),
            h("button", { type: "button", className: "liv-xlink", onClick: function () { set(function (p) { return Object.assign({}, p, { sel: null, pinned: false }); }); } }, "收起")
          );
        }
      } else if (sel && sel.type === "hormone") {
        var hk = sel.key;
        var g = HORMONE_GROUP[hk] || "custom";
        detailText = (labels[hk] || hk) + " " + Math.round(clamp01(hormone[hk]) * 100) + "%";
        detail = h("div", { className: "liv-detail" },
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
        var pad = typeof padRaw === "string" ? padRaw : (padRaw && typeof padRaw === "object" ? (padRaw.label || ("愉悦 " + sign(padRaw.pleasure, 2) + "，唤醒 " + sign(padRaw.arousal, 2) + "，掌控 " + sign(padRaw.dominance, 2))) : String(padRaw || ""));
        var maskOn = ep.outer && ep.inner && ep.outer !== ep.inner;
        detailText = "此刻 " + (ep.label || "");
        detail = h("div", { className: "liv-detail" },
          h("b", null, ep.label ? ep.label + (ep.intensity != null ? " " + Math.round(num(ep.intensity) * 100) + "%" : "") : "此刻"),
          maskOn ? h("span", { className: "liv-meta" }, "嘴上「" + ep.outer + "」，心里「" + ep.inner + "」") : null,
          pad ? h("span", { className: "liv-meta" }, pad) : null,
          h("span", { className: "liv-sub", style: { flex: 1, minWidth: 130 } }, "点或悬停图中节点看明细"),
          h("span", { className: "liv-meta" }, "合意度 " + sign(occ.desirability, 1) + "，值得称赞 " + sign(occ.praiseworthiness, 1) + "，吸引力 " + sign(occ.appealingness, 1) + "，确定感 " + sign(occ.certainty, 1))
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
                onClick: function () { set(function (p) { return p.layer === o.value ? p : Object.assign({}, p, { layer: o.value, sel: null, pinned: false }); }); },
              }, o.label);
            })
          ),
          h("span", { className: "liv-meta" }, "实线=此刻，虚线=底色")
        ),
        h("svg", {
          className: "liv-svg", viewBox: "0 0 360 420", role: "group",
          "aria-label": "潮汐盘：八轴状态雷达、" + hKeys.length + " 项激素柱与二十四小时情绪潮位",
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
              h("circle", { cx: pv[0], cy: pv[1], r: 4.2, fill: toneColor, stroke: "var(--dsw-alias-bg-layer-1,var(--liv-card))", strokeWidth: 1.5 }),
              h("circle", { className: "ring", cx: pl[0], cy: pl[1], r: 17, fill: "transparent", stroke: selected ? toneColor : "transparent", strokeWidth: selected ? 1.5 : 0, opacity: 0.55 }),
              h("text", { x: pl[0], y: pl[1] - 2, textAnchor: "middle", dominantBaseline: "middle", fontSize: 11, fontWeight: selected ? 700 : 500, fill: active ? "var(--dsw-alias-label-primary,#1d1d1f)" : "var(--dsw-alias-label-tertiary,#636366)" }, a.label),
              h("text", { x: pl[0], y: pl[1] + 10, textAnchor: "middle", dominantBaseline: "middle", fontSize: 9.5, fill: "var(--dsw-alias-label-tertiary,#636366)" }, Math.round(curVals[i] * 100))
            );
          }),
          // 中心点
          h("circle", { cx: CX, cy: CY, r: 2.5, fill: "var(--dsw-alias-label-tertiary,#8e8e93)" }),
          // 分隔线
          h("line", { x1: 14, y1: 272, x2: 346, y2: 272, stroke: "var(--dsw-alias-border-l2,#e5e5ea)", strokeWidth: 1 }),
          h("text", { x: 14, y: 287, fontSize: 10.5, fill: "var(--dsw-alias-label-secondary,#515154)" }, "激素 " + hKeys.length + " 项"),
          h("text", { x: 346, y: 287, fontSize: 10, textAnchor: "end", fill: "var(--dsw-alias-label-tertiary,#8e8e93)" }, layer === "hormone" ? "焦点：激素" : "分组：周期 圆角 / 应激 微圆 / 代谢 直角 / 情绪 圆角"),
          // 激素柱
          h("g", { style: { opacity: hormActive() ? 1 : 0.3 } },
            hKeys.map(function (k, i) {
              var x = colX0 + i * colStep;
              var v = clamp01(hormone[k]);
              var gh = v * 42;
              var g = HORMONE_GROUP[k] || "custom";
              var selected = sel && sel.type === "hormone" && sel.key === k;
              return h("g", {
                key: "h" + k, className: "hit", tabIndex: hormActive() ? 0 : -1, role: "button",
                "aria-label": (labels[k] || k) + "，分组 " + (GROUP_ZH[g] || g) + " " + Math.round(v * 100) + "%",
                "aria-pressed": selected ? "true" : "false",
                style: { pointerEvents: hormActive() ? "auto" : "none" },
                onMouseEnter: function () { hover({ type: "hormone", key: k }); },
                onMouseLeave: function () { leave({ type: "hormone", key: k }); },
                onClick: function () { toggle({ type: "hormone", key: k }); },
                onKeyDown: function (e) { onKey(e, { type: "hormone", key: k }); },
              },
                h("rect", { x: x, y: 318, width: colW, height: 44, rx: 3, fill: "var(--dsw-alias-bg-layer-2,#f2f2f7)" }),
                h("rect", { x: x, y: 362 - Math.max(2, gh), width: colW, height: Math.max(2, gh), rx: g === "drive" ? 0 : (g === "stress" ? 1 : 3), fill: GROUP_COLOR[g], opacity: selected ? 1 : 0.82 }),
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
            ? h("circle", { cx: 342, cy: (394 - lastCurve * 14).toFixed(1), r: 3.4, fill: "var(--liv-gold)", stroke: "var(--dsw-alias-bg-layer-1,var(--liv-card))", strokeWidth: 1.2 })
            : null
        ),
        detail,
        h("span", { className: "liv-sr", "aria-live": "polite" }, ui.pinned ? detailText : "")
      );
    }

    // ── 页签：潮汐 ──────────────────────────────────────────────────────────
    function TideTab(props) {
      var st = useState({ loading: true, error: "", d: null, evType: "被夸", evInt: 2, msg: "", evErr: "", evBusy: false });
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
        if (!sessionId || s.evBusy) return;
        var evType = s.evType;
        var rawInt = String(s.evInt == null ? "" : s.evInt).trim();
        var evNum = rawInt === "" ? NaN : Number(rawInt);
        if (!Number.isFinite(evNum) || evNum < 1 || evNum > 5) {
          set(function (p) { return Object.assign({}, p, { evErr: "事件强度需为 1–5 之间的数字", msg: "" }); });
          return;
        }
        set(function (p) { return Object.assign({}, p, { evBusy: true, msg: "", evErr: "" }); });
        postJson(API + "/physio/event", { sessionId: sessionId, type: evType, intensity: evNum }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { evBusy: false, msg: "已记下「" + evType + "」", evErr: "" }); }); load(); }
          else set(function (p) { return Object.assign({}, p, { evBusy: false, evErr: "记录失败：" + errText(r), msg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { evBusy: false, evErr: "记录失败：网络错误", msg: "" }); }); });
      }

      if (s.loading && !s.d) return h("div", { className: "liv-grid" }, h("div", { className: "liv-c12 liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中"));
      if (s.error && !s.d) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载")
        )
      );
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
        { k: "体温", v: (Math.round(num(vit.tempC, 36.5) * 10) / 10) + "℃" },
        { k: "心率", v: Math.round(num(vit.heartRate, 0)) + " 次/分" },
        { k: "安全感", v: Math.round(num(af.security, 50)) + " / 100" },
        { k: "回速", v: bv.delay != null ? pct(bv.delay) : "—" },
        { k: "话量", v: bv.verbosity != null ? pct(bv.verbosity) : "—" },
      ];

      var right = h("div", { className: "liv-c8" },
        h("div", { className: "liv-grid" },
          h("div", { className: "liv-c12" }, h(TideViz, { d: d })),

          h("section", { className: "liv-sec liv-c6" },
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "此刻"), h("span", { className: "liv-meta" }, reg.active ? ("正在平复，至 " + hhmm(reg.until)) : (ep.label || "平静"))),
            d.tideLine ? h("div", { className: "liv-note", style: { color: "var(--dsw-alias-label-primary)", whiteSpace: "pre-wrap" } }, d.tideLine) : h("div", { className: "liv-note" }, "还没有潮汐行"),
            flux.length ? h("div", { className: "liv-chips" }, flux.map(function (x, i) { return h("span", { key: i, className: "liv-tag" }, String(x)); })) : null,
            h("div", { className: "liv-bars2" },
              h(Bar, { label: "掌控", value: core.control, marker: base.control, text: pct(core.control) }),
              h(Bar, { label: "唤醒", value: core.arousal, marker: base.arousal, text: pct(core.arousal), tone: "rose" }),
              h(Bar, { label: "黏人", value: bv.cling, tone: "gold", text: pct(bv.cling) }),
              h(Bar, { label: "想找他", value: bv.urge, tone: "gold", text: pct(bv.urge) })
            )
          ),

          h("section", { className: "liv-sec liv-c6" },
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "需求与体征"), h("span", { className: "liv-meta" }, "实时模拟读数")),
            h("div", { className: "liv-facts" },
              facts.map(function (f) { return h("div", { key: f.k, className: "liv-fact" }, h("div", { className: "liv-fact-k" }, f.k), h("div", { className: "liv-fact-v" }, f.v)); })
            ),
            h("div", { className: "liv-bars2" },
              h(Bar, { label: "精力", value: num(needs.energy) / 100, tone: "teal", text: Math.round(num(needs.energy)) + "/100" }),
              h(Bar, { label: "饿", value: num(needs.hunger) / 100, tone: "gold", text: Math.round(num(needs.hunger)) + "/100" }),
              h(Bar, { label: "困", value: num(needs.sleepiness) / 100, tone: "indigo", text: Math.round(num(needs.sleepiness)) + "/100" }),
              h(Bar, { label: "渴", value: num(needs.thirst) / 100, tone: "teal", text: Math.round(num(needs.thirst)) + "/100" })
            )
          ),

          h("section", { className: "liv-sec liv-c12" },
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "九维情绪、需求与三轴"), h("span", { className: "liv-meta" }, "九维 / 身体 / 需求轴")),
            h("div", { className: "liv-grid" },
              h("div", { className: "liv-c4 liv-subcard" },
                h("div", { className: "liv-form-legend" }, "九维情绪"),
                h("div", { className: "liv-bars2" },
                  Object.keys(DIM_ZH).map(function (k) { return h(Bar, { key: k, label: DIM_ZH[k], value: dims[k], tone: "rose", text: pct(dims[k]) }); })
                )
              ),
              h("div", { className: "liv-c4 liv-subcard" },
                h("div", { className: "liv-form-legend" }, "身体需求"),
                h("div", { className: "liv-bars2" },
                  ["energy", "sleepiness", "sleepDebt", "hunger", "thirst", "fatigue", "pain", "libido", "sensitivity"].map(function (k) {
                    var zh = { energy: "精力", sleepiness: "困意", sleepDebt: "睡眠债", hunger: "饥饿", thirst: "口渴", fatigue: "疲劳", pain: "疼痛", libido: "性欲", sensitivity: "敏感度" }[k];
                    var isDebt = k === "sleepDebt";
                    return h(Bar, { key: k, label: zh, value: isDebt ? num(needs[k]) / 6 : num(needs[k]) / 100, tone: "teal", text: isDebt ? (num(needs[k]).toFixed(1) + " 小时") : (Math.round(num(needs[k])) + "/100") });
                  })
                )
              ),
              h("div", { className: "liv-c4 liv-subcard" },
                h("div", { className: "liv-form-legend" }, "需求三轴"),
                de && de.axes ? h("div", null,
                  h("div", { className: "liv-note", style: { marginBottom: 6 } }, de.want ? ("想要：" + (de.reason || "") + "，强度 " + num(de.intensity).toFixed(2)) : "暂无强需求"),
                  h("div", { className: "liv-bars2" },
                    h(Bar, { label: "回应欲", value: num(de.axes.respond) / 100, tone: "indigo", text: Math.round(num(de.axes.respond)) + "/100" }),
                    h(Bar, { label: "探索欲", value: num(de.axes.explore) / 100, tone: "indigo", text: Math.round(num(de.axes.explore)) + "/100" }),
                    h(Bar, { label: "被需要", value: num(de.axes.needed) / 100, tone: "indigo", text: Math.round(num(de.axes.needed)) + "/100" })
                  )
                ) : h("div", { className: "liv-note" }, "暂无需求轴数据")
              )
            )
          ),

          h("section", { className: "liv-sec liv-c6" },
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "最近事件"), h("span", { className: "liv-meta" }, events.length + " 条")),
            events.length ? h("div", { className: "liv-chips" },
              events.slice().reverse().map(function (e, i) {
                return h("span", { key: i, className: "liv-tag", title: dateStr(e.at) }, hhmm(e.at) + " " + (e.type || "") + " ×" + (e.intensity || 1));
              })
            ) : h("div", { className: "liv-note" }, "还没有事件"),
            h("div", { className: "liv-inline" },
              h("label", { className: "liv-field", style: { flex: "0 1 120px" } },
                h("span", null, "记一次事件"),
                h("select", { className: "liv-select", value: s.evType, disabled: s.evBusy, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { evType: v, msg: "", evErr: "" }); }); } },
                  ["被夸", "安慰", "亲近", "开心", "感谢", "想念", "被批评", "被冷落", "争吵", "性高潮", "运动", "休息", "饿了", "渴了", "痛"].map(function (t) { return h("option", { key: t, value: t }, t); })
                )
              ),
              h("label", { className: "liv-field", style: { width: 62 } },
                h("span", null, "强度 1–5"),
                h("input", { className: "liv-input", type: "number", min: 1, max: 5, step: 1, disabled: s.evBusy, value: s.evInt, "aria-label": "事件强度 1–5", "aria-invalid": s.evErr ? "true" : "false", "aria-describedby": s.evErr ? "liv-ev-err" : undefined, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { evInt: v, msg: "", evErr: "" }); }); } })
              ),
              h("button", { type: "button", className: "liv-btn", style: { alignSelf: "flex-end" }, disabled: s.evBusy, onClick: recordEvent }, s.evBusy ? "记录中…" : "记录事件"),
              s.msg ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite", style: { alignSelf: "flex-end", paddingBottom: 6 } }, s.msg) : null,
              s.evErr ? h("span", { id: "liv-ev-err", className: "liv-err", role: "alert", style: { alignSelf: "flex-end", paddingBottom: 6 } }, s.evErr) : null
            )
          ),

          h("section", { className: "liv-sec liv-c6" },
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "自定义激素"), h("span", { className: "liv-meta" }, customH.length + " / 12 · 在设置页管理")),
            customH.length ? h("div", { className: "liv-bars2" }, customBars) : h("div", { className: "liv-note" }, "还没有自定义激素。在设置页添加后，下一次潮汐推进时生效。")
          ),

          d.thinkingPreview ? h("section", { className: "liv-sec liv-c12" },
            h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "上一轮内心")),
            h("div", { className: "liv-note", style: { whiteSpace: "pre-wrap" } }, d.thinkingPreview)
          ) : null
        )
      );

      return h("div", { className: "liv-grid liv-tab-enter" },
        s.error ? h("div", { className: "liv-c12 liv-err", role: "alert" }, s.error) : null,
        props.onOpenLog ? h("div", { className: "liv-c12 liv-toolbar" },
          h("span", { className: "liv-meta" }, "潮汐读数每 6 秒自动刷新"),
          h("button", { type: "button", className: "liv-btn sm ghost", onClick: props.onOpenLog }, "查看运行日志")
        ) : null,
        h(PersonaCard, { d: d }),
        right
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
        loading: true, error: "", d: null, text: "", kind: "claim", important: false,
        ptext: "", pby: "user", pdue: "",
        workType: "all", wtext: "", wtype: "fact", wscene: "", wimportant: false,
        impBusy: false, impRes: null, feed: {}, feedBusy: "",
        editId: "", editScope: "", editText: "", editBusy: false,
      });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = props.sessionId;

      function setFb(area, patch) {
        set(function (p) {
          var feed = Object.assign({}, p.feed || {});
          feed[area] = Object.assign({}, feed[area] || {}, patch);
          return Object.assign({}, p, { feed: feed });
        });
      }
      function feedback(area, id) {
        var f = (s.feed || {})[area] || {};
        if (f.error) return h("div", { id: id || undefined, className: "liv-err", role: "alert" }, f.error);
        if (f.msg) return h("div", { className: "liv-ok", role: "status", "aria-live": "polite" }, f.msg);
        return null;
      }
      function clearFb(area) {
        set(function (p) {
          if (!p.feed || !p.feed[area]) return p;
          var feed = Object.assign({}, p.feed);
          feed[area] = { msg: "", error: "" };
          return Object.assign({}, p, { feed: feed });
        });
      }

      var load = useCallback(function () {
        if (!sessionId) { set(function (p) { return Object.assign({}, p, { loading: false, error: "当前没有会话" }); }); return; }
        getJson(API + "/memory?sessionId=" + encodeURIComponent(sessionId)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, error: "", d: r.body }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "记忆数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); }, [load]);

      function post(path, body, ok, after, area) {
        area = area || "top";
        if (s.feedBusy) return;
        set(function (p) {
          var feed = Object.assign({}, p.feed || {});
          feed[area] = { msg: "", error: "" };
          return Object.assign({}, p, { feed: feed, feedBusy: area, error: "" });
        });
        postJson(API + path, Object.assign({ sessionId: sessionId }, body)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) {
              var feed = Object.assign({}, p.feed || {});
              feed[area] = { msg: ok, error: "" };
              return Object.assign({}, p, { feed: feed, feedBusy: "", error: "", msg: "" });
            });
            if (after) after(r.body);
            load();
          } else set(function (p) {
            var feed = Object.assign({}, p.feed || {});
            feed[area] = { msg: "", error: "操作失败：" + errText(r) };
            return Object.assign({}, p, { feed: feed, feedBusy: "", msg: "" });
          });
        }).catch(function () {
          if (!alive.current) return;
          set(function (p) {
            var feed = Object.assign({}, p.feed || {});
            feed[area] = { msg: "", error: "网络错误" };
            return Object.assign({}, p, { feed: feed, feedBusy: "", msg: "" });
          });
        });
      }
      function addMemory() {
        var text = String(s.text || "").trim();
        if (!text) { setFb("char", { msg: "", error: "请先填写要让她记住的内容" }); return; }
        post("/memory/add", { text: text, kind: s.kind, important: !!s.important }, "已记住", function () { set(function (p) { return Object.assign({}, p, { text: "" }); }); }, "char");
      }
      function addWork() {
        var text = String(s.wtext || "").trim();
        if (!text) { setFb("work", { msg: "", error: "请先填写工作记忆内容" }); return; }
        post("/memory/add", { scope: "work", text: text, type: s.wtype, scene: String(s.wscene || "").trim(), important: !!s.wimportant }, "已记进工作记忆", function () { set(function (p) { return Object.assign({}, p, { wtext: "", wscene: "", wimportant: false }); }); }, "work");
      }
      function startCorrect(x, scope) {
        setFb("correct", { msg: "", error: "" });
        set(function (p) { return Object.assign({}, p, { editId: x.id, editScope: scope, editText: x.text || "" }); });
      }
      function cancelCorrect() {
        setFb("correct", { msg: "", error: "" });
        set(function (p) { return Object.assign({}, p, { editId: "", editScope: "", editText: "" }); });
      }
      function submitCorrect() {
        if (s.editBusy) return;
        var text = String(s.editText || "").trim();
        if (!text) { setFb("correct", { msg: "", error: "请填写纠正后的内容" }); return; }
        if (!sessionId) { setFb("correct", { msg: "", error: "当前没有会话，无法纠正" }); return; }
        var scope = s.editScope === "work" ? "work" : "character";
        var area = scope === "work" ? "work" : "char";
        setFb("correct", { msg: "", error: "" });
        set(function (p) { return Object.assign({}, p, { editBusy: true }); });
        postJson(API + "/memory/correct", { sessionId: sessionId, id: s.editId, text: text, scope: scope }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { editBusy: false, editId: "", editScope: "", editText: "" }); });
            setFb(area, { msg: "已纠正这条记忆", error: "" });
            load();
          } else {
            set(function (p) { return Object.assign({}, p, { editBusy: false }); });
            setFb("correct", { msg: "", error: "纠正失败：" + errText(r) });
          }
        }).catch(function () {
          if (!alive.current) return;
          set(function (p) { return Object.assign({}, p, { editBusy: false }); });
          setFb("correct", { msg: "", error: "纠正失败：网络错误" });
        });
      }
      function correctEditor() {
        var err = s.feed && s.feed.correct && s.feed.correct.error;
        return h("div", { className: "liv-stack", style: { width: "100%", marginTop: 6 } },
          h("textarea", {
            className: "liv-area", rows: 2, autoFocus: true, maxLength: 500, disabled: s.editBusy,
            "aria-label": "纠正后的内容", "aria-invalid": err ? "true" : "false", "aria-describedby": err ? "liv-mem-correct-err" : undefined,
            value: s.editText,
            onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { editText: v }); }); setFb("correct", { msg: "", error: "" }); },
          }),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn sm primary", disabled: s.editBusy, onClick: submitCorrect }, s.editBusy ? "保存中…" : "保存纠正"),
            h("button", { type: "button", className: "liv-btn sm ghost", disabled: s.editBusy, onClick: cancelCorrect }, "取消"),
            h("span", { className: "liv-meta" }, s.editScope === "work" ? "旧条作废，新条记为你说的" : "陈述会新建一条并作废旧条；经历直接替换原文")
          ),
          feedback("correct", "liv-mem-correct-err")
        );
      }
      function importPrime() {
        if (s.impBusy) return;
        set(function (p) {
          var feed = Object.assign({}, p.feed || {});
          feed.imp = { msg: "", error: "" };
          return Object.assign({}, p, { impBusy: true, impRes: null, feed: feed, error: "" });
        });
        postJson(API + "/memory/import-prime", { sessionId: sessionId }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) {
              var feed = Object.assign({}, p.feed || {});
              feed.imp = { msg: "已导入 prime-memory：" + (r.body.imported || 0) + " 条新增，读取 " + (r.body.files || 0) + " 个文件", error: "" };
              return Object.assign({}, p, { impBusy: false, impRes: r.body, feed: feed });
            });
            load();
          } else set(function (p) {
            var feed = Object.assign({}, p.feed || {});
            feed.imp = { msg: "", error: "导入失败：" + errText(r) };
            return Object.assign({}, p, { impBusy: false, feed: feed });
          });
        }).catch(function () {
          if (!alive.current) return;
          set(function (p) {
            var feed = Object.assign({}, p.feed || {});
            feed.imp = { msg: "", error: "导入失败：网络错误" };
            return Object.assign({}, p, { impBusy: false, feed: feed });
          });
        });
      }
      function setMemMode(m) {
        post("/memory/mode", { mode: m }, "记忆档位：" + (MEMORY_MODE_LABELS[m] || m), undefined, "mode");
      }
      function addPromise() {
        var text = String(s.ptext || "").trim();
        if (!text) { setFb("promise", { msg: "", error: "请先填写约定内容" }); return; }
        var body = { text: text, by: s.pby };
        if (s.pdue) body.dueAt = new Date(s.pdue + "T23:59:00").toISOString();
        post("/promises/add", body, "已记下约定", function () { set(function (p) { return Object.assign({}, p, { ptext: "", pdue: "" }); }); }, "promise");
      }

      if (s.loading && !s.d) return h("div", { className: "liv-grid" }, h("div", { className: "liv-c12 liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中"));
      if (s.error && !s.d) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载")
        )
      );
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
        var editing = s.editScope === "character" && s.editId === x.id;
        return h("div", { key: (x.id || kind) + ":" + String(x.text || "").slice(0, 8), className: "liv-item", style: editing ? { flexDirection: "column", alignItems: "stretch" } : undefined },
          h("div", { style: { display: "flex", alignItems: "flex-start", gap: 8, width: "100%" } },
            h("div", { className: "txt" },
              (x.important ? "★ " : "") + (x.text || ""),
              h("div", { className: "liv-meta" }, [x.predicate || x.kind || kind, x.confidence != null ? "置信 " + num(x.confidence).toFixed(2) : "", x.mentions ? "提到 " + x.mentions + " 次" : ""].filter(Boolean).join("，"))
            ),
            h("button", { type: "button", className: "liv-btn sm ghost", disabled: !!s.feedBusy || s.editBusy, onClick: function () { startCorrect(x, "character"); } }, "纠正"),
            h("button", { type: "button", className: "liv-btn sm ghost danger", disabled: !!s.feedBusy || s.editBusy, onClick: function () { post("/memory/forget", { id: x.id }, "已遗忘", undefined, "char"); } }, "遗忘")
          ),
          editing ? correctEditor() : null
        );
      }
      function workItem(x) {
        var cat = x.category || x.type || "fact";
        var src = x.source || "";
        var editing = s.editScope === "work" && s.editId === x.id;
        return h("div", { key: x.id || String(x.text || "").slice(0, 8), className: "liv-item", style: editing ? { flexDirection: "column", alignItems: "stretch" } : undefined },
          h("div", { style: { display: "flex", alignItems: "flex-start", gap: 8, width: "100%" } },
            h("div", { className: "txt" },
              h("div", null, (x.important ? "★ " : "") + (x.text || "")),
              h("div", { className: "liv-inline", style: { marginTop: 3, gap: 4 } },
                h("span", { className: "liv-tag teal" }, workTypes[cat] || cat),
                x.scene ? h("span", { className: "liv-tag" }, "场景 " + x.scene) : null,
                src ? h("span", { className: "liv-tag" + (src === "imported" ? " warn" : "") }, SOURCE_LABELS[src] || src) : null,
                x.mentions ? h("span", { className: "liv-meta" }, "×" + x.mentions) : null
              )
            ),
            h("button", { type: "button", className: "liv-btn sm ghost", disabled: !!s.feedBusy || s.editBusy, onClick: function () { startCorrect(x, "work"); } }, "纠正"),
            h("button", { type: "button", className: "liv-btn sm ghost danger", disabled: !!s.feedBusy || s.editBusy, onClick: function () { post("/memory/forget", { id: x.id, scope: "work" }, "已从工作记忆移除", undefined, "work"); } }, "移除")
          ),
          editing ? correctEditor() : null
        );
      }

      var characterPanel = h("div", { className: "liv-stack" },
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "角色记忆"),
            h("span", { className: "liv-meta" }, "陈述 " + claims.length + "，经历 " + episodes.length + "，命中 " + (stats.hits || 0) + "（注入 " + (stats.injected || 0) + "）")
          ),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 160px" }, disabled: !!s.feedBusy, placeholder: "让她记住一件事", "aria-label": "记忆内容", "aria-invalid": s.feed && s.feed.char && s.feed.char.error ? "true" : "false", "aria-describedby": s.feed && s.feed.char && s.feed.char.error ? "liv-mem-char-err" : undefined, value: s.text, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { text: v }); }); clearFb("char"); } }),
            h("select", { className: "liv-select", style: { width: 84 }, "aria-label": "类型", value: s.kind, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { kind: v }); }); } },
              h("option", { value: "claim" }, "陈述"), h("option", { value: "episode" }, "经历")
            ),
            h("label", { className: "liv-check" }, h("input", { type: "checkbox", checked: !!s.important, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { important: v }); }); } }), "重要"),
            h("button", { type: "button", className: "liv-btn primary", disabled: !!s.feedBusy, onClick: addMemory }, s.feedBusy === "char" ? "保存中…" : "记住")
          ),
          feedback("char", "liv-mem-char-err"),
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
            h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "工作记忆"),
            h("span", { className: "liv-meta" }, "有效 " + (wsum.total != null ? wsum.total : activeW.length) + "，经历 " + (wsum.episodes || 0) + "，命中 " + (wstats.hits || 0) + "（注入 " + (wstats.injected || 0) + "）")
          ),
          h("div", { className: "liv-note" }, "这是她与你在项目里的共同工作记忆：决定、任务、交付物、项目、偏好与约束。全局共享，不跟随单个会话。"),
          (scenesText || (wsum.recent || []).length) ? h("div", { className: "liv-inline", style: { gap: 6 } },
            scenesText ? h("span", { className: "liv-tag" }, "场景 " + scenesText) : null,
            (wsum.recent || []).slice(0, 3).map(function (r, i) { return h("span", { key: i, className: "liv-meta" }, hhmm(r.at)); })
          ) : null,
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn", disabled: s.impBusy || !!s.feedBusy, onClick: importPrime }, s.impBusy ? "导入中…" : "导入 prime-memory"),
            h("span", { className: "liv-meta" }, "只读取 ~/.dsh/memory/records/*.jsonl，按 id / 文本合并，不改动源文件")
          ),
          feedback("imp"),
          s.impRes ? h("div", { className: "liv-note", style: { wordBreak: "break-all" } },
            "源目录 " + (s.impRes.dir || "") + "；文件 " + (s.impRes.files || 0) + "，记录 " + (s.impRes.records || 0) + "，新增 " + (s.impRes.imported || 0) + "，跳过 " + (s.impRes.skipped || 0),
            (s.impRes.perFile || []).slice(0, 6).map(function (f, i) { return h("div", { key: i }, "· " + f.file + "：" + (f.error ? ("错误 " + f.error) : ("记录 " + f.records + "，新增 " + f.imported + "，合并 " + (f.merged || 0)))); })
          ) : null
        ),
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "记一条工作记忆"), h("span", { className: "liv-meta" }, "类别 · 场景 · 重要")),
          feedback("work", "liv-mem-work-err"),
          h("textarea", { className: "liv-area", disabled: !!s.feedBusy, placeholder: "例如：决定把摘要链路改成纯本地差分，不调用模型", "aria-label": "工作记忆内容", "aria-invalid": s.feed && s.feed.work && s.feed.work.error ? "true" : "false", "aria-describedby": s.feed && s.feed.work && s.feed.work.error ? "liv-mem-work-err" : undefined, value: s.wtext, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { wtext: v }); }); clearFb("work"); } }),
          h("div", { className: "liv-inline" },
            h("select", { className: "liv-select", style: { width: 104 }, "aria-label": "工作记忆类别", value: s.wtype, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { wtype: v }); }); } },
              Object.keys(workTypes).map(function (k) { return h("option", { key: k, value: k }, workTypes[k]); })
            ),
            h("input", { className: "liv-input", style: { flex: "1 1 110px" }, disabled: !!s.feedBusy, placeholder: "场景（如 dsh-chaoxi）", "aria-label": "工作记忆场景", value: s.wscene, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { wscene: v }); }); clearFb("work"); } }),
            h("label", { className: "liv-check" }, h("input", { type: "checkbox", checked: !!s.wimportant, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { wimportant: v }); }); } }), "重要"),
            h("button", { type: "button", className: "liv-btn primary", disabled: !!s.feedBusy, onClick: addWork }, s.feedBusy === "work" ? "保存中…" : "写入")
          )
        ),
        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "工作条目"), h("span", { className: "liv-meta" }, filteredW.length + " / " + activeW.length)),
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
            h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "性格证据"),
            h("span", { className: "liv-meta" }, "候选 " + candidates.length + "，已记录 " + liveEvidences.length)
          ),
          feedback("traits"),
          candidates.length ? h("div", { className: "liv-list" }, candidates.map(function (t, i) {
            return h("div", { key: i, className: "liv-item" },
              h("div", { className: "txt" },
                h("div", null, (t.label || t.key || "特征") + (t.conflictWith ? "（与 " + t.conflictWith + " 冲突）" : "")),
                h("div", { className: "liv-meta" }, (t.quote || t.text || "") + "，出现 " + (t.hits || 0) + " 次，权重 " + num(t.weight != null ? t.weight : t.confidence).toFixed(2))
              ),
              h("button", { type: "button", className: "liv-btn sm", disabled: !!s.feedBusy, onClick: function () { post("/traits/confirm", { key: t.key || t.id }, "已确认", undefined, "traits"); } }, "确认"),
              h("button", { type: "button", className: "liv-btn sm ghost", disabled: !!s.feedBusy, onClick: function () { post("/traits/refute", { key: t.key || t.id, reason: "手动驳回" }, "已驳回", undefined, "traits"); } }, "驳回")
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
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "约定"), h("span", { className: "liv-meta" }, promises.length + " 条 · 她答应的会自动抽取")),
          feedback("promise"),
          promises.length ? h("div", { className: "liv-list" }, promises.slice().reverse().map(function (p, i) {
            var stTag = p.status === "kept" ? h("span", { className: "liv-tag ok" }, "已做到") : p.status === "broken" ? h("span", { className: "liv-tag err" }, "没做到") : p.status === "dropped" ? h("span", { className: "liv-tag" }, "已放下") : (p.overdue ? h("span", { className: "liv-tag warn" }, "已逾期") : h("span", { className: "liv-tag" }, "进行中"));
            return h("div", { key: p.id || i, className: "liv-item" },
              h("div", { className: "txt" },
                (p.by === "her" ? "她答应：" : "你答应：") + (p.text || ""),
                h("div", { className: "liv-meta" }, (p.dueAt ? "截止 " + dateStr(p.dueAt) : "无截止")),
                p.status === "open" ? h("div", { className: "liv-inline", style: { marginTop: 4 } },
                  h("button", { type: "button", className: "liv-btn sm", disabled: !!s.feedBusy, onClick: function () { post("/promises/close", { id: p.id, status: "kept" }, "已标记做到", undefined, "promise"); } }, "做到"),
                  h("button", { type: "button", className: "liv-btn sm ghost", disabled: !!s.feedBusy, onClick: function () { post("/promises/close", { id: p.id, status: "broken" }, "已标记没做到", undefined, "promise"); } }, "没做到"),
                  h("button", { type: "button", className: "liv-btn sm ghost", disabled: !!s.feedBusy, onClick: function () { post("/promises/close", { id: p.id, status: "dropped" }, "已放下", undefined, "promise"); } }, "放下")
                ) : null
              ),
              stTag
            );
          })) : h("div", { className: "liv-note" }, "暂无约定"),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 150px" }, disabled: !!s.feedBusy, placeholder: "新约定内容", "aria-label": "约定内容", value: s.ptext, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { ptext: v }); }); clearFb("promise"); } }),
            h("select", { className: "liv-select", style: { width: 78 }, "aria-label": "谁答应", value: s.pby, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { pby: v }); }); } },
              h("option", { value: "user" }, "你"), h("option", { value: "her" }, "她")
            ),
            h("input", { className: "liv-input", type: "date", style: { width: 128 }, "aria-label": "截止日期", value: s.pdue, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { pdue: v }); }); } }),
            h("button", { type: "button", className: "liv-btn", disabled: !!s.feedBusy, onClick: addPromise }, s.feedBusy === "promise" ? "保存中…" : "添加")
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

      return h("div", { className: "liv-grid liv-tab-enter" },
        s.error ? h("div", { className: "liv-c12 liv-err", role: "alert" }, s.error) : null,

        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "统一记忆"), h("span", { className: "liv-meta" }, "自研双域 · 角色与工作分开存、一起检索")),
          h("div", { className: "liv-pulse" },
            h("div", { className: "liv-stat" }, h("div", { className: "liv-stat-k" }, "角色记忆"), h("div", { className: "liv-stat-v" }, claims.length + episodes.length), h("div", { className: "liv-meta" }, "陈述 " + claims.length + " · 经历 " + episodes.length)),
            h("div", { className: "liv-stat gold" }, h("div", { className: "liv-stat-k" }, "工作记忆"), h("div", { className: "liv-stat-v" }, activeW.length), h("div", { className: "liv-meta" }, "命中 " + (wstats.hits || 0) + " · 注入 " + (wstats.injected || 0))),
            h("div", { className: "liv-stat rose" }, h("div", { className: "liv-stat-k" }, "本会话命中"), h("div", { className: "liv-stat-v" }, stats.hits || 0), h("div", { className: "liv-meta" }, "注入 " + (stats.injected || 0) + " 次"))
          ),
          h("div", { className: "liv-inline", style: { justifyContent: "space-between" } },
            h("div", null,
              h("div", { className: "liv-k", style: { marginBottom: 4 } }, "会话记忆档位"),
              h(Segmented, {
                label: "会话记忆档位", value: memoryMode,
                options: [{ value: "auto", label: "自动" }, { value: "work", label: "偏工作" }, { value: "character", label: "偏角色" }, { value: "off", label: "关闭" }],
                onChange: setMemMode,
              })
            ),
            h("span", { className: "liv-meta" }, "角色归档 " + archive.length + "，工作归档 " + (work.archive || []).length)
          ),
          feedback("mode"),
          h("div", { className: "liv-meta" }, MEMORY_MODE_HINTS[memoryMode] || MEMORY_MODE_HINTS.auto)
        ),

        h("div", { className: "liv-c6" }, characterPanel),
        h("div", { className: "liv-c6" }, workPanel),
        h("div", { className: "liv-c12" }, relationPanel)
      );
    }

    // ── 页签：世界（v0.4 她自己的日子）────────────────────────────────────
    function parseLines(text) {
      return String(text || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    }
    function escWorldField(v) {
      return String(v == null ? "" : v).replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
    }
    function joinWorldFields(vals) {
      var out = vals.map(escWorldField);
      while (out.length && out[out.length - 1] === "") out.pop();
      return out.join(" | ");
    }
    function splitWorldFields(line) {
      var out = [], cur = "", i = 0;
      while (i < line.length) {
        var ch = line[i];
        if (ch === "\\" && i + 1 < line.length && (line[i + 1] === "|" || line[i + 1] === "\\")) { cur += line[i + 1]; i += 2; continue; }
        if (ch === "|") { out.push(cur); cur = ""; i += 1; continue; }
        cur += ch; i += 1;
      }
      out.push(cur);
      return out.map(function (x) { return x.trim(); });
    }
    function WorldTab(props) {
      var st = useState({ loading: true, error: "", d: null, saveMsg: "", saveWarn: "", tickMsg: "", saveErr: "", tickErr: "", setting: "", places: "", people: "", arcs: "", saving: false, ticking: false, dirty: false });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var sessionId = props.sessionId;
      useEffect(function () {
        if (!s.dirty) return undefined;
        function onBeforeUnload(e) { e.preventDefault(); e.returnValue = ""; return ""; }
        window.addEventListener("beforeunload", onBeforeUnload);
        return function () { window.removeEventListener("beforeunload", onBeforeUnload); };
      }, [s.dirty]);

      function fill(world) {
        var wv = (world && world.worldview) || {};
        return {
          setting: wv.setting || "",
          places: (wv.places || []).map(function (p) { return joinWorldFields([p.name, p.note]); }).join("\n"),
          people: (wv.people || []).map(function (p) { return joinWorldFields([p.name, p.role, p.note]); }).join("\n"),
          arcs: (wv.arcs || []).map(function (a) { return joinWorldFields([a.title, a.status || "open", a.note]); }).join("\n"),
        };
      }
      var load = useCallback(function () {
        getJson(API + "/world" + (sessionId ? "?sessionId=" + encodeURIComponent(sessionId) : "")).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var f = fill(r.body.world);
            set(function (p) { return Object.assign({}, p, { loading: false, error: "", d: r.body, setting: f.setting, places: f.places, people: f.people, arcs: f.arcs, dirty: false }); });
          } else set(function (p) { return Object.assign({}, p, { loading: false, error: "世界数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); }, [load]);

      function save() {
        if (s.saving || s.ticking) return;
        var places = parseLines(s.places).map(function (l) { var a = splitWorldFields(l); return { name: a[0] || "", note: a.slice(1).join("|") }; }).filter(function (x) { return x.name; });
        var people = parseLines(s.people).map(function (l) { var a = splitWorldFields(l); return { name: a[0] || "", role: a[1] || "", note: a.slice(2).join("|") }; }).filter(function (x) { return x.name; });
        var arcs = parseLines(s.arcs).map(function (l) { var a = splitWorldFields(l); var stt = a[1] || "open"; return { title: a[0] || "", status: ["open", "done", "paused"].indexOf(stt) >= 0 ? stt : "open", note: a.slice(2).join("|") }; }).filter(function (x) { return x.title; });
        set(function (p) { return Object.assign({}, p, { saving: true, saveMsg: "", saveWarn: "", saveErr: "", tickMsg: "", tickErr: "" }); });
        postJson(API + "/world", { sessionId: sessionId || undefined, worldview: { setting: s.setting || "", places: places, people: people, arcs: arcs } }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var f = fill(r.body.world);
            var rep = r.body.report || {};
            var dropped = 0, truncated = 0, clipped = 0;
            ["places", "people", "arcs"].forEach(function (k) { var x = rep[k] || {}; dropped += x.dropped || 0; truncated += x.truncated || 0; clipped += x.clipped || 0; });
            var warn = dropped || truncated || clipped ? "注意：丢弃 " + dropped + " 条缺少名称/标题的记录，超上限截断 " + truncated + " 条，超长文字截断 " + clipped + " 处；已按实际保存内容回填。" : "";
            set(function (p) { return Object.assign({}, p, { saving: false, dirty: false, d: Object.assign({}, p.d, { world: r.body.world, today: r.body.today || [], recent: r.body.recent || [] }), setting: f.setting, places: f.places, people: f.people, arcs: f.arcs, saveMsg: "世界观已保存", saveWarn: warn }); });
          } else set(function (p) { return Object.assign({}, p, { saving: false, saveErr: "保存失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { saving: false, saveErr: "保存失败：网络错误" }); }); });
      }
      function tick() {
        if (!gf) { set(function (p) { return Object.assign({}, p, { tickErr: "仅女友模式生效：先切到女友模式再推进", tickMsg: "" }); }); return; }
        if (s.saving || s.ticking) return;
        set(function (p) { return Object.assign({}, p, { ticking: true, tickMsg: "", tickErr: "", saveMsg: "", saveErr: "" }); });
        postJson(API + "/world/tick", { sessionId: sessionId || undefined }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { ticking: false, d: Object.assign({}, p.d, { world: r.body.world, today: r.body.today || [], recent: r.body.recent || [] }), tickMsg: "推进完成：新增 " + ((r.body.added || []).length) + " 条" }); });
          } else set(function (p) { return Object.assign({}, p, { ticking: false, tickErr: "推进失败：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { ticking: false, tickErr: "推进失败：网络错误" }); }); });
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载")
        )
      );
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

      return h("div", { className: "liv-grid liv-tab-enter" },
        s.error ? h("div", { className: "liv-c12 liv-err", role: "alert" }, s.error) : null,

        h("section", { className: "liv-sec liv-c8" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "世界观"),
            h("span", { className: "liv-tag" + (gf ? " ok" : "") }, gf ? "女友模式：注入并写入记忆" : "仅女友模式生效")
          ),
          h("label", { className: "liv-field" }, h("span", null, "设定（不限字数）"),
            h("textarea", { className: "liv-area tall", rows: 6, disabled: s.saving || s.ticking, placeholder: "她住在哪、过着什么样的日子、在忙什么", "aria-label": "世界观设定", "aria-invalid": s.saveErr ? "true" : "false", "aria-describedby": s.saveErr ? "liv-world-err" : undefined, value: s.setting, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { setting: v, dirty: true, saveMsg: "", saveErr: "", tickMsg: "" }); }); } })
          ),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", disabled: s.saving || s.ticking, onClick: save }, s.saving ? "保存中…" : "保存世界观"),
            h("span", { className: "liv-meta" }, s.dirty ? "有未保存修改，保存后下一轮注入立即刷新" : "地点 ≤16，人物 ≤16，故事线 ≤12；改完下一轮注入立即刷新"),
            s.saveMsg ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.saveMsg) : null,
            s.saveErr ? h("span", { id: "liv-world-err", className: "liv-err", role: "alert" }, s.saveErr) : null
          ),
          s.saveWarn ? h("div", { className: "liv-note", role: "status", "aria-live": "polite", style: { color: "var(--liv-gold)" } }, s.saveWarn) : null
        ),

        h("section", { className: "liv-sec liv-c4" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "地点、人物与故事线"), h("span", { className: "liv-meta" }, "每行一条，用 | 分隔字段；字段内的 | 写成 \\|")),
          h("div", { className: "liv-pulse" },
            h("div", { className: "liv-stat" }, h("div", { className: "liv-stat-k" }, "今日"), h("div", { className: "liv-stat-v" }, today.length), h("div", { className: "liv-meta" }, "生活片段")),
            h("div", { className: "liv-stat gold" }, h("div", { className: "liv-stat-k" }, "地点 / 人物"), h("div", { className: "liv-stat-v" }, ((wv.places || []).length) + " / " + ((wv.people || []).length)), h("div", { className: "liv-meta" }, "故事线 " + openArcs + " 进行中")),
            h("div", { className: "liv-stat rose" }, h("div", { className: "liv-stat-k" }, "手账"), h("div", { className: "liv-stat-v" }, journal.length), h("div", { className: "liv-meta" }, "最多留 160 条"))
          ),
          h("label", { className: "liv-field" }, h("span", null, "常去的地方（名字 | 备注）"),
            h("textarea", { className: "liv-area", disabled: s.saving || s.ticking, placeholder: "街角咖啡馆 | 靠窗的位置", "aria-label": "常去的地方", value: s.places, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { places: v, dirty: true, saveMsg: "", tickMsg: "" }); }); } })
          ),
          h("label", { className: "liv-field" }, h("span", null, "身边的人（名字 | 身份 | 备注）"),
            h("textarea", { className: "liv-area", disabled: s.saving || s.ticking, placeholder: "阿澄 | 合租室友 | 做甜点的", "aria-label": "身边的人", value: s.people, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { people: v, dirty: true, saveMsg: "", tickMsg: "" }); }); } })
          ),
          h("label", { className: "liv-field" }, h("span", null, "故事线（标题 | open/done/paused | 备注）"),
            h("textarea", { className: "liv-area", disabled: s.saving || s.ticking, placeholder: "把旧工作室重新租下来 | open | 还差一笔押金", "aria-label": "故事线", value: s.arcs, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { arcs: v, dirty: true, saveMsg: "", tickMsg: "" }); }); } })
          ),
          h("div", { className: "liv-note" }, "以上三项随左侧「保存世界观」一并保存。"),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", disabled: s.saving || s.ticking || !gf, title: gf ? undefined : "仅女友模式生效", onClick: tick }, s.ticking ? "推进中…" : "推进到现在"),
            h("span", { className: "liv-meta" }, gf ? "按 6 个时段幂等补事件：07:40 / 09:00 / 12:10 / 15:30 / 19:00 / 22:30" : "仅女友模式下可推进；其余模式不自动写手账或记忆"),
            s.tickMsg ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.tickMsg) : null,
            s.tickErr ? h("span", { className: "liv-err", role: "alert" }, s.tickErr) : null
          )
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "今天"), h("span", { className: "liv-meta" }, today.length + " 条")),
          today.length ? today.map(function (e) { return eventRow(e, false); }) : h("div", { className: "liv-note" }, "今天还没有片段，点「推进到现在」补上，或等到下一个时段")
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "前两天"), h("span", { className: "liv-meta" }, recent.length + " 天")),
          recent.length ? recent.map(function (day) {
            return h("details", { key: day.date, className: "liv-details" },
              h("summary", null, day.date + " · " + (day.events || []).length + " 条"),
              h("div", { style: { paddingTop: 4 } }, (day.events || []).map(function (e) { return eventRow(e, false); }))
            );
          }) : h("div", { className: "liv-note" }, "还没有更早的手账记录")
        )
      );
    }

    // ── 页签：主动 ──────────────────────────────────────────────────────────
    function NumField(props) {
      var val = props.value;
      var st = useState(val == null ? "" : String(val));
      var text = st[0], setText = st[1];
      var errSt = useState("");
      var err = errSt[0], setErr = errSt[1];
      var errId = "liv-nf-err-" + String(props.fieldKey || props.label || "field").replace(/[^A-Za-z0-9_-]/g, "_");
      useEffect(function () { setText(val == null ? "" : String(val)); setErr(""); }, [val]);
      function validate(raw) {
        var trimmed = String(raw == null ? "" : raw).trim();
        if (trimmed === "") return { error: props.label + "不能为空" };
        var v = Number(trimmed);
        if (!Number.isFinite(v)) return { error: props.label + "必须是数字" };
        if ((props.min != null && v < props.min) || (props.max != null && v > props.max)) {
          return { error: props.label + "需在 " + props.min + "–" + props.max + " 之间" };
        }
        return { value: v };
      }
      return h("label", { className: "liv-field liv-numfield", style: { width: 118 } },
        h("span", null, props.label),
        h("input", {
          className: "liv-input", type: "number", min: props.min, max: props.max, step: props.step || 1,
          value: text, disabled: !!props.disabled, "aria-label": props.label,
          "aria-invalid": err ? "true" : "false",
          "aria-describedby": err ? errId : undefined,
          onChange: function (e) { setText(e.target.value); if (err) setErr(""); },
          onBlur: function (e) {
            var checked = validate(e.target.value);
            if (checked.error) { setErr(checked.error); return; }
            setErr("");
            var v = checked.value;
            if (v === Number(val)) { setText(val == null ? "" : String(val)); return; }
            props.onCommit(v);
          },
        }),
        err ? h("span", { id: errId, className: "liv-err liv-field-err", role: "alert" }, err) : null
      );
    }
    function ProactiveTab(props) {
      var st = useState({ loading: true, error: "", d: null, feed: {}, sendText: "", sendWhy: "", channel: "session", busy: false, cfgBusy: false, confirmClear: false });
      var s = st[0], set = st[1];
      var alive = useAlive();
      function setFb(area, patch) {
        set(function (p) {
          var feed = Object.assign({}, p.feed || {});
          feed[area] = Object.assign({ msg: "", error: "" }, patch || {});
          return Object.assign({}, p, { feed: feed });
        });
      }
      function feedback(area, id) {
        var f = (s.feed || {})[area] || {};
        if (f.error) return h("div", { id: id || undefined, className: "liv-err", role: "alert" }, f.error);
        if (f.msg) return h("div", { className: "liv-ok", role: "status", "aria-live": "polite" }, f.msg);
        return null;
      }
      function rowFeedback(area) {
        var f = (s.feed || {})[area] || {};
        if (f.error) return h("span", { className: "liv-err", role: "alert" }, f.error);
        return null;
      }
      var clearTimer = useRef(null);
      useEffect(function () { return function () { if (clearTimer.current) clearTimeout(clearTimer.current); }; }, []);
      var sessionId = props.sessionId;

      var load = useCallback(function () {
        if (!sessionId) { set(function (p) { return Object.assign({}, p, { loading: false, error: "当前没有会话" }); }); return; }
        getJson(API + "/proactive?sessionId=" + encodeURIComponent(sessionId)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var chs = (r.body.channels && r.body.channels.length) ? r.body.channels : [{ id: "session", name: "会话内（outbox）", kind: "builtin" }];
            set(function (p) {
              var want = chs.some(function (c) { return c.id === p.channel; }) ? p.channel : chs[0].id;
              return Object.assign({}, p, { loading: false, error: "", d: r.body, channel: want });
            });
          } else set(function (p) { return Object.assign({}, p, { loading: false, error: "主动数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [sessionId]);
      useEffect(function () { load(); }, [load]);

      function patchCfg(patch, okMsg) {
        if (s.cfgBusy) return;
        var cur = (s.d && s.d.config) || {};
        setFb("cfg", {});
        set(function (p) { return Object.assign({}, p, { cfgBusy: true }); });
        postJson(API + "/config", { proactive: Object.assign({}, cur, patch) }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var saved = (r.body.config && r.body.config.proactive) || {};
            var msg = typeof okMsg === "function" ? okMsg(saved) : okMsg;
            set(function (p) { return Object.assign({}, p, { cfgBusy: false }); });
            setFb("cfg", { msg: msg });
            load();
          }
          else { set(function (p) { return Object.assign({}, p, { cfgBusy: false }); }); setFb("cfg", { error: "保存失败：" + errText(r) }); }
        }).catch(function () { if (alive.current) { set(function (p) { return Object.assign({}, p, { cfgBusy: false }); }); setFb("cfg", { error: "保存失败：网络错误" }); } });
      }

      function act(path, body, okMsg, after, area) {
        if (s.busy) return;
        area = area || "outbox";
        setFb(area, {});
        set(function (p) { return Object.assign({}, p, { busy: true }); });
        postJson(API + path, Object.assign({ sessionId: sessionId }, body)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            if (after) after(r.body);
            set(function (p) { return Object.assign({}, p, { busy: false }); });
            setFb(area, { msg: typeof okMsg === "function" ? okMsg(r.body) : okMsg });
            load();
          } else { set(function (p) { return Object.assign({}, p, { busy: false }); }); setFb(area, { error: "操作失败：" + errText(r) }); }
        }).catch(function () { if (alive.current) { set(function (p) { return Object.assign({}, p, { busy: false }); }); setFb(area, { error: "操作失败：网络错误" }); } });
      }
      function sendNow() {
        var text = String(s.sendText || "").trim();
        if (!text) { setFb("send", { error: "先写一句要说的话" }); return; }
        act("/proactive/send", { message: text, why: s.sendWhy || "手动发送", channel: s.channel }, function (b) {
          var r = b.result || {};
          return r.delivered ? "已通过外部钩子送达" : (r.queued ? "已放进 outbox，下一次对话前注入" : "已交给通道 " + (r.channel || s.channel));
        }, function () { set(function (p) { return Object.assign({}, p, { sendText: "", sendWhy: "" }); }); }, "send");
      }
      function retryOutbox(clear) {
        if (!clear) {
          if (clearTimer.current) { clearTimeout(clearTimer.current); clearTimer.current = null; }
          set(function (p) { return p.confirmClear ? Object.assign({}, p, { confirmClear: false }) : p; });
          setFb("outbox", {});
        } else if (!s.confirmClear) {
          setFb("outbox", { msg: "再点一次确认清空待送达队列，操作不可撤销" });
          set(function (p) { return Object.assign({}, p, { confirmClear: true }); });
          if (clearTimer.current) clearTimeout(clearTimer.current);
          clearTimer.current = setTimeout(function () {
            clearTimer.current = null;
            if (!alive.current) return;
            set(function (p) {
              var feed = Object.assign({}, p.feed || {});
              var f = feed.outbox || {};
              if (f.msg && f.msg.indexOf("再点一次确认清空") >= 0) feed.outbox = { msg: "", error: "" };
              return Object.assign({}, p, { confirmClear: false, feed: feed });
            });
          }, 5000);
          return;
        }
        if (clear && clearTimer.current) { clearTimeout(clearTimer.current); clearTimer.current = null; }
        if (clear) set(function (p) { return Object.assign({}, p, { confirmClear: false }); });
        act("/proactive/retry", clear ? { clear: true } : {}, clear ? "已清空待送达队列" : function (b) { return b.delivered ? ("已送达 " + b.delivered + " 条") : "当前没有外部发送钩子，队列保留到下一次对话前注入"; }, null, "outbox");
      }
      function dropOne(id) {
        act("/proactive/outbox", { id: id }, "已移除这条待送达", null, "drop:" + id);
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载")
        )
      );
      var d = s.d || {};
      var cfg = d.config || {};
      var pr = d.proactive || {};
      var pv = d.preview || {};
      var log = (pr.log || []).slice(-20).reverse();
      var pending = pr.pending || [];
      var outbox = d.outbox || [];
      var channels = d.channels && d.channels.length ? d.channels : [{ id: "session", name: "会话内（outbox）", kind: "builtin" }];

      function numField(label, key, min, max, step) {
        return h(NumField, {
          key: key, fieldKey: key, label: label, min: min, max: max, step: step || 1,
          value: cfg[key], disabled: s.cfgBusy || s.busy,
          onCommit: function (v) { patchCfg({ [key]: v }, function (saved) { return "已保存：" + label + " = " + (saved[key] != null ? saved[key] : v); }); },
        });
      }

      return h("div", { className: "liv-grid liv-tab-enter" },
        h("div", { className: "liv-c5 liv-stack" },

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "主动找你"), h("span", { className: "liv-tag" }, cfg.enabled ? (cfg.trial !== false ? "试运行，只记录" : "正式发送") : "已关闭")),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: !!cfg.enabled, disabled: s.cfgBusy || s.busy, onChange: function (e) { var on = !!e.target.checked; patchCfg({ enabled: on }, on ? "已开启主动" : "已关闭主动"); } }),
            "启用主动开口"
          ),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: cfg.trial !== false, disabled: s.cfgBusy || s.busy, onChange: function (e) { var tr = !!e.target.checked; patchCfg({ trial: tr }, tr ? "已切回试运行" : "已关闭试运行"); } }),
            "试运行，只记录不发送"
          ),
          h("div", { className: "liv-inline" },
            numField("安静开始（时）", "quietStart", 0, 23),
            numField("安静结束（时）", "quietEnd", 0, 23),
            numField("聊天后间隔（分）", "idleMin", 5, 720, 10),
            numField("基础骰线 0–1", "baseProb", 0, 1, 0.05)
          ),
          s.cfgBusy ? h("div", { className: "liv-meta", role: "status", "aria-live": "polite" }, "正在保存设置…") : null,
          feedback("cfg")
        ),

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "此刻预演"), h("span", { className: "liv-meta" }, "假设总开关开、骰子必过")),
          h("div", { className: "liv-item" },
            h("span", { className: "liv-k" }, "能否开口"),
            h("span", { className: "txt liv-v" }, pv.eligible ? ("能：" + (pv.message || "")) : ("不能：" + (pv.why || "条件不满足")))
          ),
          h("div", { className: "liv-bars2" },
            h(Bar, { label: "冲动", value: pv.urge, tone: "gold", text: num(pv.urge).toFixed(2) }),
            h(Bar, { label: "今日已用 / 额度", value: num(pv.usedToday) / Math.max(1, num(pv.quota, 1)), tone: "teal", text: (pv.usedToday || 0) + " / " + (pv.quota || 1) })
          ),
          h("div", { className: "liv-meta" }, "最低间隔 " + (pv.intervalMin || 20) + " 分钟 · 优先级：逾期约定 → 快到期的约定 → 未完成话题 → 惦记的事 → 想念 → 闲着 · 时段因子 7–9 点 0.85 / 18–23 点 1.15")
        )
        ),

        h("div", { className: "liv-c7" },

        h("section", { className: "liv-sec" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "待送达队列"),
            h("span", { className: "liv-inline", style: { gap: 4 } },
              h("span", { className: "liv-tag" + (d.hookAvailable ? " ok" : "") }, d.hookAvailable ? "外部钩子可用" : "无外部钩子 → 会话内注入"),
              h("span", { className: "liv-meta" }, outbox.length + " 条")
            )
          ),
          outbox.length ? h("div", { className: "liv-list" }, outbox.map(function (e, i) {
            return h("div", { key: e.id || i, className: "liv-item" },
              h("span", { className: "liv-meta liv-mono", style: { flex: "0 0 auto" } }, String(e.at || "").slice(5, 16).replace("T", " ")),
              h("div", { className: "txt" }, (e.message || ""), h("div", { className: "liv-meta" }, (e.why || "主动找你") + " · 下一次 pre-step 前注入并移出队列")),
              h("button", { type: "button", className: "liv-btn sm ghost danger", disabled: s.busy, onClick: function () { dropOne(e.id); } }, "移除"),
              rowFeedback("drop:" + e.id)
            );
          })) : h("div", { className: "liv-note" }, "队列为空。新主动消息先尝试外部发送钩子，失败就落到这里，在下一次对话开始前注入，不丢话也不打断当前轮。"),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn", disabled: s.busy || !outbox.length || !d.hookAvailable, onClick: function () { retryOutbox(false); } }, "用外部钩子重试"),
            h("button", { type: "button", className: "liv-btn ghost danger", disabled: s.busy || !outbox.length, onClick: function () { retryOutbox(true); } }, s.busy ? "处理中…" : (s.confirmClear ? "确认清空队列" : "清空队列")),
            h("span", { className: "liv-meta" }, "队列每会话最多 30 条；历史记录里把「待发送」修好了也会走同一条路")
          ),
          feedback("outbox")
        )
        ),

        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "手动说一句"), h("span", { className: "liv-meta" }, "不等骰子、不看安静时段")),
          h("textarea", { className: "liv-area", disabled: s.busy, placeholder: "例如：忙完了吗？我刚才路过那家店，想起你说想吃热的", "aria-label": "手动主动消息", "aria-invalid": s.feed && s.feed.send && s.feed.send.error ? "true" : "false", "aria-describedby": s.feed && s.feed.send && s.feed.send.error ? "liv-send-err" : undefined, value: s.sendText, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { sendText: v }); }); setFb("send", {}); } }),
          h("div", { className: "liv-inline" },
            h("select", { className: "liv-select", style: { flex: "1 1 160px" }, "aria-label": "发送通道", value: s.channel, disabled: s.busy, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { channel: v }); }); } },
              channels.map(function (ch) { return h("option", { key: ch.id, value: ch.id }, ch.name || ch.id); })
            ),
            h("input", { className: "liv-input", style: { flex: "1 1 120px" }, disabled: s.busy, placeholder: "为什么找她（可选）", "aria-label": "主动原因", value: s.sendWhy, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { sendWhy: v }); }); } }),
            h("button", { type: "button", className: "liv-btn primary", disabled: s.busy, onClick: sendNow }, s.busy ? "处理中…" : "发送")
          ),
          feedback("send", "liv-send-err"),
          h("div", { className: "liv-meta" }, "通道 " + channels.length + " 个：" + channels.map(function (ch) { return ch.name || ch.id; }).join("；"))
        ),

        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "最近记录"), h("span", { className: "liv-meta" }, log.length + " 条" + (pending.length ? "，待发送 " + pending.length : ""))),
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
      var st = useState({ loading: true, error: "", busy: "", data: null, full: "", summary: "", profile: emptyProfile(), profileDraft: {}, flags: {}, feed: {}, dirty: false });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var flagChain = useRef(null);
      useEffect(function () {
        if (!s.dirty) return undefined;
        function onBeforeUnload(e) { e.preventDefault(); e.returnValue = ""; return ""; }
        window.addEventListener("beforeunload", onBeforeUnload);
        return function () { window.removeEventListener("beforeunload", onBeforeUnload); };
      }, [s.dirty]);

      function normalizeFlags(raw) {
        var out = {};
        PROFILE_FIELDS.forEach(function (f) { out[f.key] = raw && typeof raw === "object" && f.key in raw ? raw[f.key] !== false : true; });
        return out;
      }
      function applyData(body, extra) {
        var p = Object.assign(emptyProfile(), (body && body.profile) || {});
        return Object.assign({ loading: false, error: "", data: body, full: (body && body.full) || "", summary: (body && body.summary) || "", profile: p, profileDraft: {}, flags: normalizeFlags(body && body.fieldFlags), dirty: false }, extra || {});
      }
      function fb(area, patch) {
        set(function (p) {
          var feed = Object.assign({}, p.feed || {});
          feed[area] = Object.assign({}, feed[area] || {}, patch);
          return Object.assign({}, p, { feed: feed });
        });
      }
      function clearFb(area) {
        set(function (p) {
          if (!p.feed || !p.feed[area]) return p;
          var feed = Object.assign({}, p.feed);
          feed[area] = { msg: "", error: "" };
          return Object.assign({}, p, { feed: feed });
        });
      }
      function feedback(area) {
        var f = (s.feed || {})[area] || {};
        if (f.error) return h("div", { className: "liv-err", role: "alert" }, f.error);
        if (f.msg) return h("div", { className: "liv-ok", role: "status", "aria-live": "polite" }, f.msg);
        return null;
      }
      var load = useCallback(function () {
        getJson(API + "/persona").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, applyData(r.body, { feed: p.feed || {} })); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: "人设数据不可用：" + errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, []);
      useEffect(function () { load(); }, [load]);

      function setFull(v) { set(function (p) { return Object.assign({}, p, { full: v, dirty: true }); }); clearFb("full"); }
      function setSummary(v) { set(function (p) { return Object.assign({}, p, { summary: v, dirty: true }); }); clearFb("summary"); }
      function setProfileField(key, raw, type, commit) {
        set(function (p) {
          var prof = Object.assign({}, p.profile);
          var drafts = Object.assign({}, p.profileDraft || {});
          if (type === "number" && !commit) {
            drafts[key] = raw == null ? "" : String(raw);
            return Object.assign({}, p, { profileDraft: drafts, dirty: true });
          }
          var val = raw;
          if (type === "number") {
            delete drafts[key];
            if (raw === "" || raw == null) val = null;
            else { var n = Number(raw); val = Number.isFinite(n) ? Math.round(n * 10) / 10 : null; }
          }
          prof[key] = val;
          return Object.assign({}, p, { profile: prof, profileDraft: drafts, dirty: true });
        });
        clearFb("profile");
      }
      function applySaved(body, keys, extra) {
        return function (p) {
          var out = Object.assign({}, p, extra || {});
          out.data = Object.assign({}, p.data || {}, body);
          if (keys.full) out.full = (body && body.full) || "";
          if (keys.summary) out.summary = (body && body.summary) || "";
          if (keys.profile) { out.profile = Object.assign(emptyProfile(), (body && body.profile) || {}); out.profileDraft = {}; }
          if (keys.flags) out.flags = normalizeFlags(body && body.fieldFlags);
          if (keys.full || keys.summary || keys.profile) out.dirty = false;
          return out;
        };
      }
      function persist(patch, msg, area) {
        if (s.busy) return;
        var keys = { full: Object.prototype.hasOwnProperty.call(patch, "full"), summary: Object.prototype.hasOwnProperty.call(patch, "summary"), profile: Object.prototype.hasOwnProperty.call(patch, "profile") };
        set(function (p) {
          var feed = Object.assign({}, p.feed || {});
          feed[area] = { msg: "", error: "" };
          return Object.assign({}, p, { busy: "save", feed: feed });
        });
        postJson(API + "/persona", patch).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) {
              var nextFeed = Object.assign({}, p.feed || {});
              nextFeed[area] = { msg: msg, error: "" };
              return applySaved(r.body, keys, { busy: "", feed: nextFeed })(p);
            });
          } else {
            set(function (p) { return Object.assign({}, p, { busy: "" }); });
            fb(area, { msg: "", error: "保存失败：" + errText(r) });
          }
        }).catch(function () {
          if (!alive.current) return;
          set(function (p) { return Object.assign({}, p, { busy: "" }); });
          fb(area, { msg: "", error: "保存失败：网络错误" });
        });
      }
      function saveFull() { persist({ full: s.full }, "全量人设已保存", "full"); }
      function saveSummary() { persist({ summary: s.summary }, "简化人设已保存", "summary"); }
      function saveProfile() { persist({ profile: s.profile }, "人物资料已保存", "profile"); }
      function calcFromBirthday() {
        if (s.busy) return;
        if (!String(s.profile.birthday || "").trim()) { fb("profile", { msg: "", error: "先填写生日（YYYY-MM-DD）" }); return; }
        var age = calcAgeFromBirthday(s.profile.birthday, new Date());
        var zodiac = calcZodiacFromBirthday(s.profile.birthday);
        if (age == null && !zodiac) { fb("profile", { msg: "", error: "生日格式不可用" }); return; }
        var prof = Object.assign({}, s.profile, { age: age != null ? age : s.profile.age, zodiac: zodiac || s.profile.zodiac });
        set(function (p) { return Object.assign({}, p, { profile: prof, profileDraft: {}, dirty: true }); });
        persist({ profile: prof }, "已按生日推算年龄 / 星座并保存", "profile");
      }
      function toggleFlag(key) {
        if (s.busy) return;
        var nextVal = s.flags[key] === false;
        var patch = {};
        patch[key] = nextVal;
        set(function (p) {
          var next = Object.assign({}, p.flags);
          next[key] = nextVal;
          var feed = Object.assign({}, p.feed || {});
          feed.flags = { msg: "", error: "" };
          return Object.assign({}, p, { busy: "flag", flags: next, feed: feed });
        });
        flagChain.current = (flagChain.current || Promise.resolve()).then(function () {
          return postJson(API + "/persona", { fieldFlags: patch }).then(function (r) {
            if (!alive.current) return;
            if (r.ok && r.body && r.body.ok) set(function (p) {
              var feed = Object.assign({}, p.feed || {});
              feed.flags = { msg: nextVal ? "已开启字段的显示与注入" : "已关闭字段的显示与注入", error: "" };
              var srvFlags = normalizeFlags(r.body.fieldFlags);
              var nextFlags = Object.assign({}, p.flags, srvFlags);
              return Object.assign({}, p, { busy: "", data: Object.assign({}, p.data || {}, r.body), flags: nextFlags, feed: feed });
            });
            else {
              // 失败只回滚本次开关，不整页 load()，避免覆盖未保存的全量/简化/资料草稿。
              set(function (p) { var nf = Object.assign({}, p.flags); nf[key] = !nextVal; return Object.assign({}, p, { busy: "", flags: nf }); });
              fb("flags", { msg: "", error: "字段开关保存失败：" + errText(r) });
            }
          }).catch(function () {
            if (!alive.current) return;
            set(function (p) { var nf = Object.assign({}, p.flags); nf[key] = !nextVal; return Object.assign({}, p, { busy: "", flags: nf }); });
            fb("flags", { msg: "", error: "字段开关保存失败：网络错误" });
          });
        });
      }
      function aiSimplify() {
        if (s.busy) return;
        if (!String(s.full || "").trim()) { fb("ai", { msg: "", error: "先填写全量人设" }); return; }
        set(function (p) { return Object.assign({}, p, { busy: "ai" }); });
        fb("ai", { msg: "", error: "" });
        postJson(API + "/persona/summarize", { full: s.full }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) {
            var feed = Object.assign({}, p.feed || {});
            feed.ai = { msg: "AI 精简完成并已保存", error: "" };
            return Object.assign({}, p, { data: Object.assign({}, p.data || {}, r.body), summary: r.body.summary || "", busy: "", feed: feed });
          });
          else set(function (p) { var feed = Object.assign({}, p.feed || {}); feed.ai = { msg: "", error: "AI 精简失败：" + errText(r) }; return Object.assign({}, p, { busy: "", feed: feed }); });
        }).catch(function () { if (alive.current) set(function (p) { var feed = Object.assign({}, p.feed || {}); feed.ai = { msg: "", error: "AI 精简失败：网络错误" }; return Object.assign({}, p, { busy: "", feed: feed }); }); });
      }

      if (s.loading && !s.data) return h("div", { className: "liv-grid" }, h("div", { className: "liv-c12 liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中"));
      if (s.error && !s.data) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("div", { className: "liv-note" }, "为避免空表单覆盖已保存的人设，加载成功前不会开放编辑与保存。"),
          h("div", null, h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载"))
        )
      );
      var sourceText = s.data && s.data.source === "custom" ? "自定义" : (s.data && s.data.source === "persona-studio" ? "来自外部人设" : "尚未设置");

      function eyeIcon(on) {
        return h("svg", { width: 15, height: 15, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
          h("path", { d: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" }),
          on ? h("circle", { cx: 12, cy: 12, r: 2.8, fill: "currentColor" }) : h("path", { d: "M4 4l16 16" })
        );
      }
      function fieldControl(f) {
        var val = s.profile ? s.profile[f.key] : null;
        var shown = s.flags[f.key] !== false;
        var useDraft = f.type === "number" && s.profileDraft && Object.prototype.hasOwnProperty.call(s.profileDraft, f.key);
        var common = {
          className: f.type === "textarea" ? "liv-area" : "liv-input",
          "aria-label": f.label,
          disabled: !!s.busy,
          placeholder: f.placeholder || "",
          value: useDraft ? s.profileDraft[f.key] : (val == null ? "" : String(val)),
          onChange: function (e) { setProfileField(f.key, e.target.value, f.type, false); },
        };
        if (f.type === "number") {
          common.type = "number"; common.min = 0; common.step = f.step || 1;
          common.onBlur = function (e) { setProfileField(f.key, e.target.value, f.type, true); };
        } else if (f.type === "date") {
          common.type = "date";
        }
        if (f.type === "textarea") common.style = { minHeight: 54, resize: "vertical" };
        var inputId = "liv-pf-" + f.key;
        common.id = inputId;
        var onBack = PROFILE_BACK_KEYS.indexOf(f.key) >= 0;
        var eyeLabel = (shown ? "隐藏" : "显示") + "字段 " + f.label + "并" + (shown ? "停止注入" : "恢复注入") + (onBack ? "（同步控制人物卡背面显示）" : "（不影响人物资料表单与提示词外内容）");
        return h("div", { key: f.key, className: "liv-pfield", style: f.type === "textarea" ? { gridColumn: "1 / -1" } : null },
          h("div", { className: "liv-pfield-row" },
            h("label", { className: "liv-pfield-main", htmlFor: inputId },
              h("span", { className: "liv-pf-label" }, f.label, onBack ? h("span", { className: "liv-pf-tag" }, "背面") : null),
              h(f.type === "textarea" ? "textarea" : "input", common)
            ),
            h("button", {
              type: "button", className: "liv-eye", "aria-pressed": shown ? "true" : "false",
              disabled: !!s.busy,
              title: shown ? (onBack ? "人物卡背面显示中，点击隐藏并停止注入" : "正在随人设注入，点击停止注入") : "已停止注入，点击恢复并显示",
              "aria-label": eyeLabel,
              onClick: function () { toggleFlag(f.key); },
            }, eyeIcon(shown))
          )
        );
      }
      var groups = ["基本", "形体", "外观"];

      return h("div", { className: "liv-grid liv-tab-enter" },
        s.error ? h("div", { className: "liv-c12 liv-err", role: "alert" }, s.error) : null,
        s.dirty ? h("div", { className: "liv-c12 liv-note", role: "status" }, "有未保存的人设修改，离开页面前请先保存。") : null,

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "人物资料"), h("span", { className: "liv-meta" }, "显示与注入同步")),
          h("div", { className: "liv-meta" }, "眼睛开关控制该字段是否随人设注入提示词；标注「背面」的字段同时控制是否显示在人物卡背面。改动即时保存。"),
          groups.map(function (g) {
            var fields = PROFILE_FIELDS.filter(function (f) { return f.group === g; });
            return h("div", { key: g, className: "liv-form-group" },
              h("div", { className: "liv-form-legend" }, g),
              h("div", { className: "liv-form-grid" }, fields.map(fieldControl))
            );
          }),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", disabled: !!s.busy || !s.data, onClick: saveProfile }, s.busy === "save" ? "保存中…" : "保存资料"),
            h("button", { type: "button", className: "liv-btn", disabled: !!s.busy || !s.data, onClick: calcFromBirthday }, "按生日推算年龄 / 星座")
          ),
          feedback("profile"),
          feedback("flags")
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "全量人设"), h("span", { className: "liv-meta" }, sourceText + "，" + String(s.full || "").length + " 字")),
          h("textarea", {
            className: "liv-area tall", "aria-label": "全量人设", value: s.full, disabled: !!s.busy, placeholder: "把完整人设粘贴到这里",
            onChange: function (e) { setFull(e.target.value); },
          }),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", disabled: !!s.busy || !s.data, onClick: saveFull }, "保存全量人设"),
            h("span", { className: "liv-meta" }, "角色扮演模式整份注入")
          ),
          feedback("full")
        ),

        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "简化人设"), h("span", { className: "liv-meta" }, String(s.summary || "").length + " 字")),
          h("textarea", {
            className: "liv-area tall", "aria-label": "简化人设", value: s.summary, disabled: !!s.busy, placeholder: "可手写，也可由 AI 从全量人设生成",
            onChange: function (e) { setSummary(e.target.value); },
          }),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn", disabled: !!s.busy || !s.data, onClick: saveSummary }, "保存简化人设"),
            h("button", { type: "button", className: "liv-btn", disabled: !!s.busy || !s.data, onClick: aiSimplify }, s.busy === "ai" ? "AI 精简中…" : "AI 精简"),
            h("span", { className: "liv-meta" }, "日常模式优先注入这一份；留空则按分节规则抽取")
          ),
          feedback("summary"),
          feedback("ai")
        )
      );
    }

    // ── 页签：自我 ──────────────────────────────────────────────────────────
    function SelfTab(props) {
      var st = useState({ loading: true, error: "", d: null, note: "", imagineText: "", busy: false, analyzeBusy: false, analyzeMsg: "", analyzeErr: false, noteMsg: "", noteErr: "", imagineMsg: "", imagineErr: "" });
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

      function post(path, body, okMsg, area) {
        if (s.busy || s.analyzeBusy) return;
        set(function (p) {
          var next = Object.assign({}, p, { busy: area });
          next[area + "Msg"] = ""; next[area + "Err"] = "";
          return next;
        });
        postJson(API + path, Object.assign({ sessionId: sessionId }, body)).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) {
              var next = Object.assign({}, p, { busy: "" });
              if (area === "note") next.note = ""; else next.imagineText = "";
              next[area + "Msg"] = okMsg; next[area + "Err"] = "";
              return next;
            });
            load();
          } else set(function (p) {
            var next = Object.assign({}, p, { busy: "" });
            next[area + "Msg"] = ""; next[area + "Err"] = "操作失败：" + errText(r);
            return next;
          });
        }).catch(function () {
          if (!alive.current) return;
          set(function (p) {
            var next = Object.assign({}, p, { busy: "" });
            next[area + "Msg"] = ""; next[area + "Err"] = "操作失败：网络错误";
            return next;
          });
        });
      }
      function analyzeThinking() {
        if (s.analyzeBusy || s.busy) return;
        set(function (p) { return Object.assign({}, p, { analyzeBusy: true, analyzeMsg: "", analyzeErr: false }); });
        postJson(API + "/thinking/analyze", { sessionId: sessionId }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { analyzeBusy: false, analyzeErr: false, analyzeMsg: r.body.added ? ("新原则：" + (r.body.principle || "")) : "已有类似原则，未重复添加" }); });
          else set(function (p) { return Object.assign({}, p, { analyzeBusy: false, analyzeErr: true, analyzeMsg: "分析未完成：" + errText(r) }); });
          load();
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { analyzeBusy: false, analyzeErr: true, analyzeMsg: "分析未完成：网络错误" }); }); });
      }

      if (s.loading && !s.d) return h("div", { className: "liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中");
      if (s.error && !s.d) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载")
        )
      );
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

      return h("div", { className: "liv-grid liv-tab-enter" },
        s.error ? h("div", { className: "liv-c12 liv-err", role: "alert" }, s.error) : null,

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "自我"), h("span", { className: "liv-tag" }, modeLabel(d.mode) + "，" + smZh)),
          d.snapshot ? h("div", { className: "liv-note", style: { color: "var(--dsw-alias-label-primary)" } }, d.snapshot) : h("div", { className: "liv-note" }, "还没有自我快照"),
          self.autobiography ? h("div", { className: "liv-note", style: { whiteSpace: "pre-wrap" } }, "自传：" + self.autobiography) : h("div", { className: "liv-note" }, "自传还是空的"),
          sm === "strong"
            ? h("div", { className: "liv-inline" },
                h("input", { className: "liv-input", style: { flex: "1 1 170px" }, disabled: !!s.busy || s.analyzeBusy, placeholder: "写一条自传", "aria-label": "自传内容", value: s.note, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { note: v, noteMsg: "", noteErr: "" }); }); } }),
                h("button", { type: "button", className: "liv-btn primary", disabled: !!s.busy || s.analyzeBusy, onClick: function () { var text = String(s.note || "").trim(); if (!text) { set(function (p) { return Object.assign({}, p, { noteMsg: "", noteErr: "请先写一条自传" }); }); return; } post("/self/note", { text: text }, "已写进自传", "note"); } }, s.busy === "note" ? "保存中…" : "写自传"),
                s.noteMsg ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.noteMsg) : null,
                s.noteErr ? h("span", { className: "liv-err", role: "alert" }, s.noteErr) : null
              )
            : h("div", { className: "liv-note" }, sm === "readonly" ? "角色扮演模式只读，切到女友模式才能写自传" : "日常模式不加载自传")
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "美德六轴"), h("span", { className: "liv-meta" }, "离出生值 ±0.25，每 7 天变化不超过 0.02")),
          h("div", { className: "liv-bars2" },
            axesOrder.map(function (k) { return h(Bar, { key: k, label: labels[k] || k, value: axes[k], tone: "indigo", text: num(axes[k]).toFixed(2) }); })
          )
        ),

        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "成长复盘"), h("span", { className: "liv-meta" }, "女友模式每 12 轮一次")),
          (growth.reviews || []).length
            ? h("div", { className: "liv-list" }, growth.reviews.slice(-4).reverse().map(function (r, i) { return h("div", { key: i, className: "liv-item" }, h("span", { className: "liv-meta liv-mono", style: { flex: "0 0 auto" } }, String(r.at || "").slice(5, 16).replace("T", " ")), h("div", { className: "txt" }, r.summary || "")); }))
            : h("div", { className: "liv-note" }, "暂无复盘"),
          (growth.drifts || []).length ? h("div", { className: "liv-note" }, "漂移：" + growth.drifts.slice(-4).map(function (x) { return (x.label || x.axis) + " " + (num(x.delta) > 0 ? "+" : "") + num(x.delta) + (x.why ? "（" + x.why + "）" : ""); }).join("；")) : null
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "连续性"), h("span", { className: "liv-meta" }, "跨会话延续 ≤20 字")),
          h("div", { className: "liv-kv" }, h("span", { className: "liv-k" }, "上次说到"), h("span", { className: "liv-v" }, cont.lastTopic || "无")),
          (cont.openLoops || []).length ? h("div", { className: "liv-note" }, "未收尾：" + cont.openLoops.join("，")) : null,
          d.continuityLine ? h("div", { className: "liv-note" }, d.continuityLine) : null
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "想象池"), h("span", { className: "liv-meta" }, "不与真实记忆混写，2 小时冷却")),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 170px" }, disabled: !!s.busy || s.analyzeBusy, placeholder: "她自己瞎想的一条", "aria-label": "想象内容", value: s.imagineText, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { imagineText: v, imagineMsg: "", imagineErr: "" }); }); } }),
            h("button", { type: "button", className: "liv-btn", disabled: !!s.busy || s.analyzeBusy, onClick: function () { var text = String(s.imagineText || "").trim(); if (!text) { set(function (p) { return Object.assign({}, p, { imagineMsg: "", imagineErr: "先写一句想象，再记下来" }); }); return; } post("/imagine", { text: text }, "已记下", "imagine"); } }, s.busy === "imagine" ? "保存中…" : "记一条"),
            s.imagineMsg ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.imagineMsg) : null,
            s.imagineErr ? h("span", { className: "liv-err", role: "alert" }, s.imagineErr) : null
          ),
          ((d.imagination && d.imagination.pool) || []).length ? h("div", { className: "liv-list" }, d.imagination.pool.slice().reverse().map(function (x, i) { return h("div", { key: i, className: "liv-note" }, (x.text || "") + "（" + hhmm(x.at) + "）"); })) : null
        ),

        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "思考链、原则与不变量")),
          h("div", { className: "liv-stack" },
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
                  h("button", { type: "button", className: "liv-btn sm", disabled: s.analyzeBusy || s.busy || !caps.length, onClick: analyzeThinking }, s.analyzeBusy ? "分析中…" : "分析最近回复"),
                  h("span", { className: "liv-meta" }, caps.length ? ("取最近 " + Math.min(4, caps.length) + " 条预览 / 成稿差分，交给分析器提炼一条原则") : "先聊几轮，有草稿与成稿差分后才能分析"),
                  s.analyzeMsg ? h("span", { className: s.analyzeErr ? "liv-err" : "liv-ok", role: s.analyzeErr ? "alert" : "status", "aria-live": "polite" }, s.analyzeMsg) : null
                ),
                caps.length ? h("details", { key: "tc", className: "liv-details" },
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
      var sentCap = useRef(mm.injectCap == null ? 0 : mm.injectCap);
      useEffect(function () {
        sentIntensity.current = Number(mm.intensity) || 0;
        sentCap.current = mm.injectCap == null ? 0 : mm.injectCap;
        set({ enabled: !!mm.enabled, intensity: Number(mm.intensity) || 0, cap: mm.injectCap == null ? 0 : mm.injectCap });
      }, [p.id, m, mm.enabled, mm.intensity, mm.injectCap]);
      function send(patch, prev) {
        props.onConfig(Object.assign({ id: p.id, mode: m }, patch), (p.name || p.id) + " 的" + modeLabel(m) + "已更新").then(function (ok) {
          if (ok || !prev) return;
          if (prev.intensity != null) sentIntensity.current = prev.intensity;
          if (prev.cap != null) sentCap.current = prev.cap;
          set(function (q) { return Object.assign({}, q, prev); });
        });
      }
      function commitIntensity() {
        if (Math.abs(s.intensity - sentIntensity.current) < 1e-6) return;
        var prevInt = sentIntensity.current;
        sentIntensity.current = s.intensity;
        send({ intensity: s.intensity }, { enabled: s.enabled, intensity: prevInt, cap: s.cap });
      }
      function commitCap() {
        var raw = String(s.cap == null ? "" : s.cap).trim();
        var v = raw === "" ? NaN : Number(raw);
        if (!Number.isFinite(v)) { set(function (q) { return Object.assign({}, q, { cap: sentCap.current }); }); return; }
        v = Math.max(0, Math.min(4000, Math.round(v)));
        if (v === sentCap.current) { set(function (q) { return Object.assign({}, q, { cap: v }); }); return; }
        var prevCap = sentCap.current;
        sentCap.current = v;
        set(function (q) { return Object.assign({}, q, { cap: v }); });
        send({ injectCap: v }, { enabled: s.enabled, intensity: s.intensity, cap: prevCap });
      }
      var disabled = !!props.busy;
      return h("div", { className: "liv-mrow" },
        h("span", { className: "name" }, modeLabel(m)),
        h("label", { className: "liv-check" },
          h("input", { type: "checkbox", checked: s.enabled, disabled: disabled, onChange: function (e) { var v = !!e.target.checked; var prev = { enabled: s.enabled, intensity: s.intensity, cap: s.cap }; set(function (q) { return Object.assign({}, q, { enabled: v }); }); send({ enabled: v }, prev); } }),
          "启用"
        ),
        h("input", {
          type: "range", min: 0, max: 1, step: 0.05, value: s.intensity, disabled: disabled, "aria-label": modeLabel(m) + " 强度",
          onChange: function (e) { var v = Number(e.target.value); set(function (q) { return Object.assign({}, q, { intensity: v }); }); },
          onPointerUp: commitIntensity,
          onKeyUp: function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") commitIntensity(); },
          onBlur: commitIntensity,
        }),
        h("span", { className: "num" }, Math.round(s.intensity * 100) + "%"),
        h("span", { className: "liv-meta" }, "上限"),
        h("input", {
          type: "number", className: "liv-input", min: 0, max: 4000, value: s.cap, disabled: disabled, "aria-label": modeLabel(m) + " 注入上限",
          onChange: function (e) { set(function (q) { return Object.assign({}, q, { cap: e.target.value }); }); },
          onBlur: commitCap,
        })
      );
    }

    function PluginsTab(props) {
      var st = useState({ loading: true, error: "", data: null, feed: {}, path: "", filter: "all", busy: false, openThird: true });
      var s = st[0], set = st[1];
      var alive = useAlive();
      function setFb(area, patch) {
        set(function (p) {
          var feed = Object.assign({}, p.feed || {});
          feed[area] = Object.assign({ msg: "", error: "" }, patch || {});
          return Object.assign({}, p, { feed: feed });
        });
      }
      function feedback(area) {
        var f = (s.feed || {})[area] || {};
        if (f.error) return h("div", { className: "liv-err", role: "alert" }, f.error);
        if (f.msg) return h("div", { className: "liv-ok", role: "status", "aria-live": "polite" }, f.msg);
        return null;
      }
      var currentMode = props.mode || "daily";
      var data = s.data || {};
      var plugins = data.plugins || [];

      var load = useCallback(function () {
        getJson(API + "/plugins").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { loading: false, error: "", data: r.body }); }); setFb("load", {}); }
          else { var msg = "插件数据不可用：" + errText(r); set(function (p) { return Object.assign({}, p, { loading: false, error: msg }); }); setFb("load", { error: msg }); }
        }).catch(function () { if (alive.current) { var msg = "插件数据刷新失败：网络错误"; set(function (p) { return Object.assign({}, p, { loading: false, error: msg }); }); setFb("load", { error: msg }); } });
      }, []);
      useEffect(function () { load(); }, [load]);

      function saveConfig(body, okMsg, done, area) {
        if (s.busy) return Promise.resolve(false);
        area = area || "plugin";
        setFb(area, {});
        set(function (p) { return Object.assign({}, p, { busy: true }); });
        return postJson(API + "/plugins/config", body).then(function (r) {
          if (!alive.current) return false;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { busy: false }); });
            setFb(area, { msg: okMsg });
            if (done) done();
            load();
            return true;
          }
          set(function (p) { return Object.assign({}, p, { busy: false }); });
          setFb(area, { error: "操作失败：" + errText(r) });
          return false;
        }).catch(function () {
          if (alive.current) {
            set(function (p) { return Object.assign({}, p, { busy: false }); });
            setFb(area, { error: "操作失败：网络错误" });
          }
          return false;
        });
      }
      function act(url, body, okMsg) {
        if (s.busy) return;
        setFb("import", {});
        set(function (p) { return Object.assign({}, p, { busy: true }); });
        postJson(url, body).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { busy: false, data: r.body.plugins ? Object.assign({}, p.data, { plugins: r.body.plugins }) : p.data }); });
            setFb("import", { msg: okMsg });
            load();
          } else { set(function (p) { return Object.assign({}, p, { busy: false }); }); setFb("import", { error: "操作失败：" + errText(r) }); }
        }).catch(function () { if (alive.current) { set(function (p) { return Object.assign({}, p, { busy: false }); }); setFb("import", { error: "操作失败：网络错误" }); } });
      }
      function setAllInstalled(enabled) {
        if (s.busy) return;
        var loaded = (data.plugins || []).filter(function (p) { return p.status === "loaded"; });
        if (!loaded.length) return;
        setFb("bulk", {});
        set(function (p) { return Object.assign({}, p, { busy: true }); });
        var tasks = loaded.map(function (p) {
          return postJson(API + "/plugins/config", { id: p.id, installed: enabled }).then(function (r) {
            return { p: p, ok: !!(r.ok && r.body && r.body.ok), err: errText(r) };
          }).catch(function () { return { p: p, ok: false, err: "网络错误" }; });
        });
        Promise.all(tasks).then(function (results) {
          if (!alive.current) return;
          var failed = results.filter(function (x) { return !x.ok; });
          var okCount = results.length - failed.length;
          var verb = enabled ? "启用" : "停用";
          if (failed.length) {
            setFb("bulk", { error: "部分插件" + verb + "失败：" + failed.map(function (x) { return (x.p.name || x.p.id) + "（" + x.err + "）"; }).join("；") + "（已成功 " + okCount + " 个）" });
          } else {
            setFb("bulk", { msg: "已全部" + verb });
          }
          set(function (p) { return Object.assign({}, p, { busy: false }); });
          load();
        });
      }

      if (s.loading && !s.data) return h("div", { className: "liv-grid" }, h("div", { className: "liv-c12 liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中"));
      if (s.error && !s.data) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载")
        )
      );
      var filtered = plugins.filter(function (p) {
        if (s.filter === "official") return !!p.official;
        if (s.filter === "user") return !p.official;
        return true;
      });
      var official = filtered.filter(function (p) { return !!p.official; });
      var third = filtered.filter(function (p) { return !p.official; });

      function pluginRow(p) {
        var loaded = p.status === "loaded";
        var installed = p.installed !== false;
        var mm = (p.modes && p.modes[currentMode]) || { enabled: false };
        var pages = Array.isArray(p.pages) ? p.pages : [];
        return h("div", { key: p.id, className: "liv-plugin" },
          h("div", { className: "liv-plugin-top" },
            h("details", { className: "liv-plugin-details" },
              h("summary", null,
                h("span", { className: "liv-plugin-row" },
                  h("span", { className: "chev", "aria-hidden": "true" }, "▶"),
                  h("span", { className: "pname" }, p.name || p.id),
                  h("span", { className: "slots" }, (p.provides || []).map(function (x) { return h("span", { key: x, className: "liv-slot-chip" }, x); })),
                  h("span", { className: "liv-dot" + (loaded && installed ? "" : " bad"), "aria-hidden": "true" }),
                  h("span", { className: "liv-meta" }, loaded ? (installed ? "已启用" : "已停用") : "加载失败")
                )
              ),
              h("div", { className: "liv-plugin-detail" },
                p.description ? h("div", { className: "liv-meta" }, p.description) : null,
                !loaded ? h("div", { className: "liv-err" }, p.error || "未知错误") : null,
                loaded ? h("div", { className: "liv-inline" },
                  h("span", { className: "liv-meta" }, "插件总开关"),
                  h("label", { className: "liv-check" },
                    h("input", { type: "checkbox", checked: installed, disabled: s.busy, onChange: function (e) { var v = !!e.target.checked; saveConfig({ id: p.id, installed: v }, (p.name || p.id) + " 已" + (v ? "启用" : "停用"), null, "plugin:" + p.id); } }),
                    installed ? "已启用" : "已停用"
                  ),
                  h("span", { className: "liv-meta" }, (p.official ? "官方" : "第三方") + (p.version ? " v" + p.version : ""))
                ) : null,
                loaded ? ["daily", "roleplay", "girlfriend"].map(function (m) {
                  return h(ModeRow, { key: p.id + ":" + m, plugin: p, mode: m, busy: s.busy, onConfig: function (body, msg) { return saveConfig(body, msg, null, "plugin:" + p.id); } });
                }) : null,
                loaded ? h("div", { className: "liv-inline" },
                  pages.map(function (pg) {
                    return h("button", { key: pg.id, type: "button", className: "liv-btn sm", onClick: function () { if (props.onOpenPluginPage) props.onOpenPluginPage("plugin:" + p.id + ":" + pg.id); } }, "打开 " + (pg.title || pg.id));
                  }),
                  h("button", { type: "button", className: "liv-btn sm ghost", disabled: s.busy, onClick: function () { saveConfig({ id: p.id, reset: true }, (p.name || p.id) + " 已恢复预设", null, "plugin:" + p.id); } }, "恢复预设")
                ) : null,
                feedback("plugin:" + p.id)
              )
            ),
            loaded ? h("label", { className: "liv-check liv-plugin-mode", title: "仅切换 " + modeLabel(currentMode) + " 模式的启用状态" },
              h("input", {
                type: "checkbox", checked: installed && !!mm.enabled, disabled: s.busy || !installed,
                "aria-label": (p.name || p.id) + " 当前模式 " + modeLabel(currentMode) + " 开关",
                onChange: function (e) {
                  var v = !!e.target.checked;
                  saveConfig({ id: p.id, mode: currentMode, enabled: v }, (p.name || p.id) + " 的" + modeLabel(currentMode) + "已" + (v ? "启用" : "停用"), null, "plugin:" + p.id);
                },
              }),
              "当前模式 " + modeLabel(currentMode)
            ) : null
          )
        );
      }

      return h("div", { className: "liv-grid liv-tab-enter" },
        feedback("load") ? h("div", { className: "liv-c12" }, feedback("load")) : null,

        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-plugin-filter" },
            h("div", { className: "liv-seg", role: "group", "aria-label": "插件筛选" },
              [{ v: "all", l: "全部 " + plugins.length }, { v: "official", l: "官方 " + plugins.filter(function (p) { return !!p.official; }).length }, { v: "user", l: "第三方 " + plugins.filter(function (p) { return !p.official; }).length }].map(function (x) {
                return h("button", { key: x.v, type: "button", "aria-pressed": s.filter === x.v ? "true" : "false", onClick: function () { set(function (p) { return Object.assign({}, p, { filter: x.v }); }); } }, x.l);
              })
            ),
            h("span", { className: "liv-grow" }),
            h("button", { type: "button", className: "liv-btn sm", disabled: s.busy, onClick: function () { setAllInstalled(true); } }, "全部启用"),
            h("button", { type: "button", className: "liv-btn sm ghost", disabled: s.busy, onClick: function () { setAllInstalled(false); } }, "全部停用")
          ),
          feedback("bulk"),
          h("div", { className: "liv-meta" }, "点插件行展开三档模式、强度与注入上限；当前模式 " + modeLabel(currentMode)),
          s.busy ? h("div", { className: "liv-meta", role: "status", "aria-live": "polite" }, "正在保存插件设置…") : null
        ),

        (s.filter !== "official") ? h("details", {
          className: "liv-sec liv-c12", open: s.openThird,
          onToggle: function (e) { var open = !!e.currentTarget.open; set(function (p) { return p.openThird === open ? p : Object.assign({}, p, { openThird: open }); }); },
        },
          h("summary", null, "第三方插件 · " + third.length + " 个"),
          third.length ? third.map(pluginRow) : h("div", { className: "liv-note" }, "还没有第三方插件，可在下方折叠区导入")
        ) : null,

        (s.filter !== "user") ? h("details", { className: "liv-sec liv-c12" },
          h("summary", null, "官方插件 · " + official.length + " 个（默认折叠）"),
          official.length ? official.map(pluginRow) : h("div", { className: "liv-note" }, "没有符合条件的官方插件")
        ) : null,

        h("details", { className: "liv-sec liv-c12" },
          h("summary", null, "导入插件"),
          h("div", { className: "liv-inline" },
            h("input", { className: "liv-input", style: { flex: "1 1 180px" }, disabled: s.busy, placeholder: "插件文件夹的本地路径", "aria-label": "插件文件夹路径", value: s.path, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { path: v }); }); } }),
            h("button", { type: "button", className: "liv-btn", disabled: s.busy, onClick: function () { var path = String(s.path || "").trim(); if (!path) { setFb("import", { error: "请先填写插件文件夹路径" }); return; } act(API + "/plugins/import", { path: path }, "已导入，启用后生效"); } }, "导入"),
            h("button", { type: "button", className: "liv-btn ghost", disabled: s.busy, onClick: function () { act(API + "/plugins/reload", {}, "已重新加载"); } }, "重新加载")
          ),
          feedback("import"),
          data.dir ? h("div", { className: "liv-note", style: { wordBreak: "break-all" } }, data.dir) : null
        )
      );
    }

    function PluginPage(props) {
      var st = useState({ loading: true, text: "", error: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var load = useCallback(function () {
        set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); });
        getJson(API + "/panel?panel=" + encodeURIComponent(props.panelId) + "&sessionId=" + encodeURIComponent(props.sessionId || "")).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) set(function (p) { return Object.assign({}, p, { loading: false, text: r.body.text || "", error: "" }); });
          else set(function (p) { return Object.assign({}, p, { loading: false, error: errText(r) }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "网络错误" }); }); });
      }, [props.panelId, props.sessionId]);
      useEffect(function () { load(); }, [load]);
      if (s.loading) return h("div", { className: "liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中");
      if (s.error) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-err", role: "alert", style: { paddingTop: 12 } }, s.error),
        h("div", { className: "liv-c12", style: { paddingTop: 12 } }, h("button", { type: "button", className: "liv-btn", onClick: load }, "重试"))
      );
      return h("div", { className: "liv-stack", style: { paddingTop: 12 } }, h("div", { className: "liv-note", style: { whiteSpace: "pre-wrap" } }, s.text || "这个页面还没有内容"));
    }

    // ── 页签：设置 ──────────────────────────────────────────────────────────
    var HORMONE_BIAS_FIELDS = [
      { k: "valence", label: "愉悦" }, { k: "arousal", label: "唤醒" }, { k: "control", label: "掌控" },
      { k: "anxiety", label: "焦虑" }, { k: "affection", label: "亲密" }, { k: "shame", label: "羞耻" },
    ];
    var HORMONE_CURVE_FIELDS = [
      { k: "follicular", label: "卵泡期" }, { k: "ovulation", label: "排卵期" },
      { k: "luteal", label: "黄体期" }, { k: "premenstrual", label: "经前期" },
    ];
    function HormoneForm(props) {
      var init = props.initial || {};
      function eventsText(ev) {
        return Object.keys(ev || {}).map(function (k) { return k + "=" + ev[k]; }).join("\n");
      }
      function initCurve() {
        var out = {};
        HORMONE_CURVE_FIELDS.forEach(function (f) { out[f.k] = String(init.curve && init.curve[f.k] != null ? init.curve[f.k] : 0.4); });
        return out;
      }
      function initBias() {
        var out = {};
        HORMONE_BIAS_FIELDS.forEach(function (f) { out[f.k] = String(init.bias && init.bias[f.k] != null ? init.bias[f.k] : 0); });
        return out;
      }
      var st = useState({
        id: init.id || "", name: init.name || "", halfLifeMin: String(init.halfLifeMin != null ? init.halfLifeMin : 60),
        curve: initCurve(), bias: initBias(), events: eventsText(init.events), note: init.note || "",
        localErr: "", localBusy: false, fieldErrs: {},
      });
      var s = st[0], set = st[1];
      useEffect(function () {
        set({
          id: init.id || "", name: init.name || "", halfLifeMin: String(init.halfLifeMin != null ? init.halfLifeMin : 60),
          curve: initCurve(), bias: initBias(), events: eventsText(init.events), note: init.note || "",
          localErr: "", localBusy: false, fieldErrs: {},
        });
      }, [props.formKey]);
      function dropFieldErr(p, key) {
        if (!p.fieldErrs || !p.fieldErrs[key]) return Object.assign({}, p, { localErr: "" });
        var fe = Object.assign({}, p.fieldErrs);
        delete fe[key];
        return Object.assign({}, p, { fieldErrs: fe, localErr: "" });
      }
      function upd(key, val) { set(function (p) { return dropFieldErr(Object.assign({}, p, { [key]: val }), key); }); }
      function setMap(which, key, val) {
        set(function (p) { var m = Object.assign({}, p[which]); m[key] = val; return dropFieldErr(Object.assign({}, p, { [which]: m }), which + "." + key); });
      }
      function reset() {
        var curve = {}, bias = {};
        HORMONE_CURVE_FIELDS.forEach(function (f) { curve[f.k] = "0.4"; });
        HORMONE_BIAS_FIELDS.forEach(function (f) { bias[f.k] = "0"; });
        set({ id: "", name: "", halfLifeMin: "60", curve: curve, bias: bias, events: "", note: "", localErr: "", localBusy: false, fieldErrs: {} });
      }
      function submit() {
        if (s.localBusy || props.disabled) return;
        var errs = {};
        var id = String(s.id || "").trim().toLowerCase();
        var name = String(s.name || "").trim();
        if (!id) errs.id = "请填写 ID";
        else if (!/^[a-z][a-z0-9_]{1,23}$/.test(id)) errs.id = "ID 需为 2–24 位小写字母/数字/下划线，且以字母开头";
        if (!name) errs.name = "请填写名称";
        var halfRaw = String(s.halfLifeMin == null ? "" : s.halfLifeMin).trim();
        var half = NaN;
        if (halfRaw === "") errs.halfLifeMin = "请填写半衰期（5–2880 分钟）";
        else {
          half = Number(halfRaw);
          if (!Number.isFinite(half) || half < 5 || half > 2880) errs.halfLifeMin = "半衰期需为 5–2880 之间的数字";
        }
        var curve = {}, bias = {};
        for (var i = 0; i < HORMONE_CURVE_FIELDS.length; i++) {
          var cf = HORMONE_CURVE_FIELDS[i];
          var craw = String(s.curve[cf.k] == null ? "" : s.curve[cf.k]).trim();
          if (craw === "") { errs["curve." + cf.k] = cf.label + "曲线值不能为空（0–1）"; continue; }
          var cv = Number(craw);
          if (!Number.isFinite(cv) || cv < 0 || cv > 1) { errs["curve." + cf.k] = cf.label + "曲线值需为 0–1 之间的数字"; continue; }
          curve[cf.k] = cv;
        }
        for (var j = 0; j < HORMONE_BIAS_FIELDS.length; j++) {
          var bf = HORMONE_BIAS_FIELDS[j];
          var braw = String(s.bias[bf.k] == null ? "" : s.bias[bf.k]).trim();
          if (braw === "") { errs["bias." + bf.k] = bf.label + "偏置不能为空（-0.125–0.125）"; continue; }
          var bv = Number(braw);
          if (!Number.isFinite(bv) || bv < -0.125 || bv > 0.125) { errs["bias." + bf.k] = bf.label + "偏置需为 -0.125–0.125 之间的数字"; continue; }
          bias[bf.k] = bv;
        }
        var events = {};
        var lines = String(s.events || "").split(/\r?\n/);
        for (var li = 0; li < lines.length; li++) {
          var line = lines[li].trim();
          if (!line) continue;
          var cut = line.indexOf("=");
          if (cut < 0) cut = line.indexOf(":");
          var ek = cut > 0 ? line.slice(0, cut).trim() : "";
          var evalRaw = cut > 0 ? line.slice(cut + 1).trim() : "";
          var ev = evalRaw === "" ? NaN : Number(evalRaw);
          if (!ek || !Number.isFinite(ev)) { errs.events = "第 " + (li + 1) + " 行格式应为「事件名=数值」，数值不能为空"; break; }
          if (ev < -1 || ev > 1) { errs.events = "第 " + (li + 1) + " 行「" + ek + "」权重需在 -1–1 之间"; break; }
          events[ek] = ev;
          if (Object.keys(events).length > 32) { errs.events = "事件权重最多 32 项"; break; }
        }
        var errKeys = Object.keys(errs);
        if (errKeys.length) {
          set(function (p) { return Object.assign({}, p, { localErr: errs[errKeys[0]], fieldErrs: errs }); });
          return;
        }
        set(function (p) { return Object.assign({}, p, { localBusy: true, localErr: "" }); });
        Promise.resolve(props.onSave({ id: id, name: name, halfLifeMin: half, curve: curve, bias: bias, events: events, note: String(s.note || "").trim() })).then(function (ok) {
          set(function (p) { return Object.assign({}, p, { localBusy: false }); });
          if (ok) reset();
          else set(function (p) { return Object.assign({}, p, { localErr: "保存失败，请检查输入是否在允许范围内（ID、数值范围、事件最多 32 项）后重试" }); });
        }, function (err) {
          set(function (p) { return Object.assign({}, p, { localBusy: false, localErr: (err && err.userMessage) || "保存失败：网络错误" }); });
        });
      }
      var busy = s.localBusy || !!props.disabled;
      var fid = "liv-hf-" + (props.initial && props.initial.id ? "e-" + props.initial.id : "n");
      function fErrId(key) { return fid + "-" + key.replace(/[^a-z0-9_-]/gi, "-"); }
      function fErr(key) {
        return s.fieldErrs && s.fieldErrs[key] ? h("span", { id: fErrId(key), className: "liv-err liv-field-err", role: "alert" }, s.fieldErrs[key]) : null;
      }
      function fDesc(key) { return s.fieldErrs && s.fieldErrs[key] ? fErrId(key) : undefined; }
      return h("div", { className: "liv-subcard" },
        h("div", { className: "liv-form-legend" }, props.initial ? "编辑自定义激素" : "新增自定义激素"),
        h("div", { className: "liv-form-grid" },
          h("label", { className: "liv-field" }, h("span", null, "ID（小写字母/数字/下划线）"),
            h("input", { className: "liv-input", value: s.id, readOnly: !!props.initial, disabled: busy, placeholder: "如 warm_glow", "aria-label": "自定义激素 ID", "aria-invalid": s.fieldErrs && s.fieldErrs.id ? "true" : "false", "aria-describedby": fDesc("id"), onChange: function (e) { upd("id", e.target.value); } }),
            fErr("id")
          ),
          h("label", { className: "liv-field" }, h("span", null, "名称（≤20 字）"),
            h("input", { className: "liv-input", value: s.name, maxLength: 20, disabled: busy, placeholder: "如 暖光素", "aria-label": "自定义激素名称", "aria-invalid": s.fieldErrs && s.fieldErrs.name ? "true" : "false", "aria-describedby": fDesc("name"), onChange: function (e) { upd("name", e.target.value); } }),
            fErr("name")
          ),
          h("label", { className: "liv-field" }, h("span", null, "半衰期（分钟，5–2880）"),
            h("input", { className: "liv-input", type: "number", min: 5, max: 2880, value: s.halfLifeMin, disabled: busy, "aria-label": "自定义激素半衰期", "aria-invalid": s.fieldErrs && s.fieldErrs.halfLifeMin ? "true" : "false", "aria-describedby": fDesc("halfLifeMin"), onChange: function (e) { upd("halfLifeMin", e.target.value); } }),
            fErr("halfLifeMin")
          )
        ),
        h("div", { className: "liv-form-legend" }, "周期曲线（0–1）"),
        h("div", { className: "liv-form-grid" },
          HORMONE_CURVE_FIELDS.map(function (f) {
            return h("label", { key: f.k, className: "liv-field" }, h("span", null, f.label),
              h("input", { className: "liv-input", type: "number", min: 0, max: 1, step: 0.05, value: s.curve[f.k], disabled: busy, "aria-label": f.label + "曲线值", "aria-invalid": s.fieldErrs && s.fieldErrs["curve." + f.k] ? "true" : "false", "aria-describedby": fDesc("curve." + f.k), onChange: function (e) { setMap("curve", f.k, e.target.value); } }),
              fErr("curve." + f.k)
            );
          })
        ),
        h("div", { className: "liv-form-legend" }, "六维情绪偏置（-0.125–0.125）"),
        h("div", { className: "liv-form-grid" },
          HORMONE_BIAS_FIELDS.map(function (f) {
            return h("label", { key: f.k, className: "liv-field" }, h("span", null, f.label),
              h("input", { className: "liv-input", type: "number", min: -0.125, max: 0.125, step: 0.01, value: s.bias[f.k], disabled: busy, "aria-label": f.label + "偏置", "aria-invalid": s.fieldErrs && s.fieldErrs["bias." + f.k] ? "true" : "false", "aria-describedby": fDesc("bias." + f.k), onChange: function (e) { setMap("bias", f.k, e.target.value); } }),
              fErr("bias." + f.k)
            );
          })
        ),
        h("label", { className: "liv-field" }, h("span", null, "事件权重（每行一条：事件名=数值，数值 -1–1，最多 32 项）"),
          h("textarea", { className: "liv-area", rows: 3, value: s.events, disabled: busy, placeholder: "被夸=0.04\n运动=0.02", "aria-label": "自定义激素事件权重", "aria-invalid": s.fieldErrs && s.fieldErrs.events ? "true" : "false", "aria-describedby": fDesc("events"), onChange: function (e) { upd("events", e.target.value); } }),
          fErr("events")
        ),
        h("label", { className: "liv-field" }, h("span", null, "备注（可选，≤160 字）"),
          h("input", { className: "liv-input", value: s.note, maxLength: 160, disabled: busy, "aria-label": "自定义激素备注", onChange: function (e) { upd("note", e.target.value); } })
        ),
        s.localErr ? h("div", { className: "liv-err", role: "alert" }, s.localErr) : null,
        h("div", { className: "liv-inline" },
          h("button", { type: "button", className: "liv-btn primary", disabled: busy, onClick: submit }, busy ? "保存中…" : (props.initial ? "更新自定义激素" : "保存自定义激素")),
          props.initial ? h("button", { type: "button", className: "liv-btn ghost", disabled: busy, onClick: function () { reset(); if (props.onCancel) props.onCancel(); } }, "取消编辑") : null
        )
      );
    }

    function SettingsTab(props) {
      var st = useState({
        loading: true, error: "", cfg: null, panels: [],
        defaultMode: "daily", markers: true,
        cyc: { enabled: false, lastStart: "", lengthDays: 28, periodDays: 5, flow: "medium" },
        cycMsg: "", cycErr: "", cycBad: "", hormoneMsg: "", hormoneErr: "", layoutMsg: "", layoutErr: "",
        generalMsg: "", generalErr: "", resetMsg: "", resetErr: "",
        dragId: "", dragOverId: "",
        generalBusy: false, cycleBusy: false, layoutBusy: false, hormoneBusy: false, resetBusy: false,
        confirmReset: false, confirmDeleteId: "", editHormone: null, hormoneFormSeq: 0,
      });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var confirmTimer = useRef(null);
      useEffect(function () { return function () { if (confirmTimer.current) clearTimeout(confirmTimer.current); }; }, []);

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
        if (s.generalBusy) return;
        set(function (p) { return Object.assign({}, p, { generalBusy: true, generalMsg: "", generalErr: "" }); });
        postJson(API + "/config", { defaultMode: s.defaultMode, markers: !!s.markers }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { generalBusy: false, generalMsg: "通用设置已保存", generalErr: "", cfg: r.body.config || p.cfg }); }); if (props.onReload) props.onReload(); }
          else set(function (p) { return Object.assign({}, p, { generalBusy: false, generalErr: "通用设置保存失败：" + errText(r), generalMsg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { generalBusy: false, generalErr: "通用设置保存失败：网络错误", generalMsg: "" }); }); });
      }
      function saveCycle() {
        if (s.cycleBusy) return;
        var c = s.cyc || {};
        var len = Number(c.lengthDays);
        var per = Number(c.periodDays);
        if (c.lengthDays === "" || c.lengthDays == null || !Number.isInteger(len) || len < 21 || len > 35) {
          set(function (p) { return Object.assign({}, p, { cycErr: "周期天数需为 21–35 的整数", cycBad: "length", cycMsg: "" }); });
          return;
        }
        if (c.periodDays === "" || c.periodDays == null || !Number.isInteger(per) || per < 3 || per > 7) {
          set(function (p) { return Object.assign({}, p, { cycErr: "经期天数需为 3–7 的整数", cycBad: "period", cycMsg: "" }); });
          return;
        }
        set(function (p) { return Object.assign({}, p, { cycleBusy: true, cycMsg: "", cycErr: "", cycBad: "" }); });
        postJson(API + "/physio/cycle", {
          sessionId: props.sessionId || undefined,
          enabled: !!c.enabled && !!c.lastStart,
          lastStart: c.lastStart || undefined,
          lengthDays: len,
          periodDays: per,
          flow: c.flow || "medium",
        }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var cy = r.body.cycle || {};
            var enabled = cy.enabled !== false && !!cy.lastStart;
            set(function (p) {
              var prevCy = p.cyc || {};
              var nextCy = {
                enabled: enabled,
                lastStart: cy.lastStart || "",
                lengthDays: cy.lengthDays != null ? cy.lengthDays : prevCy.lengthDays,
                periodDays: cy.periodDays != null ? cy.periodDays : prevCy.periodDays,
                flow: cy.flow || prevCy.flow || "medium",
              };
              var msg = enabled ? "周期已保存并启用" : (c.enabled && !cy.lastStart ? "周期已保存，但未填写有效的上次开始日，当前未启用" : "周期已保存，当前未启用");
              return Object.assign({}, p, {
                cycleBusy: false, cyc: nextCy, cycMsg: msg, cycErr: "",
                cfg: Object.assign({}, p.cfg, { physio: Object.assign({}, (p.cfg && p.cfg.physio) || {}, { cycle: cy }) }),
              });
            });
          } else set(function (p) { return Object.assign({}, p, { cycleBusy: false, cycErr: "周期保存失败：" + errText(r), cycMsg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { cycleBusy: false, cycErr: "周期保存失败：网络错误", cycMsg: "" }); }); });
      }
      function saveLayout(order, hidden, okMsg) {
        if (s.layoutBusy) return;
        set(function (p) { return Object.assign({}, p, { layoutBusy: true, layoutMsg: "", layoutErr: "" }); });
        postJson(API + "/panels/layout", { order: order, hidden: hidden }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { layoutBusy: false, panels: r.body.panels || p.panels, layoutMsg: okMsg || "面板排布已保存", layoutErr: "" }); });
            if (props.onReload) props.onReload();
          } else set(function (p) { return Object.assign({}, p, { layoutBusy: false, layoutErr: "排布保存失败：" + errText(r), layoutMsg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { layoutBusy: false, layoutErr: "排布保存失败：网络错误", layoutMsg: "" }); }); });
      }
      function reorderPanel(fromId, toId) {
        if (s.layoutBusy) return;
        var list = (s.panels || []).slice();
        var from = list.findIndex(function (x) { return x.id === fromId; });
        var to = list.findIndex(function (x) { return x.id === toId; });
        if (from < 0 || to < 0 || from === to) return;
        var moved = list.splice(from, 1)[0];
        // 统一语义：拖到目标行即插到目标之前（与顶线指示一致），向下拖也如此。
        var insertAt = list.findIndex(function (x) { return x.id === toId; });
        if (insertAt < 0) insertAt = list.length;
        list.splice(insertAt, 0, moved);
        saveLayout(list.map(function (x) { return x.id; }), list.filter(function (x) { return x.visible === false; }).map(function (x) { return x.id; }), "已移动「" + (moved.label || moved.id) + "」到第 " + (insertAt + 1) + " 位");
      }
      function movePanel(index, delta) {
        if (s.layoutBusy) return;
        var list = (s.panels || []).slice();
        var j = index + delta;
        if (j < 0 || j >= list.length) return;
        var tmp = list[index]; list[index] = list[j]; list[j] = tmp;
        saveLayout(list.map(function (x) { return x.id; }), list.filter(function (x) { return x.visible === false; }).map(function (x) { return x.id; }), "已" + (delta < 0 ? "上移" : "下移") + "「" + (list[j].label || list[j].id) + "」");
      }
      function togglePanel(id, visible) {
        if (s.layoutBusy) return;
        var list = (s.panels || []).slice();
        if (!visible && id === "settings") {
          set(function (p) { return Object.assign({}, p, { layoutErr: "设置页签不能隐藏", layoutMsg: "" }); });
          return;
        }
        if (!visible && list.filter(function (x) { return x.visible !== false; }).length <= 1) {
          set(function (p) { return Object.assign({}, p, { layoutErr: "至少保留一个可见页签", layoutMsg: "" }); });
          return;
        }
        var hidden = list.filter(function (x) { return x.visible === false; }).map(function (x) { return x.id; });
        if (visible) hidden = hidden.filter(function (x) { return x !== id; });
        else if (hidden.indexOf(id) < 0) hidden.push(id);
        saveLayout(list.map(function (x) { return x.id; }), hidden, visible ? "已显示该页签" : "已隐藏该页签");
      }
      function resetLayout() {
        if (s.layoutBusy) return;
        set(function (p) { return Object.assign({}, p, { layoutBusy: true, layoutMsg: "", layoutErr: "" }); });
        postJson(API + "/panels/layout", { order: [], hidden: [] }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) { set(function (p) { return Object.assign({}, p, { layoutBusy: false, panels: r.body.panels || [], layoutMsg: "已恢复默认排布", layoutErr: "" }); }); if (props.onReload) props.onReload(); }
          else set(function (p) { return Object.assign({}, p, { layoutBusy: false, layoutErr: "恢复排布失败：" + errText(r), layoutMsg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { layoutBusy: false, layoutErr: "恢复排布失败：网络错误", layoutMsg: "" }); }); });
      }
      function armTimer(fn) {
        if (confirmTimer.current) clearTimeout(confirmTimer.current);
        confirmTimer.current = setTimeout(function () { if (alive.current) fn(); }, 5000);
      }
      function resetSession() {
        if (s.resetBusy) return;
        if (!s.confirmReset) {
          set(function (p) { return Object.assign({}, p, { confirmReset: true, confirmDeleteId: "", resetMsg: "再点一次确认：清空当前会话的潮汐状态，操作不可撤销", resetErr: "" }); });
          armTimer(function () {
            set(function (p) {
              var next = { confirmReset: false };
              if (p.resetMsg && p.resetMsg.indexOf("再点一次确认") === 0) { next.resetMsg = ""; next.resetErr = ""; }
              return Object.assign({}, p, next);
            });
          });
          return;
        }
        if (confirmTimer.current) clearTimeout(confirmTimer.current);
        set(function (p) { return Object.assign({}, p, { resetBusy: true, resetMsg: "", resetErr: "" }); });
        Promise.resolve().then(function () { return props.onReset ? props.onReset() : Promise.reject(new Error("当前没有重置入口")); }).then(function () {
          if (!alive.current) return;
          set(function (p) { return Object.assign({}, p, { resetBusy: false, confirmReset: false, resetMsg: "本会话状态已重置", resetErr: "" }); });
        }).catch(function (err) {
          if (!alive.current) return;
          set(function (p) { return Object.assign({}, p, { resetBusy: false, confirmReset: false, resetErr: "重置失败：" + String((err && err.message) || "网络错误"), resetMsg: "" }); });
        });
      }
      function saveHormone(draft) {
        if (s.hormoneBusy) return Promise.resolve(false);
        set(function (p) { return Object.assign({}, p, { hormoneBusy: true, hormoneMsg: "", hormoneErr: "" }); });
        return postJson(API + "/physio/hormones", { draft: draft }).then(function (r) {
          if (!alive.current) return false;
          if (r.ok && r.body && r.body.ok) {
            var fresh = Array.isArray(r.body.customHormones) ? r.body.customHormones : null;
            set(function (p) {
              var cfgNext = fresh ? Object.assign({}, p.cfg, { physio: Object.assign({}, (p.cfg && p.cfg.physio) || {}, { customHormones: fresh }) }) : p.cfg;
              return Object.assign({}, p, { hormoneBusy: false, hormoneMsg: "已保存「" + draft.name + "」，下一次潮汐推进时生效", hormoneErr: "", editHormone: null, hormoneFormSeq: p.hormoneFormSeq + 1, cfg: cfgNext });
            });
            return true;
          }
          var msg = "保存激素失败：" + errText(r);
          set(function (p) { return Object.assign({}, p, { hormoneBusy: false, hormoneMsg: "" }); });
          return Promise.reject({ userMessage: msg });
        }, function () {
          if (alive.current) set(function (p) { return Object.assign({}, p, { hormoneBusy: false, hormoneMsg: "" }); });
          return Promise.reject({ userMessage: "保存激素失败：网络错误" });
        });
      }
      function deleteHormone(id, name) {
        if (s.hormoneBusy) return;
        if (s.confirmDeleteId !== id) {
          set(function (p) { return Object.assign({}, p, { confirmDeleteId: id, confirmReset: false, hormoneMsg: "再点一次确认删除「" + (name || id) + "」", hormoneErr: "" }); });
          armTimer(function () {
            set(function (p) {
              var next = { confirmDeleteId: "" };
              if (p.hormoneMsg && p.hormoneMsg.indexOf("再点一次确认删除") === 0) { next.hormoneMsg = ""; next.hormoneErr = ""; }
              return Object.assign({}, p, next);
            });
          });
          return;
        }
        if (confirmTimer.current) clearTimeout(confirmTimer.current);
        set(function (p) { return Object.assign({}, p, { hormoneBusy: true, confirmDeleteId: "", hormoneMsg: "", hormoneErr: "" }); });
        delJson(API + "/physio/hormones", { id: id }).then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var freshH = Array.isArray(r.body.customHormones) ? r.body.customHormones : null;
            set(function (p) {
              var wasEditing = p.editHormone && p.editHormone.id === id;
              var cfgNext = freshH ? Object.assign({}, p.cfg, { physio: Object.assign({}, (p.cfg && p.cfg.physio) || {}, { customHormones: freshH }) }) : p.cfg;
              return Object.assign({}, p, { hormoneBusy: false, editHormone: wasEditing ? null : p.editHormone, hormoneFormSeq: wasEditing ? p.hormoneFormSeq + 1 : p.hormoneFormSeq, cfg: cfgNext, hormoneMsg: "已删除：" + (name || id), hormoneErr: "" });
            });
          } else set(function (p) { return Object.assign({}, p, { hormoneBusy: false, hormoneErr: "删除激素失败：" + errText(r), hormoneMsg: "" }); });
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { hormoneBusy: false, hormoneErr: "删除激素失败：网络错误", hormoneMsg: "" }); }); });
      }
      if (s.loading && !s.cfg) return h("div", { className: "liv-sub", style: { paddingTop: 12 }, role: "status", "aria-live": "polite" }, "加载中");
      if (s.error && !s.cfg) return h("div", { className: "liv-grid" },
        h("div", { className: "liv-c12 liv-sec" },
          h("div", { className: "liv-err", role: "alert" }, s.error),
          h("button", { type: "button", className: "liv-btn", onClick: function () { set(function (p) { return Object.assign({}, p, { loading: true, error: "" }); }); load(); } }, "重新加载")
        )
      );
      var c = s.cyc || {};
      var panels = s.panels || [];
      var customH = ((s.cfg && s.cfg.physio && s.cfg.physio.customHormones) || []);

      return h("div", { className: "liv-grid liv-tab-enter" },
        s.error ? h("div", { className: "liv-c12 liv-err", role: "alert" }, s.error) : null,

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "通用"), h("span", { className: "liv-meta" }, "默认模式用于没有单独设定的会话")),
          h("label", { className: "liv-field", style: { maxWidth: 190 } },
            h("span", null, "全局默认模式"),
            h("select", { className: "liv-select", value: s.defaultMode, disabled: s.generalBusy, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { defaultMode: v, generalMsg: "", generalErr: "" }); }); } },
              h("option", { value: "daily" }, "日常"), h("option", { value: "roleplay" }, "角色扮演"), h("option", { value: "girlfriend" }, "女友")
            )
          ),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: !!s.markers, disabled: s.generalBusy, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { markers: v, generalMsg: "", generalErr: "" }); }); } }),
            "注入文本带段落标记"
          ),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn primary", disabled: s.generalBusy, onClick: saveGeneral }, s.generalBusy ? "保存中…" : "保存通用设置"),
            h("button", { type: "button", className: "liv-btn ghost" + (s.confirmReset ? " danger" : ""), disabled: s.resetBusy, onClick: resetSession }, s.resetBusy ? "重置中…" : (s.confirmReset ? "确认重置本会话状态" : "重置本会话状态"))
          ),
          s.generalMsg ? h("div", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.generalMsg) : null,
          s.generalErr ? h("div", { className: "liv-err", role: "alert" }, s.generalErr) : null,
          s.resetMsg ? h("div", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.resetMsg) : null,
          s.resetErr ? h("div", { className: "liv-err", role: "alert" }, s.resetErr) : null
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "页签排布"), h("span", { className: "liv-meta" }, "拖拽或 ↑↓ 排序；设置页签固定显示，且至少保留一个可见页签")),
          panels.length ? h("div", null, panels.map(function (p, i) {
            var vis = p.visible !== false;
            var dragging = s.dragId === p.id;
            var over = s.dragOverId === p.id && s.dragId && s.dragId !== p.id;
            var lockedSettings = p.id === "settings";
            var lastVisible = vis && panels.filter(function (x) { return x.visible !== false; }).length <= 1;
            var lockHide = vis && (lockedSettings || lastVisible);
            return h("div", {
              key: p.id,
              className: "liv-layout-row" + (vis ? "" : " hidden") + (dragging ? " dragging" : "") + (over ? " dragover" : ""),
              draggable: !s.layoutBusy,
              title: lockedSettings ? "设置页签不能隐藏" : "按住拖动调整页签顺序",
              onDragStart: function (e) {
                if (s.layoutBusy) { if (e && e.preventDefault) e.preventDefault(); return; }
                set(function (prev) { return Object.assign({}, prev, { dragId: p.id, dragOverId: "" }); });
                if (e && e.dataTransfer) { try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); } catch (err) { /* ignore */ } }
              },
              onDragOver: function (e) {
                if (e && e.preventDefault) e.preventDefault();
                if (e && e.dataTransfer) { try { e.dataTransfer.dropEffect = "move"; } catch (err) { /* ignore */ } }
                if (s.dragId && s.dragId !== p.id && s.dragOverId !== p.id) set(function (prev) { return Object.assign({}, prev, { dragOverId: p.id }); });
              },
              onDragLeave: function () {
                if (s.dragOverId === p.id) set(function (prev) { return Object.assign({}, prev, { dragOverId: "" }); });
              },
              onDrop: function (e) {
                if (e && e.preventDefault) e.preventDefault();
                var from = s.dragId || (e && e.dataTransfer ? e.dataTransfer.getData("text/plain") : "");
                set(function (prev) { return Object.assign({}, prev, { dragId: "", dragOverId: "" }); });
                if (from && from !== p.id) reorderPanel(from, p.id);
              },
              onDragEnd: function () { set(function (prev) { return Object.assign({}, prev, { dragId: "", dragOverId: "" }); }); },
            },
              h("span", { className: "liv-drag-handle", "aria-hidden": "true" }, "⋮⋮"),
              h("span", { className: "nm" }, (i + 1) + ". " + (p.label || p.id)),
              h("button", { type: "button", className: "liv-btn sm ghost", "aria-label": "上移 " + (p.label || p.id), disabled: s.layoutBusy || i === 0, onClick: function () { movePanel(i, -1); } }, h("span", { "aria-hidden": "true" }, "↑")),
              h("button", { type: "button", className: "liv-btn sm ghost", "aria-label": "下移 " + (p.label || p.id), disabled: s.layoutBusy || i === panels.length - 1, onClick: function () { movePanel(i, 1); } }, h("span", { "aria-hidden": "true" }, "↓")),
              h("label", { className: "liv-check", title: lockHide ? (lockedSettings ? "设置页签不能隐藏" : "至少保留一个可见页签") : undefined },
                h("input", { type: "checkbox", checked: vis, disabled: s.layoutBusy || lockHide, onChange: function (e) { togglePanel(p.id, !!e.target.checked); } }),
                vis ? "显示" : "已隐藏"
              )
            );
          })) : h("div", { className: "liv-note" }, "暂无页签信息"),
          h("div", { className: "liv-inline" },
            h("button", { type: "button", className: "liv-btn ghost", disabled: s.layoutBusy, onClick: resetLayout }, "恢复默认排布"),
            s.layoutMsg ? h("span", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.layoutMsg) : null,
            s.layoutErr ? h("span", { className: "liv-err", role: "alert" }, s.layoutErr) : null
          )
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "生理周期"), h("span", { className: "liv-meta" }, "只影响模拟，不是医疗建议")),
          h("label", { className: "liv-check" },
            h("input", { type: "checkbox", checked: !!c.enabled, disabled: s.cycleBusy, onChange: function (e) { var v = !!e.target.checked; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { enabled: v }), cycMsg: "", cycErr: "" }); }); } }),
            "启用周期模拟"
          ),
          h("div", { className: "liv-inline" },
            h("label", { className: "liv-field", style: { width: 140 } }, h("span", null, "上次开始日"),
              h("input", { className: "liv-input", type: "date", disabled: s.cycleBusy, value: c.lastStart || "", onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { lastStart: v }), cycMsg: "", cycErr: "" }); }); } })
            ),
            h("label", { className: "liv-field", style: { width: 92 } }, h("span", null, "周期天数"),
              h("input", { className: "liv-input", type: "number", min: 21, max: 35, disabled: s.cycleBusy, value: c.lengthDays == null ? "" : c.lengthDays, "aria-invalid": s.cycBad === "length" ? "true" : "false", "aria-describedby": s.cycBad === "length" ? "liv-cyc-err" : undefined, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { lengthDays: v }), cycMsg: "", cycErr: "", cycBad: "" }); }); } })
            ),
            h("label", { className: "liv-field", style: { width: 92 } }, h("span", null, "经期天数"),
              h("input", { className: "liv-input", type: "number", min: 3, max: 7, disabled: s.cycleBusy, value: c.periodDays == null ? "" : c.periodDays, "aria-invalid": s.cycBad === "period" ? "true" : "false", "aria-describedby": s.cycBad === "period" ? "liv-cyc-err" : undefined, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { periodDays: v }), cycMsg: "", cycErr: "", cycBad: "" }); }); } })
            ),
            h("label", { className: "liv-field", style: { width: 96 } }, h("span", null, "经量"),
              h("select", { className: "liv-select", disabled: s.cycleBusy, value: c.flow || "medium", onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { cyc: Object.assign({}, p.cyc, { flow: v }), cycMsg: "", cycErr: "" }); }); } },
                h("option", { value: "light" }, "少"), h("option", { value: "medium" }, "中"), h("option", { value: "heavy" }, "多")
              )
            ),
            h("button", { type: "button", className: "liv-btn primary", style: { alignSelf: "flex-end" }, disabled: s.cycleBusy, onClick: saveCycle }, s.cycleBusy ? "保存中…" : "保存周期"),
            s.cycMsg ? h("span", { className: "liv-ok", style: { alignSelf: "flex-end", paddingBottom: 6 }, role: "status", "aria-live": "polite" }, s.cycMsg) : null,
            s.cycErr ? h("span", { id: "liv-cyc-err", className: "liv-err", role: "alert" }, s.cycErr) : null
          )
        ),

        h("section", { className: "liv-sec liv-c6" },
          h("div", { className: "liv-sec-h" }, h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "自定义激素"), h("span", { className: "liv-meta" }, customH.length + " / 12 · 在基础 17 项之外追加，随潮汐一起推进")),
          h(HormoneForm, { key: s.hormoneFormSeq, formKey: s.hormoneFormSeq, initial: s.editHormone, disabled: s.hormoneBusy, onSave: saveHormone, onCancel: function () { set(function (p) { return Object.assign({}, p, { editHormone: null }); }); } }),
          customH.length ? h("div", { className: "liv-rowlist" }, customH.map(function (ch) {
            var biasText = HORMONE_BIAS_FIELDS.filter(function (f) { return ch.bias && ch.bias[f.k]; }).map(function (f) { return f.label + " " + (ch.bias[f.k] > 0 ? "+" : "") + num(ch.bias[f.k]).toFixed(2); }).join("，");
            return h("div", { key: ch.id, className: "liv-item" },
              h("div", { className: "txt" },
                h("div", null, ch.name + " ", h("span", { className: "liv-mono liv-meta" }, ch.id)),
                h("div", { className: "liv-meta" }, "半衰期 " + (ch.halfLifeMin || 60) + " 分 · " + (biasText || "无情绪偏置") + (ch.note ? " · " + ch.note : ""))
              ),
              h("div", { className: "liv-inline" },
                h("button", { type: "button", className: "liv-btn sm ghost", disabled: s.hormoneBusy, onClick: function () { set(function (p) { return Object.assign({}, p, { editHormone: ch, hormoneFormSeq: p.hormoneFormSeq + 1, hormoneMsg: "" }); }); } }, "编辑"),
                h("button", { type: "button", className: "liv-btn sm ghost danger", disabled: s.hormoneBusy, onClick: function () { deleteHormone(ch.id, ch.name); } }, s.confirmDeleteId === ch.id ? "确认删除" : "删除")
              )
            );
          })) : h("div", { className: "liv-note" }, "还没有自定义激素。可在上方新增；保存后会在下一次潮汐推进时生效。"),
          s.hormoneMsg ? h("div", { className: "liv-ok", role: "status", "aria-live": "polite" }, s.hormoneMsg) : null,
          s.hormoneErr ? h("div", { className: "liv-err", role: "alert" }, s.hormoneErr) : null
        )
      );
    }

    // ── 页签：日志 ──────────────────────────────────────────────────────────
    var LOG_KINDS = [
      { id: "turn", label: "轮次", color: "var(--liv-log-turn, #0c645d)" },
      { id: "persona", label: "人设", color: "var(--liv-log-persona, #7d560f)" },
      { id: "proactive", label: "主动", color: "var(--liv-log-proactive, #43539a)" },
      { id: "plugin", label: "插件", color: "var(--liv-log-plugin, #506b6e)" },
      { id: "error", label: "错误", color: "var(--liv-log-error, #a1281d)" },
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
      return "var(--liv-log-plugin, #506b6e)";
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
    function logSearchTextOf(entry) {
      if (entry == null) return "";
      if (typeof entry.detail === "string") return entry.detail;
      try { return JSON.stringify(entry); } catch (e) { return logSummaryOf(entry); }
    }

    function LogTab() {
      function allKinds() {
        var map = {};
        LOG_KINDS.forEach(function (k) { map[k.id] = true; });
        return map;
      }
      var st = useState({ loading: true, clearing: false, error: "", entries: [], kinds: allKinds(), keyword: "", expanded: {}, msg: "", confirmClear: false, file: "", files: [], total: 0, date: "" });
      var s = st[0], set = st[1];
      var alive = useAlive();
      var clearTimer = useRef(null);
      useEffect(function () { return function () { if (clearTimer.current) clearTimeout(clearTimer.current); }; }, []);

      var load = useCallback(function (keepError) {
        set(function (p) { return Object.assign({}, p, { loading: true, error: keepError ? p.error : "" }); });
        getJson(API + "/log?lines=500").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            var lines = r.body.lines || [];
            set(function (p) {
              return Object.assign({}, p, {
                loading: false, error: keepError ? p.error : "",
                entries: lines, file: r.body.file || "", files: r.body.files || [],
                total: r.body.total != null ? r.body.total : lines.length,
                date: r.body.date || "",
              });
            });
          } else {
            set(function (p) { return Object.assign({}, p, { loading: false, error: "日志接口不可用：" + errText(r) }); });
          }
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { loading: false, error: "日志读取失败：网络错误" }); }); });
      }, []);
      useEffect(function () { load(false); }, [load]);

      function toggleKind(id) {
        set(function (p) {
          var next = Object.assign({}, p.kinds);
          next[id] = !next[id];
          return Object.assign({}, p, { kinds: next });
        });
      }
      function toggleAllKinds() {
        set(function (p) {
          var allOn = LOG_KINDS.every(function (k) { return !!p.kinds[k.id]; });
          var next = {};
          LOG_KINDS.forEach(function (k) { next[k.id] = !allOn; });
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
      function disarmClear() {
        if (clearTimer.current) clearTimeout(clearTimer.current);
        clearTimer.current = null;
      }
      function clearLog() {
        if (s.clearing) return;
        if (!s.confirmClear) {
          set(function (p) { return Object.assign({}, p, { confirmClear: true, error: "", msg: "再点一次确认清空今天的日志" }); });
          armClearTimer();
          return;
        }
        disarmClear();
        set(function (p) { return Object.assign({}, p, { clearing: true, confirmClear: false, msg: "", error: "" }); });
        delJson(API + "/log").then(function (r) {
          if (!alive.current) return;
          if (r.ok && r.body && r.body.ok) {
            set(function (p) { return Object.assign({}, p, { clearing: false, msg: "已清空 " + (r.body.removed || 0) + " 条", entries: [], total: 0, files: [] }); });
            load(false);
          } else {
            var b = r.body || {};
            var failed = Array.isArray(b.failedFiles) ? b.failedFiles.length : 0;
            var partial = b.removed ? "；已清理 " + b.removed + " 条，失败文件 " + failed + " 个，其余条目保留" : (failed ? "；失败文件 " + failed + " 个" : "");
            set(function (p) { return Object.assign({}, p, { clearing: false, error: "清空失败：" + errText(r) + partial }); });
            load(true);
          }
        }).catch(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { clearing: false, error: "清空失败：网络错误" }); }); });
      }
      function armClearTimer() {
        disarmClear();
        clearTimer.current = setTimeout(function () { if (alive.current) set(function (p) { return Object.assign({}, p, { confirmClear: false, msg: "" }); }); }, 5000);
      }

      function logHash(e) {
        var str = "";
        try { str = JSON.stringify(e); } catch (err) { str = ""; }
        var h = 5381;
        for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
        return (h >>> 0).toString(36);
      }

      var entries = s.entries || [];
      var kw = String(s.keyword || "").trim().toLowerCase();
      var activeKinds = LOG_KINDS.filter(function (k) { return !!s.kinds[k.id]; }).map(function (k) { return k.id; });
      var allOn = activeKinds.length === LOG_KINDS.length;
      var seenKeys = {};
      var indexed = entries.map(function (e) {
        var base = (e && e.id) ? ("id:" + e.id) : (String((e && e.t) || "") + "|" + String((e && e.kind) || "") + "|" + logHash(e));
        seenKeys[base] = (seenKeys[base] || 0) + 1;
        return { e: e, key: base + "#" + seenKeys[base] };
      });
      var shown = indexed.filter(function (item) {
        var e = item.e;
        var kind = logKindOf(e);
        if (activeKinds.indexOf(kind) < 0) return false;
        if (!kw) return true;
        var hay = (kind + " " + String((e && e.kind) || "") + " " + logSearchTextOf(e)).toLowerCase();
        return hay.indexOf(kw) >= 0;
      }).slice().reverse();
      var fileCount = (s.files || []).length;
      var filtering = !!kw || !allOn;
      var countText = s.total + " 条" + (filtering ? " · 命中 " + shown.length : "") + (entries.length < s.total ? "（显示最近 " + entries.length + " 条）" : "");
      var fileText = fileCount > 1 ? " · " + ((s.files || [])[0] || s.file || "") + " 等 " + fileCount + " 个文件" : (s.file ? " · " + s.file : "");
      var loadStatus = s.loading ? "读取中" : (s.error ? "读取失败" : "已读取");

      return h("div", { className: "liv-grid liv-tab-enter" },
        s.error ? h("div", { className: "liv-c12 liv-err", role: "alert" }, s.error) : null,
        h("section", { className: "liv-sec liv-c12" },
          h("div", { className: "liv-sec-h" },
            h("span", { className: "liv-sec-t", role: "heading", "aria-level": 2 }, "运行日志"),
            h("span", { className: "liv-meta" }, (s.date || "今日") + " · " + countText + fileText + " · " + loadStatus)
          ),
          fileCount > 1 ? h("details", { className: "liv-details" },
            h("summary", null, "跨 " + fileCount + " 个文件"),
            h("div", { className: "liv-list", style: { paddingTop: 6 } }, (s.files || []).map(function (f, i) { return h("div", { key: i, className: "liv-meta liv-mono", style: { wordBreak: "break-all" } }, f); }))
          ) : null,
          h("div", { className: "liv-log-tools liv-inline", style: { flexWrap: "wrap" } },
            LOG_KINDS.map(function (k) {
              var on = !!s.kinds[k.id];
              return h("button", {
                key: k.id, type: "button",
                className: "liv-btn sm" + (on ? "" : " ghost"),
                style: on ? { borderColor: k.color, color: k.color } : {},
                "aria-pressed": on ? "true" : "false",
                "aria-label": k.label + "类型日志：" + (on ? "已选中" : "未选中"),
                onClick: function () { toggleKind(k.id); },
              }, k.label);
            }),
            h("button", { type: "button", className: "liv-btn sm ghost", onClick: toggleAllKinds }, allOn ? "取消全选" : "全选类型"),
            h("input", {
              className: "liv-input", style: { maxWidth: 220 }, placeholder: "关键字过滤", "aria-label": "日志关键字过滤",
              value: s.keyword, onChange: function (e) { var v = e.target.value; set(function (p) { return Object.assign({}, p, { keyword: v }); }); },
            }),
            h("button", { type: "button", className: "liv-btn sm", disabled: s.loading || s.clearing, onClick: function () { load(false); } }, s.loading ? "读取中…" : "刷新"),
            h("button", {
              type: "button", className: "liv-btn sm ghost danger",
              disabled: s.clearing,
              onClick: clearLog, onBlur: function () {
                if (!s.confirmClear) return;
                setTimeout(function () {
                  if (alive.current && clearTimer.current) { disarmClear(); set(function (p) { return Object.assign({}, p, { confirmClear: false, msg: "" }); }); }
                }, 0);
              },
            }, s.clearing ? "清空中…" : (s.confirmClear ? "确认清空今日" : "清空今日")),
            s.msg ? h("span", { className: "liv-meta", role: "status", "aria-live": "polite" }, s.msg) : null
          )
        ),
        h("section", { className: "liv-sec liv-c12" },
          shown.length ? h("div", { className: "liv-log" }, shown.map(function (item) {
            var e = item.e;
            var kind = logKindOf(e);
            var key = item.key;
            var open = !!s.expanded[key];
            var raw = "";
            if (open) { try { raw = JSON.stringify(e, null, 2); } catch (err) { raw = ""; } }
            return h("div", { key: key, className: "liv-log-row" + (open ? " open" : "") },
              h("div", {
                className: "liv-log-line", role: "button", tabIndex: 0,
                "aria-expanded": open ? "true" : "false",
                onClick: function () { toggleRow(key); },
                onKeyDown: function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggleRow(key); } },
              },
                h("span", { className: "liv-mono liv-meta", style: { flex: "none" } }, logTimeOf(e)),
                h("span", { style: { flex: "none", color: logKindColor(kind), fontWeight: 600 } }, h("span", { className: "kdot", style: { background: logKindColor(kind) } }), String((e && e.kind) || "log")),
                h("span", { className: "liv-meta liv-log-sum" }, logSummaryOf(e))
              ),
              open ? h("pre", { className: "liv-mono", style: { margin: "6px 0 0", whiteSpace: "pre-wrap", fontSize: 12, opacity: 0.9 } }, raw) : null
            );
          })) : h("div", { className: "liv-note" }, entries.length ? "当前筛选没有命中，调整类型或关键字试试。" : "今天暂无日志。")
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
