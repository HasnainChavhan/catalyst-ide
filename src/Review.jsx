import React, { useEffect, useState, useRef } from 'react';
import { context } from './project.js';
import { availability, brief, changes, runTeam } from './review.js';
import { analyzeSource } from './utils/analyzeSource.js';

export default function Review({ state, file, apply, download }) {
  const [goal, setGoal] = useState(''),
    [candidate, setCandidate] = useState(''),
    [base, setBase] = useState(null);
  const [error, setError] = useState(''),
    [progress, setProgress] = useState({}),
    [busy, setBusy] = useState(false);
  const [support, setSupport] = useState('checking');
  const abort = useRef(null);
  useEffect(() => {
    availability().then(setSupport);
    return () => abort.current?.abort();
  }, []);
  const files = React.useMemo(
    () => context(state, goal),
    [state.files, state.active, goal],
  );
  const changed = base && state.files !== base.files;
  const proposal = candidate && base && !changed;
  const analysis = proposal ? analyzeSource(candidate, file.language) : null;
  let parts,
    problem = '';
  if (proposal)
    try {
      parts = changes(file.code, candidate);
    } catch (e) {
      problem = e.message;
    }
  function reset() {
    setBase(null);
    setCandidate('');
    setError('');
    setProgress({});
  }
  async function run() {
    reset();
    setBase(state);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const result = await runTeam(
        globalThis.LanguageModel,
        files,
        goal,
        controller.signal,
        (role, result) => setProgress((prev) => ({ ...prev, [role]: result })),
      );
      setCandidate(result.candidate);
    } catch (e) {
      setError(controller.signal.aborted ? 'Review stopped.' : e.message);
    } finally {
      setBusy(false);
      availability().then(setSupport);
    }
  }
  const canRun = ['available', 'downloadable', 'downloading'].includes(support);
  return (
    <>
      <h2>Change request</h2>
      <textarea
        aria-label="Change request"
        placeholder="What should change in this file?"
        maxLength={800}
        value={goal}
        disabled={busy}
        onChange={(e) => {
          reset();
          setGoal(e.target.value);
        }}
      />
      <details open>
        <summary>Included context · {files.length}</summary>
        {files.map((f) => (
          <details key={f.path}>
            <summary>
              {f.path}
              {f.truncated ? ' · excerpt' : ''}
            </summary>
            <pre>{f.source}</pre>
          </details>
        ))}
      </details>
      <p>
        {canRun
          ? 'On-device AI · Planner → Developer → Reviewer. Inspect the proposal before applying.'
          : 'On-device model ' +
            support +
            '. Use a supported desktop Chrome installation or export the prompt and paste a replacement below.'}
      </p>
      {files[0].truncated && (
        <p>
          Only an excerpt fits. Model edits require an active file under 6,001
          characters.
        </p>
      )}
      <div className="actions">
        {busy ? (
          <button onClick={() => abort.current.abort()}>Stop</button>
        ) : (
          canRun && (
            <button
              className="primary"
              disabled={!goal.trim() || files[0].truncated}
              onClick={run}
            >
              {support === 'downloadable'
                ? 'Download model and run'
                : 'Run AI review'}
            </button>
          )
        )}
        <button
          disabled={!goal.trim()}
          onClick={() => download(brief(files, goal), 'catalyst-prompt.txt')}
        >
          Export prompt
        </button>
      </div>
      {Object.entries(progress).map(([role, text]) => (
        <details key={role} open={role === 'Reviewer'}>
          <summary>
            {role} · {text ? 'complete' : busy ? 'working' : 'stopped'}
          </summary>
          <pre>{text}</pre>
        </details>
      ))}
      {error && <p role="alert">{error}</p>}
      <h2>Review changes</h2>
      <textarea
        aria-label="Proposed replacement"
        disabled={busy || !!changed}
        placeholder="Paste the full replacement file"
        value={candidate}
        maxLength={100000}
        onChange={(e) => {
          setBase(state);
          setCandidate(e.target.value);
        }}
      />
      {changed && <p role="alert">Project changed. Discard and start again.</p>}
      {problem && <p role="alert">{problem}</p>}
      {parts && (
        <>
          <p className={analysis.ok ? 'ok' : 'error'}>{analysis.message}</p>
          <div className="diff">
            {parts.map((part, i) => (
              <pre
                key={i}
                className={part.added ? 'plus' : part.removed ? 'minus' : ''}
              >
                {part.value
                  .split('\n')
                  .map(
                    (line) =>
                      (part.added ? '+ ' : part.removed ? '- ' : '  ') + line,
                  )
                  .join('\n')}
              </pre>
            ))}
          </div>
          <button
            className="primary"
            disabled={!analysis.ok}
            onClick={() => {
              if (apply(candidate)) reset();
            }}
          >
            Apply changes
          </button>
        </>
      )}
      {!busy && (base || candidate) && <button onClick={reset}>Discard</button>}
    </>
  );
}
