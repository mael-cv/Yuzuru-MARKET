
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
      let md = '| ' + keys.join(' | ') + ' |\n| ' + keys.map(()=>'---').join(' | ') + ' |\n';
      for (const row of arr) {
        md += '| ' + keys.map(k => String(row[k])).join(' | ') + ' |\n';
      }
      return md;
    } catch (err) {
      return 'Error: ' + err.message;
    }
  });
};
exports.deactivate = () => {};
