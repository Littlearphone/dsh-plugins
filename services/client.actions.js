/**
 * Services — the verbs the panel and the dropdown both need.
 */
window.__ModuleLoader__.load({
  id: '@local/services',
  chunk: 'client.actions.js',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    function createActions(d) {
      const {
        t, store, emit, setOpen, postJson, stopService, restartService, UI_ROUTE, START_ROUTE, PIN_ROUTE, PACKAGE, KIND,
        RuntimeBadge, nodePathOf,
      } = d;

        /** Pin or unpin one script; the pinned area floats by recent use only. */
        async function togglePin(sessionId, dir, script, pinned) {
          try {
            await postJson(PIN_ROUTE + encodeURIComponent(String(sessionId)), {
              dir: dir ?? '',
              script,
              pinned,
            });
            emit();
          } catch (error) {
            store.notice = t('run.failed') + ' ' + String(error?.message ?? error);
            emit();
          }
        }

        /**
         * Clicking a script starts it as a Host-owned process. An npm-kind script
         * goes through the package manager in its own directory — that is what
         * puts `node_modules/.bin` on PATH — while a Go program runs as written.
         *
         * `dir` is the row's identity (the module it belongs to), `cwd` the
         * directory the command resolves against. They differ once a tree node is
         * a Go module or a Maven module: the command carries `./tools/x` or
         * `-f sub/pom.xml`, so it still runs from the workspace root.
         */
        async function launch(script, groupDir, groupKind) {
          store.notice = '';
          store.busy = true;
          emit();
          try {
            // A page can be newer than the Host module that answers it (a plugin
            // update reloads the browser chunks before the process). The old
            // Host has no `cwd` and runs the command in `dir`, so send it the
            // directory the command actually needs; the tree Host gets the row's
            // own module as identity plus the workspace root as cwd.
            const legacy = store.treeHost === false;
            const rowDir = legacy
              ? groupDir ?? ''
              : typeof script.dir === 'string'
                ? script.dir
                : groupDir ?? '';
            const body = {
              name: script.name,
              command: script.command,
              source: script.command,
              dir: rowDir,
              kind: groupKind ?? 'npm',
            };
            if (!legacy) body.cwd = groupDir ?? '';
            const created = await postJson(START_ROUTE + encodeURIComponent(String(store.sessionId)), body);
            store.busy = false;
            store.notice = '';
            const startedId = String(created?.service?.id ?? '');
            store.focusServiceId = startedId;
            // This run is now this page's child: when it exits, tell the user.
            if (startedId !== '') store.watched.add(startedId);
            // Starting never navigates: the dropdown is meant to be usable
            // without opening the panel, and the panel is already open when its
            // own start button is the caller.
            setOpen(false);
          } catch (error) {
            store.busy = false;
            store.notice = t('run.failed') + ' ' + String(error?.message ?? error);
          }
          emit();
        }


        /**
         * One tool section heading. A section is the outer axis of the list: npm
         * scripts, Go programs, Maven targets… different kinds of command never
         * share one list, which is what keeps a Go `run` from sitting between two
         * npm scripts. The inner axis (the module tree) follows underneath.
         */
        function sectionHeading(section, compact) {
          return h(
            'div',
            {
              key: 'section-' + section.kind,
              className: 'dsh-svc-tool' + (compact ? ' is-compact' : ''),
              'data-svc-section': section.kind,
            },
            // The badge is the tool's own mark: the section says which tool the
            // rows below belong to before you read a single command.
            RuntimeBadge({ category: section.kind }, 'badge'),
            h('span', { className: 'dsh-svc-tool-name' }, section.name),
            h('span', { className: 'dsh-svc-count' }, String(section.count)),
          );
        }

        /**
         * One module node inside a section. A heading is a directory: indented by
         * depth, carrying the module name when it differs from the folder (a Maven
         * module is looked up by artifactId), and how many rows its whole subtree
         * has. Nodes are collapsed by default; the section itself is always open.
         */
        function nodeHeading(node, options) {
          const { compact, open, toggle } = options;
          const modules = [...node.modules];
          return h(
            'button',
            {
              key: 'node-' + node.id,
              type: 'button',
              className: 'dsh-svc-group' + (compact ? ' is-compact' : '') + (open ? ' is-open' : ''),
              title: node.path,
              'aria-expanded': open ? 'true' : 'false',
              'data-svc-node': node.id,
              'data-svc-depth': node.depth,
              onClick: () => toggle(node.id),
            },
            h(
              'svg',
              { className: 'dsh-svc-chevron', viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
              h('path', {
                d: 'M6 3.5 10.5 8 6 12.5',
                stroke: 'currentColor',
                strokeWidth: 1.4,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
              }),
            ),
            h('span', { className: 'dsh-svc-group-name' }, node.name),
            // The artifact / module name, when it differs from the folder.
            modules.length === 0 || modules[0] === node.name
              ? null
              : h('span', { key: 'module', className: 'dsh-svc-group-module' }, modules[0]),
            h('span', { className: 'dsh-svc-count' }, String(node.count)),
          );
        }

        
        /**
         * One sentence for a service's state, shared by the chip and the output
         * header so both surfaces say the same thing.
         */
        function stateLabel(service) {
          if (service === undefined) return '';
          if (service.state === 'running') return t('run.running');
          if (service.state === 'stopping') return t('run.stopping');
          const code = service.exitCode;
          if (code === undefined || code === null) return t('run.exited');
          const verdict = code === 0 ? t('run.exitOk') : t('run.exitFail');
          return t('run.exited') + ' · ' + verdict + ' (' + String(code) + ')';
        }

        /** The state chip a row shows next to its name; one shape on every surface. */
        function serviceChip(service) {
          if (service === undefined) return null;
          if (service.state === 'running') {
            return h('span', { className: 'dsh-svc-chip is-running' }, t('run.running'));
          }
          if (service.state === 'stopping') {
            return h('span', { className: 'dsh-svc-chip' }, t('run.stopping'));
          }
          // Colour carries the outcome: green when it finished cleanly, red when
          // it failed, grey when it was killed and never reported a code.
          const code = service.exitCode;
          const tone = code === undefined || code === null ? ' is-killed' : code === 0 ? ' is-done' : ' is-done is-failed';
          return h('span', { className: 'dsh-svc-chip' + tone }, stateLabel(service));
        }

        /** Circular-arrow glyph: restart. */
        function restartIcon() {
          return h(
            'svg',
            { viewBox: '0 0 16 16', 'aria-hidden': true, fill: 'none' },
            h('path', {
              d: 'M13 8a5 5 0 1 1-1.5-3.6',
              stroke: 'currentColor',
              strokeWidth: 1.5,
              strokeLinecap: 'round',
            }),
            h('path', {
              d: 'M13 2.6v3.2H9.8',
              stroke: 'currentColor',
              strokeWidth: 1.5,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            }),
          );
        }

        /** Square glyph: stop. */
        function stopIcon() {
          return h(
            'svg',
            { viewBox: '0 0 16 16', 'aria-hidden': true },
            h('rect', { x: 4, y: 4, width: 8, height: 8, rx: 1.5, fill: 'currentColor' }),
          );
        }

        function actionIcon(kind) {
          return kind === 'restart' ? restartIcon() : stopIcon();
        }

        /**
         * The two-step action both surfaces use: the first press arms it, the
         * second confirms, and the label replaces the glyph while armed. `busy`
         * swaps the control for a spinner so an in-flight restart cannot fire
         * twice. One arm is shared by every kind, so arming restart on one row
         * also disarms a stop confirmation elsewhere.
         */
        function armedActionButton(options) {
          const { kind, armed, armKey, busy, busyLabel, idle, confirm, onArm, onConfirm } = options;
          const isArmed = armed === armKey;
          const label = busy && busyLabel !== undefined ? busyLabel : isArmed ? confirm : idle;
          return h(
            'button',
            {
              key: options.key,
              type: 'button',
              className: 'dsh-svc-' + kind + (isArmed ? ' is-armed' : '') + (busy ? ' is-busy' : ''),
              disabled: busy,
              title: label,
              'aria-label': label,
              onClick: () => {
                if (isArmed) onConfirm();
                else onArm(armKey);
              },
            },
            busy
              ? h('span', { className: 'dsh-svc-spinner is-small' })
              : isArmed
                ? h('span', { className: 'dsh-svc-' + kind + '-label' }, confirm)
                : actionIcon(kind),
          );
        }

        /**
         * Rows of the dropdown: the same sections-and-modules list as the panel.
         * A module's rows are wrapped in the same guide-lined column, so the
         * dropdown shows containment too, not just a small left offset. The row
         * text is inert: a running service exposes restart and stop here (each
         * with the same two-step confirm as the panel), while an idle one exposes
         * start — so the common action needs no detour through the panel, and a
         * stray click cannot start anything.
         */
        function menuItems(
          sections,
          expanded,
          toggle,
          query,
          runningByCommand,
          stopService,
          restartService,
          armed,
          arm,
          disarm,
        ) {
          const nodes = [];
          const searching = String(query ?? '').trim() !== '';
          let seq = 0;
          const rowEl = (row) => {
            const { group, script } = row;
            seq += 1;
            const service = runningByCommand.get(
              String(script.command) + '\u0000' + String(script.dir ?? ''),
            );
            const running = service !== undefined && service.state === 'running';
            const runningId = running ? service.id : undefined;
            return h(
              'div',
              {
                key: 'item-' + seq,
                className: 'dsh-svc-item' + (running ? ' is-running' : ''),
                title: script.command,
              },
              RuntimeBadge(script, 'badge'),
              h(
                'span',
                { className: 'dsh-svc-item-text', key: 'text' },
                // The chip rides the title line: as a row-level flex item it
                // would eat width the command needs for its path.
                h(
                  'span',
                  { className: 'dsh-svc-item-line' },
                  h('span', { className: 'dsh-svc-item-name' }, script.name),
                  serviceChip(service),
                ),
              ),
              h(
                'span',
                { className: 'dsh-svc-actions', key: 'actions' },
                running
                  ? [
                      armedActionButton({
                        key: 'restart',
                        kind: 'restart',
                        armed,
                        armKey: 'restart:' + runningId,
                        idle: t('run.restart'),
                        confirm: t('run.confirmRestart'),
                        onArm: arm,
                        onConfirm: () => {
                          disarm();
                          void restartService(runningId);
                        },
                      }),
                      armedActionButton({
                        key: 'stop',
                        kind: 'stop',
                        armed,
                        armKey: 'stop:' + runningId,
                        idle: t('run.stop'),
                        confirm: t('run.confirmStop'),
                        onArm: arm,
                        onConfirm: () => {
                          disarm();
                          void stopService(runningId);
                        },
                      }),
                    ]
                  : h(
                      'button',
                      {
                        key: 'start',
                        type: 'button',
                        className: 'dsh-svc-icon is-start',
                        title: t('run.start'),
                        'aria-label': t('run.start'),
                        onClick: () => {
                          void launch(script, group.dir, group.kind);
                        },
                      },
                      h(
                        'svg',
                        { viewBox: '0 0 16 16', 'aria-hidden': true },
                        h('path', { d: 'M5.5 3.5 12 8l-6.5 4.5z', fill: 'currentColor' }),
                      ),
                    ),
              ),
            );
          };
          const nodeEl = (node) => {
            const open = searching || expanded.has(node.id);
            return h(
              'div',
              { key: 'node-wrap-' + node.id, className: 'dsh-svc-node', 'data-svc-node': node.id },
              nodeHeading(node, { compact: true, open, toggle }),
              open
                ? h(
                    'div',
                    { className: 'dsh-svc-nest is-compact' },
                    node.rows.map(rowEl),
                    node.children.map(nodeEl),
                  )
                : null,
            );
          };
          for (const section of sections) {
            nodes.push(
              h(
                'div',
                { key: 'section-' + section.kind, className: 'dsh-svc-section is-compact' },
                sectionHeading(section, true),
                // Same containment as the panel: a section's rows and modules
                // live inside its guide-lined column.
                h(
                  'div',
                  { className: 'dsh-svc-nest is-compact' },
                  section.root.rows.map(rowEl),
                  section.root.children.map(nodeEl),
                ),
              ),
            );
          }
          return nodes;
        }

        /**
         * Track restarts that are still waiting for their replacement. A key
         * stays in the map while the polled list still shows the run being
         * replaced; the first poll that names a different id clears it.
         */
        function useRestarting(latest) {
          const [restarting, setRestarting] = React.useState({});
          React.useEffect(() => {
            const entries = Object.entries(restarting);
            if (entries.length === 0) return;
            const next = {};
            let changed = false;
            for (const [key, previousId] of entries) {
              const service = latest.get(key);
              if (service !== undefined && service.id === previousId) next[key] = previousId;
              else changed = true;
            }
            if (changed) setRestarting(next);
          }, [latest, restarting]);
          const mark = React.useCallback((key, id) => {
            setRestarting((current) => ({ ...current, [key]: id }));
          }, []);
          const clear = React.useCallback((key) => {
            setRestarting((current) => {
              const next = { ...current };
              delete next[key];
              return next;
            });
          }, []);
          return [restarting, mark, clear];
        }

        /**
         * Consume the one-shot focus request left by a toast: clear the filter,
         * open every tree node that contains the target, scroll the row into
         * view and flash it for a moment. The panel may mount after the request,
         * so the request stays in the store until the script list is ready.
         */
        function useServiceFocus(state, expanded, expandNodes, setQuery, query) {
          const [flashKey, setFlashKey] = React.useState('');
          const focusAt = store.focus === null || store.focus === undefined ? 0 : store.focus.at;
          React.useEffect(() => {
            const target = store.focus;
            if (target === null || target === undefined) return;
            if (state.phase !== 'ready') return;
            store.focus = null;
            setQuery('');
            if (typeof target.key === 'string' && target.key !== '') setFlashKey(target.key);
            const dir = String(target.dir ?? '');
            // A toast names a row by (name, module directory). Every section that
            // contains it, and every node on that path, has to be open before the
            // row exists in the DOM — so the kind comes from the matching rows.
            const kinds = new Set();
            for (const group of state.groups) {
              for (const script of group.scripts) {
                if (
                  String(script.dir ?? group.dir ?? '') === dir &&
                  String(script.name) === String(target.name ?? '')
                ) {
                  kinds.add(group.kind);
                }
              }
            }
            const need = [];
            for (const kind of kinds) {
              for (const id of nodePathOf(dir, kind)) {
                if (!expanded.has(id)) need.push(id);
              }
            }
            if (need.length > 0) expandNodes(need);
          }, [focusAt, state.phase, state.groups, expanded, expandNodes, setQuery]);
          React.useEffect(() => {
            if (flashKey === '') return undefined;
            const node = [...document.querySelectorAll('.dsh-svc-row')].find(
              (row) => row.getAttribute('data-svc-key') === flashKey,
            );
            if (node !== undefined) node.scrollIntoView({ block: 'center', behavior: 'smooth' });
            const timer = setTimeout(() => setFlashKey(''), 2800);
            return () => clearTimeout(timer);
          }, [flashKey, expanded, state.phase, query]);
          return flashKey;
        }

        /**
         * One armed action at a time. The key is `<action>:<service id>`, so
         * arming a restart also drops a pending stop confirmation on another
         * row. The arm stays until the user confirms, cancels, or arms another
         * action — it never expires on a timer, because a confirm that vanishes
         * on its own is the opposite of a confirmation.
         */
        function useArmedAction() {
          const [armed, setArmed] = React.useState('');
          const arm = React.useCallback((key) => setArmed(key), []);
          const disarm = React.useCallback(() => setArmed(''), []);
          return [armed, arm, disarm];
        }

        /**
         * Open tree nodes. The tree is collapsed by default — that is what keeps
         * a ten-module Maven build from being a wall of identical rows — and the
         * document remembers which modules the reader opened, so the panel comes
         * back the way it was left. `expandNodes` opens a whole path without
         * toggling anything that is already open (a toast's "open" needs that).
         */
        function useExpandedNodes(sessionId, initial) {
          const [expanded, setExpanded] = React.useState(() => new Set(initial ?? []));
          // The Host's list arrives after the first paint, so the initial set is
          // re-seeded whenever it changes. Toggling never touches `initial`, so a
          // local click cannot be undone by this effect.
          React.useEffect(() => {
            if (!Array.isArray(initial)) return;
            setExpanded(new Set(initial));
          }, [initial]);
          const persist = React.useCallback(
            (next) => {
              if (sessionId === undefined || sessionId === null) return;
              void fetch(UI_ROUTE + encodeURIComponent(String(sessionId)), {
                method: 'PUT',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ expanded: [...next] }),
              }).catch(() => {});
            },
            [sessionId],
          );
          const toggle = React.useCallback(
            (id) => {
              setExpanded((current) => {
                const next = new Set(current);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                persist(next);
                return next;
              });
            },
            [persist],
          );
          const expandNodes = React.useCallback(
            (ids) => {
              setExpanded((current) => {
                const missing = ids.filter((id) => !current.has(id));
                if (missing.length === 0) return current;
                const next = new Set(current);
                for (const id of missing) next.add(id);
                persist(next);
                return next;
              });
            },
            [persist],
          );
          return [expanded, toggle, expandNodes];
        }


      return { togglePin, launch, sectionHeading, nodeHeading, menuItems, serviceChip, stateLabel, armedActionButton, useArmedAction, useRestarting, useServiceFocus, useExpandedNodes };
    }

    return { createActions };
  },
});