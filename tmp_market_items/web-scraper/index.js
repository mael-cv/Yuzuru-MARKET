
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
