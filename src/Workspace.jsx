import React, { useState, useEffect, useRef } from 'react';
import DOMPurify from 'dompurify';
import Monaco from './Monaco';
import Review from './Review';
import { analyzeSource, MAX_SOURCE } from './utils/analyzeSource.js';
import {
  openProject,
  project,
  addFiles,
  localFiles,
  listRepo,
  importRepo,
  languageFor,
  assert,
  KEY,
  MAX_TOTAL,
} from './project.js';
import { protect, unlock } from './vault.js';
import './workspace.css';

function download(content, name) {
  const url = URL.createObjectURL(
    content instanceof Blob
      ? content
      : new Blob([content], { type: 'text/plain' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function Repository({ add, guard }) {
  const [slug, setSlug] = useState(''),
    [repo, setRepo] = useState(null),
    [selected, select] = useState([]),
    [query, search] = useState('');
  const list =
    repo?.items.filter((x) =>
      x.path.toLowerCase().includes(query.toLowerCase()),
    ) || [];
  return (
    <section className="repository">
      <form
        onSubmit={guard(async () => {
          setRepo(null);
          select([]);
          search('');
          setRepo(await listRepo(slug.trim()));
        })}
      >
        <label>
          Public repository
          <input
            placeholder="owner/repository"
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setRepo(null);
            }}
          />
        </label>
        <button className="primary">Load tree</button>
      </form>
      {repo && (
        <>
          <input
            aria-label="Filter repository"
            placeholder="Filter paths"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <small>
            {list.length} files · {repo.partial ? 'Partial tree · ' : ''}100 KB
            limit
          </small>
          <div className="picker">
            {list.slice(0, 100).map(({ path }) => (
              <label key={path}>
                <input
                  type="checkbox"
                  checked={selected.includes(path)}
                  disabled={!selected.includes(path) && selected.length >= 8}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, path]
                        : selected.filter((x) => x !== path),
                    )
                  }
                />
                {path}
              </label>
            ))}
          </div>
          {list.length > 100 && (
            <small>Showing 100 matches. Filter for more.</small>
          )}
          <button
            disabled={!selected.length}
            onClick={guard(async () => {
              add(await importRepo(repo, selected));
              select([]);
            })}
          >
            Import selected ({selected.length})
          </button>
        </>
      )}
    </section>
  );
}

