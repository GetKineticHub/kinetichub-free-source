/**
 * Kinetic Comparison Table - editor-only styles.
 *
 * Shipped inside the editor script, not in the block stylesheet: index.css is
 * shared with the frontend and must not grow with editor rules (the frontend
 * stays byte-identical across editor work). CANVAS_CSS is printed inside the
 * block (the canvas iframe); PANEL_CSS inside the Inspector fill, which also
 * covers the paste dialog (both live in the parent document).
 */
export const CANVAS_CSS =
	`
.khct-editor { position: relative; }
.khct-editor .kh-ct__inner { min-width: 0; }
.khct-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin: 0 0 10px; padding: 8px 10px; border: 1px solid #e0e0e0; border-radius: 6px; background: #fff; color: #1e1e1e; font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
.khct-bar__group { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.khct-bar__label { font-weight: 600; }
.khct-bar__meta { color: #50575e; }
.khct-bar__spacer { flex: 1 1 auto; }
.khct-bar button { font: inherit; min-height: 30px; padding: 0 10px; border: 1px solid #949494; border-radius: 4px; background: #fff; color: #1e1e1e; cursor: pointer; }
.khct-bar button:hover:not(:disabled) { border-color: #1e1e1e; }
.khct-bar button[aria-pressed="true"] { background: #1e1e1e; border-color: #1e1e1e; color: #fff; }
.khct-bar button:disabled { opacity: .55; cursor: default; }
.khct-bar button:focus-visible, .khct-add button:focus-visible { outline: 2px solid var(--wp-admin-theme-color, #3858e9); outline-offset: 1px; }
.khct-bar__chip { padding: 2px 8px; border-radius: 10px; background: #f0f0f0; color: #1e1e1e; }
.khct-notice { margin: 0 0 10px; padding: 8px 12px; border-inline-start: 4px solid #3858e9; background: #f0f6fc; color: #1e1e1e; font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
.khct-notice--warning { border-color: #dba617; background: #fcf9e8; }
.khct-scroll { overflow-x: auto; }
.khct-editor .kh-ct__table th, .khct-editor .kh-ct__table td { position: relative; }
.khct-editor .is-active { outline: 2px solid var(--wp-admin-theme-color, #3858e9); outline-offset: -2px; }
.khct-cell { display: block; width: 100%; min-height: 24px; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: inherit; line-height: inherit; cursor: text; }
.khct-cell:focus { outline: none; }
.khct-cell:focus-visible { outline: 2px solid var(--wp-admin-theme-color, #3858e9); outline-offset: 2px; border-radius: 2px; }
.khct-empty { opacity: .55; font-style: italic; font-weight: 400; }
.khct-rowhead { font-weight: 600; text-align: start; }
.khct-editor .khct-rt { display: block; min-height: 1.4em; cursor: text; }
.khct-edit { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.khct-edit__value { min-width: 4em; }
.khct-kinds { display: inline-flex; flex-wrap: wrap; justify-content: center; gap: 2px; }
.khct-kind { min-width: 24px; min-height: 24px; padding: 0 4px; border: 1px solid #949494; border-radius: 3px; background: #fff; color: #1e1e1e; font: 600 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; cursor: pointer; }
.khct-kind[aria-pressed="true"] { background: #1e1e1e; border-color: #1e1e1e; color: #fff; }
.khct-kind:focus-visible { outline: 2px solid var(--wp-admin-theme-color, #3858e9); outline-offset: 1px; }
.khct-input { width: 100%; max-width: 12em; box-sizing: border-box; min-height: 30px; padding: 2px 6px; border: 1px solid #949494; border-radius: 3px; background: #fff; color: #1e1e1e; font: inherit; text-align: center; }
.khct-input:focus { outline: 2px solid var(--wp-admin-theme-color, #3858e9); outline-offset: 0; border-color: transparent; }
.khct-why { max-width: 14em; font-size: 11px; line-height: 1.35; opacity: .8; }
.khct-warn { text-decoration: underline dotted; }
.khct-note-mark { display: inline-grid; place-items: center; width: 16px; height: 16px; margin-inline-start: 6px; border: 1px solid currentColor; border-radius: 50%; font-size: 10px; font-weight: 700; vertical-align: middle; opacity: .7; }
.khct-corner { border: 0 !important; }
.khct-add { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.khct-add button { font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; min-height: 30px; padding: 0 10px; border: 1px dashed #949494; border-radius: 4px; background: transparent; color: inherit; cursor: pointer; }
.khct-add button:hover { border-style: solid; }
.khct-ladder { margin: 14px 0 0; padding: 10px 12px; border: 1px dashed #c3c4c7; border-radius: 6px; font-size: .9em; }
.khct-ladder h4 { margin: 0 0 6px; font-size: 1em; }
.khct-ladder ol { margin: 0; padding-inline-start: 1.4em; }
.khct-starters { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; width: 100%; margin: 4px 0 12px; }
.khct-starter { display: flex !important; flex-direction: column; align-items: stretch !important; gap: 6px; height: auto !important; min-height: 44px; padding: 10px !important; text-align: start; white-space: normal !important; border: 1px solid #ddd !important; border-radius: 6px !important; background: #fff !important; color: #1e1e1e !important; }
.khct-starter:hover { border-color: #1e1e1e !important; }
.khct-starter__name { font-weight: 600; font-size: 13px; }
.khct-starter__desc { font-size: 12px; line-height: 1.4; color: #50575e; }
.khct-starter__art { display: block; height: 44px; border-radius: 4px; background: #f3f4f6; position: relative; overflow: hidden; }
.khct-starter__art i { position: absolute; display: block; background: #c7cbd1; border-radius: 2px; }
.khct-starter__art--cards i { top: 8px; bottom: 8px; width: 26%; }
.khct-starter__art--cards i:nth-child(1) { left: 6%; } .khct-starter__art--cards i:nth-child(2) { left: 37%; background: #8b93a1; } .khct-starter__art--cards i:nth-child(3) { left: 68%; }
.khct-starter__art--table i { left: 8%; right: 8%; height: 4px; }
.khct-starter__art--table i:nth-child(1) { top: 9px; background: #8b93a1; height: 6px; } .khct-starter__art--table i:nth-child(2) { top: 20px; } .khct-starter__art--table i:nth-child(3) { top: 28px; } .khct-starter__art--table i:nth-child(4) { top: 36px; }
.khct-starter__art--ladder i { bottom: 8px; width: 22%; }
.khct-starter__art--ladder i:nth-child(1) { left: 10%; height: 12px; } .khct-starter__art--ladder i:nth-child(2) { left: 39%; height: 20px; background: #8b93a1; } .khct-starter__art--ladder i:nth-child(3) { left: 68%; height: 28px; }
.khct-starter__art--duel i { top: 9px; bottom: 9px; width: 30%; }
.khct-starter__art--duel i:nth-child(1) { left: 12%; background: #8b93a1; } .khct-starter__art--duel i:nth-child(2) { right: 12%; background: #8b93a1; } .khct-starter__art--duel i:nth-child(3) { left: calc(50% - 7px); top: 16px; bottom: auto; width: 14px; height: 12px; border-radius: 6px; background: #c7cbd1; } .khct-starter__art--duel i:nth-child(4) { display: none; }
.khct-starter__art--empty { background: repeating-linear-gradient(90deg, #f3f4f6 0 32%, #e2e4e7 32% 33%); }
.khct-placeholder-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.khct-view { gap: 0; }
.khct-view button { border-radius: 0; }
.khct-view button:first-child { border-start-start-radius: 4px; border-end-start-radius: 4px; }
.khct-view button:last-child { border-start-end-radius: 4px; border-end-end-radius: 4px; margin-inline-start: -1px; }
.khct-editor.is-selected .khct-preview { cursor: pointer; }
.khct-preview .components-placeholder { min-height: 120px; }
` +
	// The selected column (M10e): a rail on every cell of it (admin colour with a thin white line, so it shows on
	// any look, also on an accent-coloured recommended column), so the Column panel's target is clear.
	Array.from(
		{ length: 8 },
		( x, i ) =>
			`.khct-editor .kh-ct__inner[data-selcol="${ i }"] .kh-ct__table tr > :nth-child(${
				i + 2
			}):not(.khct-corner) { box-shadow: var(--khct-rail); }`
	).join( '\n' ) +
	`
.khct-editor .kh-ct__inner[data-selcol] { --khct-sel: var(--wp-admin-theme-color, #3858e9); --khct-rail: inset 2px 0 0 var(--khct-sel), inset -2px 0 0 var(--khct-sel), inset 4px 0 0 #fff, inset -4px 0 0 #fff; }
`;

