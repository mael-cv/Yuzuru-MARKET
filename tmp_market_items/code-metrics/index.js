
exports.activate = (yuzuru) => {
  yuzuru.registerTool({
    name: 'analyze_complexity',
    description: 'Analyze cyclomatic complexity.',
    parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] }
  }, async (args) => {
    const content = await yuzuru.readFile(args.path);
    const lines = content.split('\n').length;
    const ifCount = (content.match(/if\s*\(/g) || []).length;
    return 'Lines: ' + lines + '\nCyclomatic complexity (approx): ' + (1 + ifCount);
  });
};
exports.deactivate = () => {};
