import React, { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/css/css.contribution.js';
import 'monaco-editor/esm/vs/language/json/monaco.contribution.js';
import Worker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker';
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker.js?worker';

self.MonacoEnvironment = {
  getWorker: (_, label) => (label === 'json' ? new JsonWorker() : new Worker()),
};

export default function Monaco({ file, edit, diagnostic }) {
  const host = useRef(null),
    editor = useRef(null),
    handle = useRef(edit);
  handle.current = edit;
  const language =
    file.language !== 'text'
      ? file.language
      : { py: 'python', html: 'html', css: 'css' }[
          file.fileName.split('.').pop()
        ] || 'plaintext';
  useEffect(() => {
    const model = monaco.editor.createModel(file.code, language);
    const instance = monaco.editor.create(host.current, {
      model,
      theme: 'vs-dark',
      automaticLayout: true,
      fontSize: 14,
      lineHeight: 23,
      fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      links: false,
      ariaLabel: 'Source code',
      padding: { top: 16 },
      tabSize: 2,
      renderLineHighlight: 'line',
      lineNumbersMinChars: 3,
      folding: false,
      stickyScroll: { enabled: false },
      contextmenu: false,
    });
    editor.current = instance;
    let replacing = false;
    const listener = model.onDidChangeContent(() => {
      if (replacing) return;
      if (!handle.current(model.getValue())) {
        replacing = true;
        instance.trigger('limit', 'undo', null);
        replacing = false;
      }
    });
    return () => {
      listener.dispose();
      instance.dispose();
      model.dispose();
      editor.current = null;
    };
  }, [file.fileName, language]);
  useEffect(() => {
    const e = editor.current;
    if (e.getValue() !== file.code)
      e.executeEdits('review', [
        { range: e.getModel().getFullModelRange(), text: file.code },
      ]);
  }, [file.code]);
  useEffect(() => {
    const m = editor.current.getModel();
    const line = diagnostic?.line,
      col = (diagnostic?.column || 0) + 1;
    monaco.editor.setModelMarkers(
      m,
      'analysis',
      line
        ? [
            {
              severity: monaco.MarkerSeverity.Error,
              message: diagnostic.message,
              startLineNumber: line,
              endLineNumber: line,
              startColumn: col,
              endColumn: col + 1,
            },
          ]
        : [],
    );
    if (line) editor.current.revealLineInCenter(line);
  }, [diagnostic]);
  return <div ref={host} className="monaco-host" />;
}
