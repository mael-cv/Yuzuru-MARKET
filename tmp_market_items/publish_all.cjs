const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const marketDir = path.resolve(__dirname, '..');

const extensions = [
  {
    id: 'web-scraper',
    name: 'Web Scraper',
    version: '0.1.0',
    description: 'Permet de telecharger le contenu HTML brut ou le texte d\'une URL.',
    permissions: ['net', 'tools'],
    tools: [
      { name: 'fetch_web_content', description: 'Fetch HTML or text from a URL.' }
    ],
    code: `
exports.activate = (yuzuru) => {
  yuzuru.registerTool({
    name: 'fetch_web_content',
    description: 'Fetch HTML from a URL.',
    parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] }
  }, async (args) => {
    try {
      const res = await yuzuru.fetch(args.url);
      return res;
    } catch (err) {
      return 'Error: ' + err.message;
    }
  });
};
exports.deactivate = () => {};
`
  },
  {
    id: 'file-searcher',
    name: 'File Searcher',
    version: '0.1.0',
    description: 'Cherche une chaine recursivement dans les fichiers.',
    permissions: ['fs:read', 'tools'],
    tools: [
      { name: 'search_in_files', description: 'Search text in workspace files.' }
    ],
    code: `
exports.activate = (yuzuru) => {
  yuzuru.registerTool({
    name: 'search_in_files',
    description: 'Search string in all files.',
    parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] }
  }, async (args) => {
    const files = await yuzuru.listDir('');
    let results = [];
    for (const f of files) {
      try {
        const content = await yuzuru.readFile(f);
        if (content.includes(args.query)) {
          results.push(f);
        }
      } catch (e) {}
    }
    return 'Found in files: ' + results.join(', ');
  });
};
exports.deactivate = () => {};
`
  },
  {
    id: 'linter-tools',
    name: 'Linter Tools',
    version: '0.1.0',
    description: 'Outils de Linting et verification des imports (simulation rapide pour le POC).',
    permissions: ['fs:read', 'tools'],
    tools: [
      { name: 'run_eslint', description: 'Simulate running ESLint on a file.' },
      { name: 'check_imports', description: 'Check missing imports in a file.' }
    ],
    code: `
exports.activate = (yuzuru) => {
  yuzuru.registerTool({
    name: 'run_eslint',
    description: 'Simulate eslint on a file.',
    parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }
  }, async (args) => {
    return 'Linter: No syntax errors found in ' + args.path + ' (simulated).';
  });
  yuzuru.registerTool({
    name: 'check_imports',
    description: 'Simulate import check.',
    parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }
  }, async (args) => {
    const content = await yuzuru.readFile(args.path);
    if (content.includes('import') && !content.includes('from')) return 'Warning: Malformed imports detected.';
    return 'Imports look ok.';
  });
};
exports.deactivate = () => {};
`
  },
  {
    id: 'code-metrics',
    name: 'Code Metrics',
    version: '0.1.0',
    description: 'Compte les lignes de code et la complexite.',
    permissions: ['fs:read', 'tools'],
    tools: [
      { name: 'analyze_complexity', description: 'Analyze cyclomatic complexity (simulation) and line count.' }
    ],
    code: `
exports.activate = (yuzuru) => {
  yuzuru.registerTool({
    name: 'analyze_complexity',
    description: 'Analyze cyclomatic complexity.',
    parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }
  }, async (args) => {
    const content = await yuzuru.readFile(args.path);
    const lines = content.split('\\n').length;
    const ifCount = (content.match(/if\\s*\\(/g) || []).length;
    return 'Lines: ' + lines + '\\nCyclomatic complexity (approx): ' + (1 + ifCount);
  });
};
exports.deactivate = () => {};
`
  },
  {
    id: 'md-generator',
    name: 'Markdown Generator',
    version: '0.1.0',
    description: 'Genere des tableaux Markdown a partir de JSON.',
    permissions: ['tools'],
    tools: [
      { name: 'json_to_table', description: 'Convert JSON array to Markdown table.' }
    ],
    code: `
exports.activate = (yuzuru) => {
  yuzuru.registerTool({
    name: 'json_to_table',
    description: 'Convert JSON string of an array of objects to markdown table.',
    parameters: { type: 'object', properties: { jsonString: { type: 'string' } }, required: ['jsonString'] }
  }, async (args) => {
    try {
      const arr = JSON.parse(args.jsonString);
      if (!Array.isArray(arr) || arr.length === 0) return 'Invalid array';
      const keys = Object.keys(arr[0]);
      let md = '| ' + keys.join(' | ') + ' |\\n| ' + keys.map(()=>'---').join(' | ') + ' |\\n';
      for (const row of arr) {
        md += '| ' + keys.map(k => String(row[k])).join(' | ') + ' |\\n';
      }
      return md;
    } catch (err) {
      return 'Error: ' + err.message;
    }
  });
};
exports.deactivate = () => {};
`
  }
];