export default function Workspace() {
  const [initial] = useState(openProject);
  const [generation, bump] = useState(0);
  const [state, set] = useState(initial.state),
    [save, setSave] = useState(initial.save);
  const [status, statusText] = useState('Ready'),
    [notice, say] = useState(''),
    [busy, pending] = useState(false);
  const [tab, show] = useState('Check'),
    [github, toggle] = useState(false),
    [filter, search] = useState('');
  const [check, report] = useState(null),
    [task, setTask] = useState(''),
    [plain, mode] = useState(false);
  const [events, record] = useState([]),
    [password, secret] = useState(''),
    [undo, remember] = useState(null);
  const files = useRef(),
    folder = useRef(),
    backup = useRef(),
    live = useRef(state);
  const file = state.files.find((f) => f.fileName === state.active);
  const log = (text) =>
    record((items) =>
      [{ text, time: new Date().toLocaleTimeString() }, ...items].slice(0, 50),
    );
  const update = (next) => {
    live.current = next;
    set(next);
  };
  function guard(action) {
    return async (e) => {
      e?.preventDefault();
      if (busy) return;
      pending(true);
      say('');
      try {
        await action();
      } catch (err) {
        say(err.message);
      } finally {
        pending(false);
      }
    };
  }
  useEffect(() => {
    if (!save) {
      statusText('Session only');
      return;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      statusText('Saved locally');
    } catch {
      statusText('Storage full · export now');
    }
  }, [state, save]);
  useEffect(() => {
    function conflict(e) {
      if (e.key === KEY || e.key === null) {
        setSave(false);
        say(
          'Storage changed in another tab. Autosave paused. Export before continuing.',
        );
      }
    }
    function leave(e) {
      if (!save || status.startsWith('Storage full')) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('storage', conflict);
    window.addEventListener('beforeunload', leave);
    return () => {
      window.removeEventListener('storage', conflict);
      window.removeEventListener('beforeunload', leave);
    };
  }, [save, status]);
  function change(patch) {
    const s = live.current;
    const next = {
      ...s,
      files: s.files.map((f) =>
        f.fileName === s.active ? { ...f, ...patch } : f,
      ),
      active: patch.fileName || s.active,
    };
    if (
      next.files.some((f) => f.code.length > MAX_SOURCE) ||
      next.files.reduce((sum, f) => sum + f.code.length, 0) > MAX_TOTAL
    ) {
      say('Edit exceeds the file or project limit.');
      return false;
    }
    update(next);
    report(null);
    return true;
  }
  function edit(code) {
    if (
      code ===
      live.current.files.find((f) => f.fileName === live.current.active).code
    )
      return true;
    remember(null);
    return change({ code });
  }
  function add(list) {
    const next = addFiles(live.current, list);
    update(next);
    report(null);
    search('');
    remember(null);
    log(
      'Opened ' +
        (list.length === 1 ? list[0].fileName : list.length + ' files'),
    );
    say('');
  }
  function switchFile(active) {
    report(null);
    remember(null);
    update({ ...state, active });
  }
  function analyze() {
    report(analyzeSource(file.code, file.language));
    show('Check');
    log('Checked ' + file.fileName);
  }
  function pick(event, dir) {
    const control = event.currentTarget,
      list = [...control.files];
    control.value = '';
    if (list.length) guard(async () => add(await localFiles(list, dir)))();
  }
  function restore(e) {
    const item = e.target.files[0];
    e.target.value = '';
    if (item)
      guard(async () => {
        assert(item.size < 6000000, 'Backup exceeds 6 MB.');
        const encrypted = item.name.endsWith('.catalyst');
        const restored = project(
          encrypted
            ? await unlock(await item.arrayBuffer(), password)
            : await item.text(),
        );
        if (
          !confirm(
            'Replace the current project and tasks?' +
              (encrypted ? ' Autosave will be off for this session.' : ''),
          )
        )
          return;
        if (encrypted) setSave(false);
        bump((n) => n + 1);
        update(restored);
        secret('');
        remember(null);
        report(null);
        search('');
        record([]);
        say('Workspace restored.');
      })();
  }
  const done = state.tasks.filter((t) => t.done).length;
  const preview = /\.html$/i.test(file.fileName);
  return (
    <div
      className="app"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          analyze();
        }
      }}
    >
      <header>
        <div className="brand">
          <span className="logo">C</span>Catalyst <small>IDE</small>
        </div>
        <span className="status">{status}</span>
        <nav>
          <a href="https://github.com/HasnainChavhan/catalyst-ide">Source</a>
          <button onClick={() => show('Backup')}>Workspace</button>
        </nav>
      </header>
      {(notice || busy || !initial.save) && (
        <div className="notice" role="status">
          {busy
            ? 'Working…'
            : notice ||
              'Stored project could not be loaded. Autosave disabled.'}
          {notice && <button onClick={() => say('')}>Dismiss</button>}
        </div>
      )}
      <main>
        <aside className="explorer">
          <div className="title">
            <h2>Explorer</h2>
            <button
              title="Create file"
              onClick={guard(() => {
                const name = prompt('New file path', 'main.ts');
                if (name)
                  add([
                    { fileName: name, code: '', language: languageFor(name) },
                  ]);
              })}
            >
              + New
            </button>
          </div>
          <div className="actions">
            <button onClick={() => files.current.click()}>Import file</button>
            <button onClick={() => folder.current.click()}>Folder</button>
            <input
              hidden
              type="file"
              multiple
              ref={files}
              onChange={(e) => pick(e, false)}
            />
            <input
              hidden
              type="file"
              multiple
              webkitdirectory=""
              ref={folder}
              onChange={(e) => pick(e, true)}
            />
          </div>
          <button
            className="wide"
            aria-expanded={github}
            onClick={() => toggle(!github)}
          >
            {github ? 'Close GitHub' : 'Open GitHub'}
          </button>
          {github && <Repository add={add} guard={guard} />}
          <input
            type="search"
            aria-label="Find files"
            placeholder="Find files"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <div className="tree">
            {state.files
              .filter((f) =>
                f.fileName.toLowerCase().includes(filter.toLowerCase()),
              )
              .map((f) => (
                <button
                  title={f.fileName}
                  key={f.fileName}
                  aria-pressed={f === file}
                  onClick={() => {
                    if (f !== file) switchFile(f.fileName);
                  }}
                >
                  <b>
                    {f.fileName.split('.').at(-1).slice(0, 3).toUpperCase()}
                  </b>
                  {f.fileName}
                </button>
              ))}
          </div>
          <small>
            {state.files.length} / 60 files · {done} / {state.tasks.length}{' '}
            tasks
          </small>
          <p>
            Local edits only. GitHub imports are read-only snapshots. Avoid
            secrets and shared devices.
          </p>
        </aside>
        <section className="stage">
          <div className="title">
            <strong>{file.fileName}</strong>
            <button
              onClick={guard(() => {
                const path = prompt('Rename path', file.fileName);
                if (path && path !== file.fileName) {
                  const next = project({
                    ...state,
                    files: state.files.map((f) =>
                      f === file
                        ? {
                            ...file,
                            fileName: path,
                            language: languageFor(path),
                          }
                        : f,
                    ),
                    active: path,
                  });
                  update(next);
                  report(null);
                  remember(null);
                }
              })}
            >
              Rename
            </button>
            <button
              disabled={state.files.length === 1}
              onClick={() => {
                if (
                  confirm('Remove ' + file.fileName + ' from this workspace?')
                ) {
                  const rest = state.files.filter((f) => f !== file);
                  update({ ...state, files: rest, active: rest[0].fileName });
                  report(null);
                  remember(null);
                }
              }}
            >
              Remove
            </button>
          </div>
          <div className="toolbar">
            <select
              aria-label="Language"
              value={file.language}
              onChange={(e) => change({ language: e.target.value })}
            >
              <option value="javascript">JavaScript</option>
              <option value="typescript">TypeScript</option>
              <option value="json">JSON</option>
              <option value="text">Text / other</option>
            </select>
            <button onClick={() => mode(!plain)}>
              {plain ? 'Monaco' : 'Plain editor'}
            </button>
            <button
              onClick={() =>
                download(file.code, file.fileName.split('/').pop())
              }
            >
              Export file
            </button>
          </div>
          {plain ? (
            <textarea
              className="plain"
              aria-label="Source code"
              value={file.code}
              onChange={(e) => edit(e.target.value)}
            />
          ) : (
            <Monaco
              key={generation}
              file={file}
              edit={edit}
              diagnostic={check}
            />
          )}
          <div className="toolbar">
            <small>
              {file.code.split('\n').length} lines · {file.code.length} chars
            </small>
            {undo && (
              <button
                onClick={() => {
                  change({ code: undo.code });
                  remember(null);
                }}
              >
                Undo proposal
              </button>
            )}
            <button className="primary" onClick={analyze}>
              Analyze source
            </button>
          </div>
        </section>
        <aside className="inspector">
          <div className="tabs">
            {['Check', 'Review', 'Tasks', 'Backup'].map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => show(t)}>
                {t}
              </button>
            ))}
          </div>
          {tab === 'Check' && (
            <>
              <h2>Source analysis</h2>
              {check ? (
                <>
                  <p role="status" className={check.ok ? 'ok' : 'error'}>
                    {check.message}
                  </p>
                  <div className="stats">
                    {['lines', 'characters', 'functions', 'imports'].map(
                      (k) => (
                        <div key={k}>
                          <small>{k}</small>
                          <strong>{check[k]}</strong>
                        </div>
                      ),
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Open a source file or start typing. Check JavaScript,
                    TypeScript or JSON without running it.
                  </p>
                  <button onClick={analyze}>Check syntax</button>{' '}
                  <small>Ctrl / ⌘ + Enter</small>
                </>
              )}
              {preview && (
                <>
                  <h2>HTML preview</h2>
                  <small>Scripts and external assets disabled</small>
                  <iframe
                    title="Static preview"
                    sandbox=""
                    referrerPolicy="no-referrer"
                    srcDoc={previewHTML(file.code)}
                  />
                </>
              )}
              <h2>Review a change</h2>
              <p>
                Inspect related files, prepare a request and compare edits
                before applying them.
              </p>
              <button onClick={() => show('Review')}>Open review</button>
              <h2>Session activity</h2>
              {events.length ? (
                events.map((e, i) => (
                  <p className="event" key={i}>
                    <small>{e.time}</small>
                    {e.text}
                  </p>
                ))
              ) : (
                <p>File imports, checks and accepted edits appear here.</p>
              )}
            </>
          )}
          <section hidden={tab !== 'Review'}>
            <Review
              key={generation + ':' + state.active}
              state={state}
              file={file}
              download={download}
              apply={(code) => {
                if (!change({ code })) return false;
                remember(file);
                log('Applied edit to ' + file.fileName);
                say('Proposal applied locally.');
                return true;
              }}
            />
          </section>
          {tab === 'Tasks' && (
            <>
              <h2>
                Tasks · {done}/{state.tasks.length}
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!task.trim() || state.tasks.length >= 80) return;
                  update({
                    ...state,
                    tasks: [
                      ...state.tasks,
                      {
                        id: crypto.randomUUID(),
                        title: task.trim(),
                        done: false,
                      },
                    ],
                  });
                  log('Created a task');
                  setTask('');
                }}
              >
                <input
                  aria-label="Task title"
                  placeholder="Add a development task"
                  value={task}
                  maxLength={160}
                  onChange={(e) => setTask(e.target.value)}
                />
                <button disabled={!task.trim() || state.tasks.length >= 80}>
                  Add
                </button>
              </form>
              {state.tasks.map((t) => (
                <div className="task" key={t.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={t.done}
                      onChange={() => {
                        update({
                          ...state,
                          tasks: state.tasks.map((x) =>
                            x === t ? { ...x, done: !t.done } : x,
                          ),
                        });
                        log(t.done ? 'Reopened task' : 'Completed task');
                      }}
                    />
                    {t.title}
                  </label>
                  <button
                    onClick={() =>
                      update({
                        ...state,
                        tasks: state.tasks.filter((x) => x !== t),
                      })
                    }
                  >
                    Delete
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === 'Backup' && (
            <>
              <h2>Workspace backup</h2>
              <p>
                Autosave stores unencrypted text in this browser. Disable it to
                remove local copies. Export first.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => {
                    if (
                      e.target.checked &&
                      !confirm(
                        'Save this workspace as plain text in this browser, replacing previous autosaves?',
                      )
                    )
                      return;
                    if (!e.target.checked) {
                      if (
                        !confirm(
                          'Remove saved local copies? The open project remains in memory.',
                        )
                      )
                        return;
                      localStorage.removeItem(KEY);
                      localStorage.removeItem('catalyst-workspace-v1');
                    }
                    setSave(e.target.checked);
                  }}
                />
                Local autosave
              </label>
              <p>
                For a protected backup, enter the same passphrase when exporting
                and restoring. Lost passphrases cannot be recovered.
              </p>
              <input
                type="password"
                autoComplete="off"
                aria-label="Backup passphrase"
                placeholder="Passphrase · 12+ characters"
                value={password}
                onChange={(e) => secret(e.target.value)}
              />
              <button
                className="wide primary"
                onClick={guard(async () => {
                  download(
                    await protect(JSON.stringify(state), password),
                    'workspace.catalyst',
                  );
                  secret('');
                })}
              >
                Export encrypted
              </button>
              <button
                className="wide"
                onClick={() =>
                  download(JSON.stringify(state), 'catalyst-workspace.json')
                }
              >
                Export workspace
              </button>
              <button className="wide" onClick={() => backup.current.click()}>
                Restore workspace
              </button>
              <input
                type="file"
                ref={backup}
                hidden
                accept=".json,.catalyst"
                onChange={restore}
              />
            </>
          )}
        </aside>
      </main>
      <footer>
        Local workspace · 100,000 characters per file · 800,000 per project{' '}
        <a href="https://hasnainchavhan.github.io/">Mo Hasnen Chavhan</a>
      </footer>
    </div>
  );
}

function previewHTML(source) {
  return (
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'\"> " +
    DOMPurify.sanitize(source, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: [
        'meta',
        'link',
        'base',
        'iframe',
        'form',
        'img',
        'audio',
        'video',
        'source',
      ],
      FORBID_ATTR: ['src', 'href', 'srcset', 'action', 'formaction'],
    })
  );
}
