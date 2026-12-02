export function phraseResult(tool: string, args: Record<string, unknown>, ok: boolean, detail: string): string {
  if (!ok) return detail ? `I couldn't do that, sir. ${detail}` : "I couldn't do that, sir."
  switch (tool) {
    case 'computer.openApp':
      return `Opening ${args.name}, sir.`
    case 'computer.openUrl':
      return args.url && String(args.url).includes('mail.google')
        ? 'Your webmail is open, sir. I will not send anything unless you confirm it.'
        : 'It\'s open in the Rose browser, sir.'
    case 'computer.search':
      return `Searching for “${args.query}”, sir.`
    case 'computer.type':
      return 'Typed, sir.'
    case 'computer.hotkey':
      return `Pressed ${args.keys}, sir.`
    case 'computer.click':
    case 'computer.move':
    case 'computer.drag':
    case 'computer.scroll':
      return 'Done, sir.'
    case 'computer.mkdir':
      return `Folder ready, sir. ${detail}`.trim()
    case 'computer.write':
      return `File written, sir. ${detail}`.trim()
    case 'computer.delete':
      return `Deleted, sir. ${detail}`.trim()
    case 'computer.run':
      return detail ? `Finished, sir.\n${detail}` : 'Finished, sir.'
    case 'computer.list':
    case 'computer.read':
    case 'computer.browserRead':
    case 'computer.see':
    case 'computer.screenshot':
      return detail
    case 'tasks.create':
      return `On the list, sir: ${args.title}.`
    case 'tasks.complete':
      return `Marked done, sir.`
    case 'memory.remember':
      return `I'll remember that, sir.`
    case 'goals.create':
      return `Goal saved, sir: ${args.title}.`
    case 'calendar.create':
      return detail || `It's on the calendar, sir.`
    case 'calendar.list':
    case 'calendar.free':
    case 'show_location':
      return `${detail || args.query} is on the globe, sir.`
    case 'show_panel':
      return `${args.id === 'board' ? 'The full board' : String(args.id)} is up, sir.`
    case 'hide_panel':
      return args.id ? `Closing ${args.id}, sir.` : 'Screen clear, sir. Just the core.'
    case 'system.stats':
    case 'tasks.list':
      return detail
    case 'email.draft':
      return `Draft saved, sir. I opened it in webmail and I have not pressed Send. Say “press send” when you want me to ask before sending.`
    case 'settings.location':
      return `Location set to ${args.label}, sir. I'll use it for the weather.`
    default:
      return detail || 'Done, sir.'
  }
}
