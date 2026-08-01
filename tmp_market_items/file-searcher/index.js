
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
