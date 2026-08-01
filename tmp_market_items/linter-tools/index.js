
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
