/**
 * Guide style — restyles the right sidebar's guide page (the "start page") as a
 * centred grid of square tiles, and adds the update tab to the Plugins settings
 * page (the state and a "check now" button for the Host-side scheduler).
 */
window.__ModuleLoader__.load({
  id: '@local/guide-style',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

const GUIDE_CSS = `
[data-sidebar-right-guide][data-sidebar-right-guide]{
--dsh-guide-tile-min:88px;
--dsh-guide-tile-max:112px;
--dsh-guide-tile-gap:12px;
--dsh-guide-sheen:rgba(255,255,255,.30);
box-sizing:border-box;
display:grid;
/* fit-content, not 100%: the track count must follow the number of cards, not
   the panel width. With a full-width box auto-fit sizes tracks from the panel
   (four tracks in a four-track-wide panel) and a shorter row looks left-aligned;
   shrinking the box to its content keeps three cards three tracks, and
   margin-inline:auto centres the group. */
width:fit-content;
min-width:0;
grid-template-columns:repeat(auto-fit,minmax(var(--dsh-guide-tile-min),var(--dsh-guide-tile-max)));
justify-content:center;
align-content:center;
gap:var(--dsh-guide-tile-gap);
min-height:100%;
padding:24px 20px;
max-width:min(100%,calc(4 * var(--dsh-guide-tile-max) + 3 * var(--dsh-guide-tile-gap) + 40px));
margin-inline:auto;
}
[data-sidebar-right-guide][data-sidebar-right-guide]::after{content:none;}
[data-sidebar-right-guide] > span[aria-hidden="true"]{grid-column:1/-1;justify-self:center;margin:0 0 6px;}
body[data-ds-dark-theme] [data-sidebar-right-guide][data-sidebar-right-guide]{--dsh-guide-sheen:rgba(255,255,255,.12);}
/* One tile for every card. The shell sits on the grid item, so a provider's
   card (the terminal ships one) and the guide's own More card are framed
   exactly like ours — no square/wide mixture. */
[data-sidebar-right-guide] > *:not(span[aria-hidden="true"]){
box-sizing:border-box;
position:relative;
min-width:0;
min-height:0;
display:flex;
aspect-ratio:1/1;
border:.5px solid var(--dsw-alias-border-l1);
border-radius:18px;
background-color:var(--dsw-alias-bg-layer-1);
background-image:linear-gradient(135deg,transparent 18%,var(--dsh-guide-sheen) 44%,rgba(255,255,255,.05) 56%,transparent 74%);
box-shadow:inset 0 1px 0 var(--dsh-guide-sheen),0 1px 2px rgba(0,0,0,.05);
overflow:hidden;
transition:box-shadow .18s ease,transform .18s ease,border-color .18s ease;
}
@media (hover:hover){
[data-sidebar-right-guide] > *:not(span[aria-hidden="true"]):hover{
transform:translateY(-2px);
border-color:var(--dsw-alias-brand-primary);
box-shadow:0 0 0 1px var(--dsw-alias-brand-primary),0 8px 22px rgba(76,111,231,.22),inset 0 1px 0 var(--dsh-guide-sheen);
box-shadow:0 0 0 1px var(--dsw-alias-brand-primary),0 8px 22px color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,transparent),inset 0 1px 0 var(--dsh-guide-sheen);
}
}
/* The card inside fills the tile and is laid out like the most complex one:
   icon on its own row, then a single-line title. The same rule is expressed
   for the card root at the tile's child level and for a keyed entry card at
   any depth, so a slot wrapper between them changes nothing. */
[data-sidebar-right-guide] > * > *,
[data-sidebar-right-guide] [data-sidebar-right-guide-entry]{
box-sizing:border-box;
display:flex;
flex-direction:column;
align-items:center;
justify-content:center;
gap:8px;
width:100%;
height:100%;
min-width:0;
min-height:0;
padding:10px 8px;
text-align:center;
border:0;
border-radius:inherit;
background:transparent;
box-shadow:none;
color:var(--dsw-alias-label-primary);
font:inherit;
}
[data-sidebar-right-guide] > * > * > span:first-of-type,
[data-sidebar-right-guide] [data-sidebar-right-guide-entry] > span:first-of-type{width:34px;height:34px;flex:none;color:var(--dsw-alias-label-secondary);}
[data-sidebar-right-guide] > * > * > span:first-of-type svg,
[data-sidebar-right-guide] [data-sidebar-right-guide-entry] > span:first-of-type svg{width:100%;height:100%;}
[data-sidebar-right-guide] > * > * > span:nth-of-type(2),
[data-sidebar-right-guide] [data-sidebar-right-guide-entry] > span:nth-of-type(2){display:flex;flex:0 0 auto;flex-direction:column;align-items:center;gap:2px;width:100%;min-width:0;}
[data-sidebar-right-guide] > * > * > span:nth-of-type(2) > *:first-child,
[data-sidebar-right-guide] [data-sidebar-right-guide-entry] > span:nth-of-type(2) > *:first-child{min-width:0;max-width:100%;font-size:12px;line-height:1.35;}
[data-sidebar-right-guide] > * > * > span:nth-of-type(2) > *:not(:first-child),
[data-sidebar-right-guide] [data-sidebar-right-guide-entry] > span:nth-of-type(2) > *:not(:first-child){display:none;}
/* The shortcut rides under the title as a quiet third line instead of being
   hidden: the tile has the room, and hiding it left the space looking reserved. */
[data-sidebar-right-guide] > * > * > span:nth-of-type(3),
[data-sidebar-right-guide] [data-sidebar-right-guide-entry] > span:nth-of-type(3){
display:flex;flex:0 0 auto;align-items:center;justify-content:center;gap:2px;
width:100%;min-width:0;overflow:hidden;white-space:nowrap;
font-size:9px;line-height:1;color:var(--dsw-alias-label-secondary);
}
[data-sidebar-right-guide] > * > * > span:nth-of-type(3) *,
[data-sidebar-right-guide] [data-sidebar-right-guide-entry] > span:nth-of-type(3) *,
[data-sidebar-right-guide] kbd{
border:0;background:transparent;box-shadow:none;padding:0;margin:0;
min-width:0;font:inherit;font-size:9px;line-height:1;color:inherit;
}
`;

/**
 * The plug-ins settings page grows one tab: the update state and a "check now"
 * button. The scheduler in the Host runs on its own; this is where a person
 * looks and where they can ask for a check immediately.
 */
const UPDATES_TEXT = {
  zh: {
    tab: '更新',
    intro: '检查已安装插件有没有新提交。平时每 30 分钟自动检查一次；这里可以立刻检查。',
    check: '立即检查',
    checking: '检查中…',
    lastChecked: '上次检查',
    never: '还没有检查过',
    next: '下次',
    empty: '没有可检查的插件。',
    failed: '检查失败',
    installed: '已装',
    status: {
      updated: '已更新',
      'up-to-date': '已是最新',
      available: '可更新',
      skipped: '已跳过',
      unavailable: '不可用',
      failed: '失败',
    },
  },
  en: {
    tab: 'Updates',
    intro: 'Check installed plugins for new commits. The scheduler does this every 30 minutes; this asks now.',
    check: 'Check now',
    checking: 'Checking…',
    lastChecked: 'Last check',
    never: 'Never checked yet',
    next: 'Next',
    empty: 'No plugins to check.',
    failed: 'Check failed',
    installed: 'installed',
    status: {
      updated: 'updated',
      'up-to-date': 'up to date',
      available: 'available',
      skipped: 'skipped',
      unavailable: 'unavailable',
      failed: 'failed',
    },
  },
};

const UPDATES_LANG =
  typeof navigator !== 'undefined' && /^zh/i.test(String(navigator.language ?? '')) ? 'zh' : 'en';
const UPDATES_STRINGS = UPDATES_TEXT[UPDATES_LANG];

const UPDATES_CSS = `
.dsh-gs-up{display:flex;flex-direction:column;gap:12px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;}
.dsh-gs-up-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.dsh-gs-up-meta{flex:1;min-width:180px;color:var(--dsw-alias-label-tertiary);font-size:12px;}
.dsh-gs-up-button{flex:none;height:28px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;}
.dsh-gs-up-button:hover{background:var(--dsw-alias-interactive-bg-hover);}
.dsh-gs-up-button:disabled{opacity:.55;cursor:default;}
.dsh-gs-up-error{margin:0;color:var(--dsw-alias-state-warn-primary,#d97706);font-size:12px;}
.dsh-gs-up-list{display:flex;flex-direction:column;gap:6px;margin:0;padding:0;list-style:none;}
.dsh-gs-up-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);}
.dsh-gs-up-name{font-weight:500;}
.dsh-gs-up-version{color:var(--dsw-alias-label-tertiary);font-size:12px;}
.dsh-gs-up-status{font-size:11px;padding:1px 7px;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);}
.dsh-gs-up-status[data-status="updated"]{background:transparent;color:var(--dsw-alias-state-success-primary);}
.dsh-gs-up-status[data-status="failed"]{background:transparent;color:var(--dsw-alias-state-error-primary);}
.dsh-gs-up-status[data-status="unavailable"]{background:transparent;color:var(--dsw-alias-state-warn-primary,#d97706);}
.dsh-gs-up-detail{flex-basis:100%;margin:0;color:var(--dsw-alias-label-tertiary);font-size:11px;overflow-wrap:anywhere;}
.dsh-gs-up-empty{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;}
`;

function formatTime(value) {
  if (typeof value !== 'string' || value === '') return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

function UpdatesTab() {
  const [snapshot, setSnapshot] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const alive = React.useRef(true);

  React.useEffect(() => () => { alive.current = false; }, []);

  const read = React.useCallback(async (method) => {
    const response = await fetch('/guide-style/updates', method === 'POST' ? { method } : undefined);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  }, []);

  React.useEffect(() => {
    read('GET')
      .then((data) => { if (alive.current) { setSnapshot(data); setError(''); } })
      .catch((failure) => { if (alive.current) setError(String(failure?.message ?? failure)); });
  }, [read]);

  const check = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await read('POST');
      if (alive.current) setSnapshot(data);
    } catch (failure) {
      if (alive.current) setError(String(failure?.message ?? failure));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const plugins = Array.isArray(snapshot?.plugins) ? snapshot.plugins : [];
  const checkedAt = formatTime(snapshot?.checkedAt);
  const nextAt = formatTime(snapshot?.nextCheckAt);

  return h(
    'div',
    { className: 'dsh-gs-up' },
    h('style', { key: 'css' }, UPDATES_CSS),
    h(
      'div',
      { className: 'dsh-gs-up-head', key: 'head' },
      h(
        'span',
        { className: 'dsh-gs-up-meta' },
        checkedAt === ''
          ? UPDATES_STRINGS.never
          : UPDATES_STRINGS.lastChecked + ' ' + checkedAt + (nextAt === '' ? '' : ' · ' + UPDATES_STRINGS.next + ' ' + nextAt),
      ),
      h(
        'button',
        { className: 'dsh-gs-up-button', type: 'button', disabled: busy, onClick: () => void check() },
        busy ? UPDATES_STRINGS.checking : UPDATES_STRINGS.check,
      ),
    ),
    error === '' ? null : h('p', { className: 'dsh-gs-up-error', key: 'error' }, UPDATES_STRINGS.failed + ': ' + error),
    plugins.length === 0
      ? h('p', { className: 'dsh-gs-up-empty', key: 'empty' }, snapshot === null ? '' : UPDATES_STRINGS.empty)
      : h(
          'ul',
          { className: 'dsh-gs-up-list', key: 'list' },
          plugins.map((plugin) =>
            h(
              'li',
              { className: 'dsh-gs-up-row', key: String(plugin?.name ?? '') },
              h('span', { className: 'dsh-gs-up-name' }, String(plugin?.name ?? '')),
              h(
                'span',
                { className: 'dsh-gs-up-version' },
                UPDATES_STRINGS.installed + ' ' + String(plugin?.installed ?? '?'),
              ),
              h(
                'span',
                { className: 'dsh-gs-up-status', 'data-status': String(plugin?.status ?? '') },
                UPDATES_STRINGS.status[String(plugin?.status ?? '')] ?? String(plugin?.status ?? ''),
              ),
              typeof plugin?.detail === 'string' && plugin.detail !== ''
                ? h('p', { className: 'dsh-gs-up-detail' }, plugin.detail)
                : null,
            ),
          ),
        ),
  );
}

/** The guide page restyle is a global sheet, so it rides a frame-wide seat
 * that renders nothing but the style element. */
function GuideStyle() {
  return h('style', null, GUIDE_CSS);
}


    return {
      inject: ['slots'],
      apply(ctx) {
        const slots = ctx.get('slots');
        if (slots === undefined) {
          console.error('[guide-style] the slot registry is unavailable');
          return;
        }
        slots.inject('shell.overlay', () =>
          slots.register({ name: 'shell.overlay', id: 'guide-style', order: 900 }, GuideStyle),
        );
        slots.inject('settings.plugins.tab', () =>
          slots.register(
            {
              name: 'settings.plugins.tab',
              id: 'guide-style-updates',
              order: 50,
              label: () => UPDATES_STRINGS.tab,
            },
            UpdatesTab,
          ),
        );
      },
    };
  },
});