const agents = [
  {
    id: 'frontend-dev',
    name: 'Frontend Developer',
    description: 'Expert UI/UX, React, CSS.',
    providerId: 'echo',
    model: 'echo-1',
    capability: 'text',
    systemPrompt: 'You are an expert Frontend Developer. Prioritize accessibility, responsive design, and React functional components.',
    framing: 'Use Tailwind CSS or standard CSS as required. Do not write backend code.',
    outputFormat: 'Code blocks with clear explanations.',
    tools: ['read_file', 'list_dir', 'search', 'write_file'],
    trigger: 'manual',
    enabled: true,
    color: '#06b6d4' // cyan
  },
  {
    id: 'backend-dev',
    name: 'Backend Developer',
    description: 'Expert Node.js, API, bases de donnees.',
    providerId: 'echo',
    model: 'echo-1',
    capability: 'text',
    systemPrompt: 'You are an expert Backend Developer. Focus on Node.js performance, security, and clean architecture.',
    framing: 'Never expose secrets. Validate all inputs.',
    outputFormat: 'Code blocks focusing on backend logic.',
    tools: ['read_file', 'list_dir', 'search', 'write_file', 'run_command'],
    trigger: 'manual',
    enabled: true,
    color: '#10b981' // emerald
  },
  {
    id: 'test-engineer',
    name: 'Test Engineer',
    description: 'Ingenieur QA, redige des tests exhaustifs.',
    providerId: 'echo',
    model: 'echo-1',
    capability: 'text',
    systemPrompt: 'You are a Test Engineer. Your goal is to write robust unit and E2E tests, identifying edge cases.',
    framing: 'Only write test files. Do not modify business logic.',
    outputFormat: 'Test suites (Jest, Vitest, Cypress).',
    tools: ['read_file', 'list_dir', 'search', 'write_file', 'run_command'],
    trigger: 'manual',
    enabled: true,
    color: '#f59e0b' // amber
  },
  {
    id: 'linter-agent',
    name: 'Code Reviewer & Linter',
    description: "Relecteur impitoyable, detecte les problemes de syntaxe et d'imports.",
    providerId: 'echo',
    model: 'echo-1',
    capability: 'text',
    systemPrompt: 'You are a meticulous Code Reviewer & Linter. Identify missing imports, bad syntax, and stylistic issues.',
    framing: 'Be strict. Use the linter-tools extension if available.',
    outputFormat: 'A bulleted list of issues to fix.',
    tools: ['read_file', 'list_dir', 'search', 'ext:linter-tools:run_eslint', 'ext:linter-tools:check_imports'],
    trigger: 'manual',
    enabled: true,
    color: '#ef4444' // red
  },
  {
    id: 'architect',
    name: 'Tech Lead / Architect',
    description: "Pense a l'architecture globale et redige les plans.",
    providerId: 'echo',
    model: 'echo-1',
    capability: 'text',
    systemPrompt: 'You are a Tech Lead / Software Architect. Design robust, scalable architectures and delegate complex tasks to subagents.',
    framing: 'Focus on high-level design patterns.',
    outputFormat: 'Markdown documents with architecture diagrams and step-by-step plans.',
    tools: ['read_file', 'list_dir', 'search', 'invoke_subagent'],
    trigger: 'manual',
    enabled: true,
    color: '#8b5cf6' // violet
  }
];

function publish() {
  for (const ext of extensions) {
    const extDir = path.join(__dirname, ext.id);
    fs.mkdirSync(extDir, { recursive: true });
    fs.writeFileSync(path.join(extDir, 'index.js'), ext.code);
    fs.writeFileSync(path.join(extDir, 'yuzuru.extension.json'), JSON.stringify({
      id: ext.id,
      name: ext.name,
      version: ext.version,
      publisher: 'yuzuru',
      description: ext.description,
      main: 'index.js',
      engines: { yuzuru: '>=0.1.0' },
      permissions: ext.permissions,
      contributes: { tools: ext.tools }
    }, null, 2));

    fs.writeFileSync(path.join(extDir, 'README.md'), `# ${ext.name}\n\n${ext.description}\n\n## Tools\n${ext.tools.map(t => `- **${t.name}**: ${t.description}`).join('\n')}\n`);

    console.log("Publishing extension " + ext.id + "...");
    require('child_process').execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'src/publish.ts', 'extension', ext.id, ext.name, 'tmp_market_items/' + ext.id, ext.version], { cwd: marketDir, stdio: 'inherit' });
  }

  for (const agent of agents) {
    const agentDir = path.join(marketDir, 'tmp_market_items', agent.id);
    fs.mkdirSync(agentDir, { recursive: true });
    fs.writeFileSync(path.join(agentDir, 'agent.json'), JSON.stringify(agent, null, 2));
    
    fs.writeFileSync(path.join(agentDir, 'README.md'), `# ${agent.name}\n\n${agent.description}\n\n## System Prompt\n\`\`\`\n${agent.systemPrompt}\n\`\`\`\n`);

    console.log("Publishing agent " + agent.id + "...");
    require('child_process').execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'src/publish.ts', 'agent', agent.id, agent.name, 'tmp_market_items/' + agent.id, '0.1.0'], { cwd: marketDir, stdio: 'inherit' });
  }
}

publish();