export const PANEL_CSS = `
.khct-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 12px; }
.khct-subhead { margin: 18px 0 8px; font-size: 11px; font-weight: 600; text-transform: uppercase; color: #1e1e1e; }
.khct-price, .khct-variant { margin: 0 0 12px; padding: 10px 0 2px; border: 0; border-top: 1px solid #e0e0e0; }
.khct-price legend { padding: 0; font-weight: 600; }
.khct-price .components-base-control, .khct-variant .components-base-control { margin-bottom: 12px; }
.khct-colpanel .components-toggle-control, .khct-rowpanel .components-toggle-control { margin-bottom: 12px; }
.khct-media { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.khct-media__thumb { width: 64px; height: 48px; object-fit: cover; border-radius: 3px; border: 1px solid #ddd; }
.khct-cap { margin-top: 6px; }
.khct-tsv .components-base-control { margin-bottom: 14px; }
.khct-tsv__preview-wrap { max-height: 220px; overflow: auto; margin: 8px 0 12px; border: 1px solid #e0e0e0; border-radius: 4px; }
.khct-tsv__preview { border-collapse: collapse; width: 100%; font-size: 12px; }
.khct-tsv__preview caption { text-align: start; padding: 6px 8px; font-weight: 600; }
.khct-tsv__preview th, .khct-tsv__preview td { border: 1px solid #e0e0e0; padding: 3px 6px; text-align: start; }
.khct-tsv__more { margin: 0; padding: 4px 8px; font-size: 12px; color: #50575e; }
.khct-tsv__summary p { margin: 0 0 8px; }
.khct-tsv__actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
.khct-panel-help { margin: 0 0 14px; color: #50575e; font-size: 12px; line-height: 1.5; }
.khct-colpanel--empty .khct-panel-help { margin-bottom: 4px; }
.khct-seg { margin-bottom: 16px; }
.khct-seg__label { margin: 0 0 8px; font-size: 11px; font-weight: 500; line-height: 1.4; text-transform: uppercase; }
.khct-seg__buttons { display: flex; flex-wrap: wrap; gap: 4px; }
.khct-seg__buttons .components-button { min-height: 32px; height: auto; padding: 4px 12px; justify-content: center; }
.khct-seg .components-base-control__help { margin-top: 8px; }
`;
