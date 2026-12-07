/**
 * Services — the right-sidebar panel.
 */
window.__ModuleLoader__.load({
  id: '@local/services',
  chunk: 'client.panel.js',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    function createPanel(d) {
      const { BUILD, t, useLocaleRevision, CSS, store, emit, useServices, useStoreRevision, useScripts, UI_ROUTE, RuntimeBadge, buildSections, ConfigEditor, OutputView, BRAND_ICONS, launch, togglePin, postJson, stopService, restartService, sectionHeading, nodeHeading, serviceChip, stateLabel, armedActionButton, useArmedAction, useRestarting, useServiceFocus, useExpandedNodes } = d;

        /**
         * A drawer that throws must not take the list down with it: a blank panel
         * reads as "this workspace has no scripts", and the list is what the user
         * was looking at. The failure is shown in the drawer's place instead.
         */
        class EditorBoundary extends React.Component {
          constructor(props) {
            super(props);
            this.state = { error: '' };
          }

          static getDerivedStateFromError(error) {
            return { error: String(error?.message ?? error) };
          }

          render() {
            if (this.state.error !== '') {
              return h(
                'p',
                { className: 'dsh-svc-notice is-error' },
                t('edit.crashed') + ': ' + this.state.error,
              );
            }
            return this.props.children;
          }
        }

        /** Right-sidebar tab: the list, with its directory and a refresh control. */
        /**
         * The panel lists scripts and, under each one, the service that script
         * started: its state, a stop control while it runs, and its output
         * inline. A service belongs to its script, so it is not a separate block.
         */
        function PanelBody(props) {
          useLocaleRevision();
          useStoreRevision();
          const sessionId = props?.sessionId ?? store.sessionId;
          const [state, load] = useScripts(sessionId);
          const [expandedNodes, toggleNode, expandNodes] = useExpandedNodes(sessionId, state.expanded);
          const services = useServices(sessionId);
          const [query, setQuery] = React.useState('');
          // A toast's "open" action leaves one focus request for this panel.
          const flashKey = useServiceFocus(state, expandedNodes, expandNodes, setQuery, query);
          // rowKey -> 'starting' | 'stopping', cleared when the service reaches the
          // expected state, so the button shows the work it is doing.
          const [pending, setPending] = React.useState({});
          // A pin flips locally first: refetching the list just to paint a pin made
          // the whole tab re-render, which is far too much for one boolean.
          const [pinOverride, setPinOverride] = React.useState({});
          // One answer for every surface: the row's icon, its tooltip and the
          // pinned area all read this. Reading `script.pinned` directly in the
          // pinned area was the bug — the click flipped the override, so the
          // icon filled while nothing ever moved to the top.
          const pinStateOf = (group, script) => {
            const pinKey =
              String(script.dir ?? group.dir ?? '') + '\u0000' + String(script.original ?? script.name);
            return pinOverride[pinKey] === undefined
              ? script.pinned === true
              : pinOverride[pinKey];
          };
          const [openKey, setOpenKey] = React.useState('');
          const [editKey, setEditKey] = React.useState('');
          const [armed, arm, disarm] = useArmedAction();
          // The updater itself lives in guide-style; this is its one visible
          // trigger, in the panel that was built to be clicked.
          const [updateCheck, setUpdateCheck] = React.useState({ busy: false, text: '', warn: false });
          React.useEffect(() => {
            if (updateCheck.busy || updateCheck.text === '') return;
            const timer = setTimeout(() => setUpdateCheck({ busy: false, text: '', warn: false }), 8000);
            return () => clearTimeout(timer);
          }, [updateCheck]);
          const runUpdateCheck = async () => {
            if (updateCheck.busy) return;
            setUpdateCheck({ busy: true, text: t('panel.updating'), warn: false });
            try {
              const response = await fetch('/guide-style/updates', { method: 'POST' });
              if (!response.ok) throw new Error('HTTP ' + response.status);
              const snapshot = await response.json();
              const rows = Array.isArray(snapshot?.plugins) ? snapshot.plugins : [];
              const updated = (snapshot?.lastRun?.updated ?? []).length;
              const failed = (snapshot?.lastRun?.failed ?? []).length;
              const unavailable = rows.filter((row) => row.status === 'unavailable').length;
              const skipped = rows.filter((row) => row.status === 'skipped').length;
              const warn = failed > 0 || unavailable > 0;
              const text =
                updated > 0
                  ? t('panel.updateDone')
                  : failed > 0
                    ? t('panel.updateFailed')
                    : unavailable > 0
                      ? t('panel.updateUnavailable')
                      : rows.length > 0 && skipped === rows.length
                        ? t('panel.updateSkipped')
                        : t('panel.updateCurrent');
              setUpdateCheck({ busy: false, text, warn });
            } catch (error) {
              setUpdateCheck({ busy: false, text: String(error?.message ?? error), warn: true });
            }
          };
          // An arm belongs to one running service; once it is gone there is
          // nothing left to confirm, so drop it (no timer involved).
          React.useEffect(() => {
            if (armed === '') return;
            const armedId = armed.slice(armed.indexOf(':') + 1);
            const live = services.some(
              (service) => service.id === armedId && service.state === 'running',
            );
            if (!live) disarm();
          }, [services, armed, disarm]);

          // Latest service per (command, dir): one script row shows its own run.
          const latest = new Map();
          for (const service of services) {
            const key = String(service.source ?? service.command) + '\u0000' + String(service.dir ?? '');
            const previous = latest.get(key);
            if (previous === undefined || previous.startedAt <= service.startedAt) latest.set(key, service);
          }

          // A restart's spinner lasts until the replacement id shows up in the
          // poll, not merely until the HTTP call returns: the old run is still
          // the latest record for a moment, and a spinner that vanishes before
          // the new one is visible would look like nothing happened.
          const [restarting, markRestarting, clearRestarting] = useRestarting(latest);

          // Clear a pending button once the run settles into the state it asked
          // for, so a spinner never sticks when the service is already there.
          React.useEffect(() => {
            const entries = Object.entries(pending);
            if (entries.length === 0) return;
            const next = {};
            let changed = false;
            for (const [serviceKey, phase] of entries) {
              const service = latest.get(serviceKey);
              const settled =
                phase === 'starting'
                  ? service !== undefined && service.state !== 'starting' && service.state !== 'stopped'
                  : service === undefined || service.state !== 'running';
              if (settled) changed = true;
              else next[serviceKey] = phase;
            }
            if (changed) setPending(next);
          }, [services]);

          const rowFor = (group, script, index, showPath, instance) => {
            // A row's identity is its own directory, not the group's: two Maven
            // modules both offer `package`, and a Go program is one module's row.
            const rowDir = String(script.dir ?? group.dir ?? '');
            const key = String(script.command) + '\u0000' + rowDir;
            // Two rows can show the same script (pinned area plus its group); the
            // drawer key carries the row instance so only the clicked one opens.
            const rowKey = String(instance ?? 'group') + '|' + key;
            const service = latest.get(key);
            const open = openKey === rowKey;
            const pinKey = rowDir + '\u0000' + String(script.original ?? script.name);
            const pinned = pinStateOf(group, script);
            const phase = pending[key] ?? '';
            const running = service?.state === 'running';
            const actions = [];
            if (!running) {
              actions.push(
                h(
                  'button',
                  {
                    key: 'start',
                    type: 'button',
                    className: 'dsh-svc-icon is-start',
                    title: phase === 'starting' ? t('run.starting') : t('run.start'),
                    'aria-label': t('run.start'),
                    disabled: phase === 'starting',
                    onClick: () => {
                      setPending((current) => ({ ...current, [key]: 'starting' }));
                      void launch(script, group.dir, group.kind);
                    },
                  },
                  phase === 'starting'
                    ? h('span', { className: 'dsh-svc-spinner is-small' })
                    : h(
                        'svg',
                        { viewBox: '0 0 16 16', 'aria-hidden': true },
                        h('path', { d: 'M5.5 3.5 12 8l-6.5 4.5z', fill: 'currentColor' }),
                      ),
                ),
              );
            } else {
              actions.push(
                armedActionButton({
                  key: 'restart',
                  kind: 'restart',
                  armed,
                  armKey: 'restart:' + service.id,
                  busy: restarting[key] === service.id,
                  busyLabel: t('run.restarting'),
                  idle: t('run.restart'),
                  confirm: t('run.confirmRestart'),
                  onArm: arm,
                  onConfirm: () => {
                    disarm();
                    store.notice = '';
                    markRestarting(key, service.id);
                    void restartService(sessionId, service.id).catch((error) => {
                      store.notice =
                        t('run.restartFailed') + ' ' + String(error?.message ?? error);
                      clearRestarting(key);
                      emit();
                    });
                  },
                }),
                armedActionButton({
                  key: 'stop',
                  kind: 'stop',
                  armed,
                  armKey: 'stop:' + service.id,
                  busy: phase === 'stopping',
                  busyLabel: t('run.stopping'),
                  idle: t('run.stop'),
                  confirm: t('run.confirmStop'),
                  onArm: arm,
                  onConfirm: () => {
                    disarm();
                    setPending((current) => ({ ...current, [key]: 'stopping' }));
                    void stopService(sessionId, service.id);
                  },
                }),
              );
            }
            // The log toggle is the only control that comes and goes with the
            // run. The row's action column is right-anchored (`auto` in the
            // grid), so a control appended after the others shifts every button
            // before it — put this one first and the other three stay put.
            const outputButton =
              service === undefined
                ? null
                : h(
                    'button',
                    {
                      key: 'output',
                      type: 'button',
                      className: 'dsh-svc-icon',
                      title: open ? t('run.hide') : t('run.output'),
                      'aria-label': open ? t('run.hide') : t('run.output'),
                      onClick: () => setOpenKey(open ? '' : rowKey),
                    },
                    h(
                      'svg',
                      { viewBox: '0 0 16 16', 'aria-hidden': true, fill: 'none' },
                      h('path', {
                        d: open ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4',
                        stroke: 'currentColor',
                        strokeWidth: 1.4,
                        strokeLinecap: 'round',
                        strokeLinejoin: 'round',
                      }),
                    ),
                  );
            return h(
              'div',
              {
                key: 'entry-' + index,
                className:
                  'dsh-svc-entry-block' +
                  (running ? ' is-running' : '') +
                  (script.overridden === true ? ' is-overridden' : '') +
                  (flashKey === key ? ' is-focus' : '') +
                  (editKey === rowKey ? ' is-open' : ''),
              },
              h(
                'div',
                {
                  className: 'dsh-svc-row' + (flashKey === key ? ' is-focus' : ''),
                  'data-svc-key': key,
                  title: script.command,
                },
                RuntimeBadge(script, 'badge'),
                h(
                  'span',
                  { className: 'dsh-svc-row-text', key: 'text' },
                  h(
                    'span',
                    { className: 'dsh-svc-name-line', key: 'name-line' },
                    h('span', { className: 'dsh-svc-name', key: 'name' }, script.name),
                    serviceChip(service),
                    script.overridden === true
                      ? h(
                          'span',
                          { className: 'dsh-svc-chip is-overridden', key: 'ov' },
                          script.variantLabel === '' || script.variantLabel === undefined
                            ? t('run.overridden')
                            : script.variantLabel,
                        )
                      : null,
                    // The pinned area has no group heading above it, so the
                    // package name rides on the name line instead of a third
                    // row: a pinned row must keep the same height as the row
                    // it was pinned from.
                    showPath === true
                      ? h(
                          'span',
                          { className: 'dsh-svc-origin', key: 'origin', title: rowDir === '' ? group.name : rowDir },
                          rowDir === '' ? group.name : rowDir,
                        )
                      : null,
                  ),
                ),
                h(
                  'span',
                  { className: 'dsh-svc-actions', key: 'actions' },
                  Array.isArray(script.variants) && script.variants.length > 0
                    ? h(
                        'select',
                        {
                          key: 'variant',
                          className: 'dsh-svc-variant',
                          title: t('run.variant'),
                          value: script.configId ?? '',
                          onChange: (event) => {
                            const value = event.target.value;
                            void postJson(UI_ROUTE + encodeURIComponent(String(sessionId)), {
                              dir: rowDir,
                              script: script.original ?? script.name,
                              configId: value,
                            })
                              .then(() => load())
                              .catch(() => {});
                          },
                        },
                        script.variants.map((variant) =>
                          h(
                            'option',
                            { key: variant.id, value: variant.id },
                            variant.label === '' ? variant.id : variant.label,
                          ),
                        ),
                      )
                    : null,
                  outputButton,
                  h(
                    'button',
                    {
                      key: 'pin',
                      type: 'button',
                      className: 'dsh-svc-icon' + (pinned ? ' is-pinned' : ''),
                      title: pinned ? t('pin.remove') : t('pin.add'),
                      'aria-label': pinned ? t('pin.remove') : t('pin.add'),
                      onClick: () => {
                        const next = !pinned;
                        setPinOverride((current) => ({ ...current, [pinKey]: next }));
                        void togglePin(
                          sessionId,
                          rowDir,
                          script.original ?? script.name,
                          next,
                        ).catch(() =>
                          setPinOverride((current) => ({ ...current, [pinKey]: !next })),
                        );
                      },
                    },
                    h(
                      'svg',
                      { viewBox: '0 0 16 16', 'aria-hidden': true, fill: 'none' },
                      h('path', {
                        d: 'M6 2.5h4l-.6 3.2 2.1 2.1H4.5l2.1-2.1z',
                        fill: pinned ? 'currentColor' : 'none',
                        stroke: 'currentColor',
                        strokeWidth: 1.2,
                        strokeLinejoin: 'round',
                      }),
                      h('path', { d: 'M8 8v5.5', stroke: 'currentColor', strokeWidth: 1.2 }),
                    ),
                  ),
                  h(
                    'button',
                    {
                      key: 'edit',
                      type: 'button',
                      className: 'dsh-svc-icon',
                      title: t('run.edit'),
                      'aria-label': t('run.edit'),
                      onClick: () => setEditKey(editKey === rowKey ? '' : rowKey),
                    },
                    h(
                      'svg',
                      { viewBox: '0 0 16 16', 'aria-hidden': true, fill: 'none' },
                      h('path', {
                        d: 'M10.8 2.9 13.1 5.2 6 12.3 3 13l.7-3z',
                        stroke: 'currentColor',
                        strokeWidth: 1.3,
                        strokeLinejoin: 'round',
                      }),
                    ),
                  ),
                  actions,
                ),
              open && service !== undefined
                ? h(OutputView, {
                    key: 'output-view',
                    sessionId,
                    id: service.id,
                    name: script.name,
                    labels: {
                      title: t('run.output'),
                      state:
                        stateLabel(service),
                      waiting: t('output.waiting'),
                      reading: t('output.reading'),
                      hide: t('run.hide'),
                      truncated: t('output.truncated'),
                      wrap: t('output.wrap'),
                      noWrap: t('output.noWrap'),
                    },
                    onClose: () => setOpenKey(''),
                  })
                : null,
              ),
              editKey === rowKey
                ? h(
                    EditorBoundary,
                    { key: 'editor' },
                    h(ConfigEditor, {
                      sessionId,
                      script,
                      dir: rowDir,
                      jdkInfo: state.jdk,
                      labels: {
                        title: t('edit.title'),
                        name: t('edit.name'),
                        args: t('edit.args'),
                        argsHint: t('edit.argsHint'),
                        sectionRun: t('edit.sectionRun'),
                        sectionStart: t('edit.sectionStart'),
                        sectionEnv: t('edit.sectionEnv'),
                        saving: t('edit.saving'),
                        env: t('edit.env'),
                        cwd: t('edit.cwd'),
                        cwdHint: t('edit.cwdHint'),
                        runner: t('edit.runner'),
                        runnerAuto: t('edit.runnerAuto'),
                        jdk: t('edit.jdk'),
                        jdkAuto: t('edit.jdkAuto'),
                        jdkCustom: t('edit.jdkCustom'),
                        jdkPath: t('edit.jdkPath'),
                        jdkPathHint: t('edit.jdkPathHint'),
                        locked: t('edit.locked'),
                        save: t('edit.save'),
                        reset: t('edit.reset'),
                        close: t('edit.close'),
                        badEnv: t('edit.badEnv'),
                      },
                      onSaved: () => {
                        setEditKey('');
                        load();
                      },
                      onInstalled: () => load(),
                      onCancel: () => setEditKey(''),
                    }),
                  )
                : null,
            );
          };

          const sections = [];
          if (state.phase === 'loading') {
            sections.push(
              h(
                'div',
                { className: 'dsh-svc-empty', key: 'loading' },
                h('span', { className: 'dsh-svc-spinner' }),
                t('panel.loading'),
              ),
            );
          } else if (state.phase === 'error') {
            sections.push(h('div', { className: 'dsh-svc-empty', key: 'error' }, t('panel.error')));
          } else if (state.phase === 'empty') {
            sections.push(h('div', { className: 'dsh-svc-empty', key: 'empty' }, t('panel.empty')));
          } else {
            // Pinned rows form one flat area on top, so a shortcut is never
            // buried inside a collapsed module. Order inside it is by last start
            // (the only place recency is allowed to reorder); the tree keeps a
            // fixed order, which is what makes modules findable.
            const pinned = [];
            for (const group of state.groups) {
              for (const script of group.scripts) {
                if (pinStateOf(group, script)) pinned.push({ group, script });
              }
            }
            pinned.sort(
              (left, right) =>
                Number(right.script.lastStartedAt ?? 0) - Number(left.script.lastStartedAt ?? 0) ||
                String(left.script.name).localeCompare(String(right.script.name)),
            );
            if (pinned.length > 0) {
              sections.push(
                h(
                  'div',
                  { className: 'dsh-svc-pinned-head', key: 'pinned-head' },
                  h('span', { className: 'dsh-svc-pinned-title' }, t('pin.title')),
                  h('span', { className: 'dsh-svc-group-count' }, String(pinned.length)),
                ),
              );
              pinned.forEach((entry, index) => {
                sections.push(rowFor(entry.group, entry.script, 'pin-' + index, true, 'pin'));
              });
            }

            // The list has two axes: a section per kind of command (npm / Go /
            // Maven / …) and, inside each, a module tree. The nesting is a real
            // container, not just an indent: a module's rows live in a boxed,
            // guide-lined column, so a leaf is visibly *inside* its module
            // instead of being another full-width card at the section level.
            const needle = query.trim().toLowerCase();
            const matches = (script) =>
              needle === '' ||
              String(script.name).toLowerCase().includes(needle) ||
              String(script.command).toLowerCase().includes(needle);
            const visibleGroups = state.groups
              .map((group) => ({ ...group, scripts: group.scripts.filter(matches) }))
              .filter((group) => group.scripts.length > 0);
            const toolSections = buildSections(visibleGroups);
            const renderNode = (node) => {
              const open = needle !== '' || expandedNodes.has(node.id);
              return h(
                'div',
                { className: 'dsh-svc-node', key: 'node-wrap-' + node.id, 'data-svc-node': node.id },
                nodeHeading(node, { compact: false, open, toggle: toggleNode }),
                open
                  ? h(
                      'div',
                      { className: 'dsh-svc-nest' },
                      node.rows.map((row, index) =>
                        rowFor(row.group, row.script, node.id + '-' + index, false, 'group'),
                      ),
                      node.children.map(renderNode),
                    )
                  : null,
              );
            };
            for (const section of toolSections) {
              sections.push(
                h(
                  'div',
                  { className: 'dsh-svc-section', key: 'section-' + section.kind },
                  sectionHeading(section, false),
                  // Everything in a section — its own rows and its modules — is
                  // inside the section's guide-lined column, so no leaf sits at
                  // the section heading's level and "full width" never competes
                  // with an indented heading.
                  h(
                    'div',
                    { className: 'dsh-svc-nest' },
                    section.root.rows.map((row, index) =>
                      rowFor(row.group, row.script, section.kind + '-' + index, false, 'group'),
                    ),
                    section.root.children.map(renderNode),
                  ),
                ),
              );
            }
            if (needle !== '' && toolSections.length === 0 && pinned.length === 0) {
              sections.push(h('div', { className: 'dsh-svc-empty', key: 'no-match' }, t('menu.noMatch')));
            }
          }

          return h(
            'div',
            { className: 'dsh-svc-panel' },
            h('style', { key: 'css' }, CSS),
            h(
              'div',
              { className: 'dsh-svc-head', key: 'head' },
              h('span', { className: 'dsh-svc-dir', title: state.dir }, state.dir),
              h(
                'div',
                { className: 'dsh-svc-head-actions', key: 'actions' },
                h(
                  'button',
                  {
                    className: 'dsh-svc-refresh',
                    key: 'updates',
                    type: 'button',
                    title: t('panel.updatesHint'),
                    disabled: updateCheck.busy,
                    onClick: () => void runUpdateCheck(),
                  },
                  updateCheck.busy ? t('panel.updating') : t('panel.updates'),
                ),
                h(
                  'button',
                  { className: 'dsh-svc-refresh', key: 'refresh', type: 'button', title: BUILD, onClick: load },
                  t('panel.refresh'),
                ),

              ),
            ),
            updateCheck.text === ''
              ? null
              : h(
                  'p',
                  {
                    className: 'dsh-svc-note' + (updateCheck.warn ? ' is-warn' : ''),
                    key: 'update-note',
                  },
                  updateCheck.text,
                ),
            // A missing Maven or JDK is a property of the machine, not of one
            // row: say it once, above the list, instead of letting the shell's
            // "not recognized" be the first answer.
            ...(Array.isArray(state.warnings) ? state.warnings : []).map((warning) =>
              h(
                'p',
                { className: 'dsh-svc-notice is-warn', key: 'warn-' + warning },
                t('warn.' + warning),
              ),
            ),
            h(
              'div',
              { className: 'dsh-svc-search-row', key: 'search-row' },
              h('input', {
                className: 'dsh-svc-search-input',
                type: 'search',
                value: query,
                placeholder: t('menu.search'),
                spellCheck: false,
                'aria-label': t('menu.search'),
                onChange: (event) => setQuery(event.target.value),
              }),
            ),
            store.notice === ''
              ? null
              : h('p', { className: 'dsh-svc-notice', key: 'notice' }, store.notice),
            h('div', { className: 'dsh-svc-list', key: 'list' }, sections),
          );
        }

        function PanelTitle() {
          useLocaleRevision();
          return h('span', null, t('tab.title'));
        }

      return { PanelBody, PanelTitle };
    }

    return { createPanel };
  },
});