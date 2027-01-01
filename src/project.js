import { parseBackup, MAX_SOURCE } from './utils/analyzeSource.js';

export const MAX_FILES = 60;
export const MAX_TOTAL = 800000;
export const KEY = 'catalyst-project-v2';
export const types = {
  js: 'javascript',
  mjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  md: 'text',
  py: 'text',
  html: 'text',
  css: 'text',
  txt: 'text',
};
export const languageFor = (path) =>
  Object.hasOwn(types, path.split('.').pop().toLowerCase())
    ? types[path.split('.').pop().toLowerCase()]
    : 'text';
export function assert(value, msg) {
  if (!value) throw Error(msg);
}

export function validName(name) {
  return (
    typeof name === 'string' &&
    name.length <= 220 &&
    name.trim() === name &&
    !/[\x00-\x1f\\:\u202a-\u202e\u2066-\u2069]/.test(name) &&
    name
      .split('/')
      .every(
        (part) =>
          part &&
          part !== '.' &&
          part !== '..' &&
          !/^(?:\.git|\.env.*|node_modules|\.ssh|dist|vendor|coverage)$/i.test(
            part,
          ),
      ) &&
    !/(?:^|\/)(?:id_rsa|id_ed25519|credentials\.json|secrets?\.json)$|\.(pem|key|p12|pfx)$/i.test(
      name,
    )
  );
}
export const supported = (path) =>
  validName(path) &&
  /\.(js|mjs|jsx|ts|tsx|json|md|py|html|css|txt)$/i.test(path) &&
  !/(?:\.min\.js|package-lock\.json)$/i.test(path);

export function project(value) {
  const input = typeof value === 'string' ? JSON.parse(value) : value;
  if (input?.version === undefined) {
    const { tasks, ...file } = parseBackup(JSON.stringify(input));
    return project({ version: 2, files: [file], active: file.fileName, tasks });
  }
  assert(
    input.version === 2 &&
      Array.isArray(input.files) &&
      input.files.length &&
      input.files.length <= MAX_FILES,
    'Choose a workspace with 1–60 files.',
  );
  const names = new Set();
  let total = 0;
  const files = input.files.map((f) => {
    assert(
      validName(f?.fileName) && !names.has(f.fileName),
      'Invalid or duplicate file path.',
    );
    assert(
      typeof f.code === 'string' &&
        f.code.length <= MAX_SOURCE &&
        !f.code.includes('\0'),
      'Only text files up to 100,000 characters are supported.',
    );
    assert(
      ['javascript', 'typescript', 'json', 'text'].includes(f.language),
      'Unknown language.',
    );
    names.add(f.fileName);
    total += f.code.length;
    return { fileName: f.fileName, code: f.code, language: f.language };
  });
  assert(
    total <= MAX_TOTAL && names.has(input.active),
    'Invalid active file or project exceeds 800,000 characters.',
  );
  const { tasks } = parseBackup(
    JSON.stringify({
      fileName: 'tasks',
      code: '',
      language: 'text',
      tasks: input.tasks,
    }),
  );
  return {version:2,files,active:input.active,tasks:tasks.map((t,i)=>input.tasks[i].working===true&&!t.done?{...t,working:true}:t)};
}
export function addFiles(state, files) {
  assert(files.length, 'No supported files selected.');
  return project({
    ...state,
    files: [...state.files, ...files],
    active: files[0].fileName,
  });
}
export function openProject() {
  const initial = {
    version: 2,
    files: [{ fileName: 'untitled.js', code: '', language: 'javascript' }],
    tasks: [],
    active: 'untitled.js',
  };
  try {
    const raw =
      localStorage.getItem(KEY) ??
      localStorage.getItem('catalyst-workspace-v1');
    return { state: raw ? project(raw) : initial, save: true };
  } catch {
    return { state: initial, save: false };
  }
}
export async function localFiles(list, folder) {
  const files = Array.from(list)
    .map((f) => [
      f,
      folder ? f.webkitRelativePath.split('/').slice(1).join('/') : f.name,
    ])
    .filter(([, name]) => supported(name));
  assert(
    files.length <= MAX_FILES &&
      files.reduce((sum, [f]) => sum + f.size, 0) <= 3200000,
    'Select a smaller folder or individual files.',
  );
  return Promise.all(
    files.map(async ([file, fileName]) => {
      assert(file.size <= 400000, 'Choose smaller text files.');
      return {
        fileName,
        language: languageFor(fileName),
        code: new TextDecoder('utf-8', { fatal: true }).decode(
          await file.arrayBuffer(),
        ),
      };
    }),
  );
}
async function api(path) {
  const response = await fetch('https://api.github.com/repos/' + path, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert(
    response.ok,
    response.status === 403 || response.status === 429
      ? 'GitHub request limit reached. Try later or import local files.'
      : 'GitHub lookup failed (' +
          response.status +
          '). Check the public repository name.',
  );
  return response.json();
}
export async function listRepo(slug) {
  assert(
    /^[\w-]+\/[\w.-]+$/.test(slug) &&
      !slug.endsWith('/.') &&
      !slug.endsWith('/..'),
    'Enter owner/repository.',
  );
  const data = await api(slug + '/git/trees/HEAD?recursive=1');
  const items = data.tree.filter(
    (f) =>
      f.type === 'blob' &&
      f.mode !== '120000' &&
      supported(f.path) &&
      f.size <= 100000 &&
      /^[a-f0-9]{40}$/.test(f.sha),
  );
  assert(items.length, 'No supported source files up to 100 KB.');
  return {
    slug,
    items: items.slice(0, 3000),
    partial: data.truncated || items.length > 3000,
  };
}
export async function importRepo({ slug, items }, selected) {
  const chosen = items.filter((x) => selected.includes(x.path));
  assert(chosen.length && chosen.length <= 8, 'Select 1–8 files per import.');
  return Promise.all(
    chosen.map(async (f) => {
      const data = await api(slug + '/git/blobs/' + f.sha);
      assert(
        data.encoding === 'base64' && data.sha === f.sha && data.size <= 100000,
        'GitHub file changed or is too large.',
      );
      const code = new TextDecoder('utf-8', { fatal: true }).decode(
        Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0)),
      );
      return { fileName: f.path, language: languageFor(f.path), code };
    }),
  );
}

const words = (text) =>
  new Set(text.toLowerCase().match(/[a-z_$][a-z0-9_$]{2,}/g) || []);
export function context(state, goal) {
  const current = state.files.find((f) => f.fileName === state.active);
  const terms = words(goal);
  const references = words(current.code);
  const related = state.files
    .filter((f) => f !== current)
    .map((f) => {
      const stem = f.fileName.split('/').pop().split('.')[0];
      const symbols = words(f.code + ' ' + f.fileName);
      let score = references.has(stem.toLowerCase()) ? 20 : 0;
      for (const word of terms) if (symbols.has(word)) score += 4;
      for (const word of symbols)
        if (word.length > 5 && references.has(word)) score++;
      return { ...f, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return [current, ...related].map((f, i) => {
    const limit = i ? 1100 : 6000;
    return {
      path: f.fileName,
      source: f.code.slice(0, limit),
      truncated: f.code.length > limit,
    };
  });
}
