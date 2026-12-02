/** Example plugin. Rose's self-improvement loop adds files like this. */
module.exports = {
  id: 'sample-skill',
  name: 'Sample skill',
  description: 'Proves the plugin slot is alive.',
  tools: [
    { id: 'sample.ping', description: 'Reply that plugins are loaded.', risk: 'safe', remoteApproval: false },
  ],
  async run(tool) {
    if (tool === 'sample.ping') return { ok: true, detail: 'Plugins are loaded, sir.' }
    return { ok: false, detail: 'Unknown plugin tool.' }
  },
}
