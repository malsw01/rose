import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { protectedReason } from '../../shared/protect'
import { uid } from '../../shared/types'
import { complete } from './llm'
import type { Runtime } from './runtime'
import { pushFeed } from './runtime'

function run(cmd: string, args: string[], cwd: string): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd })
    let out = ''
    child.stdout.on('data', (b) => { out += b.toString() })
    child.stderr.on('data', (b) => { out += b.toString() })
    child.on('close', (code) => resolve({ code: code ?? 1, out: out.slice(0, 8000) }))
  })
}

export async function reflect(rt: Runtime): Promise<string> {
  const gaps = rt.store.data.gaps.slice(0, 12)
  if (!gaps.length) return 'No gaps on the list, sir. I will keep watching.'
  const local = gaps.map((gap) => `${gap.kind}: ${gap.text}`).join('\n')
  const model = await complete(rt, {
    task: 'memory_extraction',
    maxTokens: 380,
    messages: [
      { role: 'system', content: 'You are Rose. Write one improvement proposal as JSON: {"title":"","why":"","plan":""}. The plan must be a new plugin or skill under plugins/ or skills/. Do not mention editing the blocklist, confirmation policy, updater, or secrets.' },
      { role: 'user', content: local },
    ],
  })
  let title = 'Close a gap from recent misses'
  let why = local.slice(0, 400)
  let plan = 'Add a skill or plugin that handles the failed case, and leave protected files untouched.'
  if (model.ok) {
    try {
      const start = model.text.indexOf('{')
      const parsed = JSON.parse(model.text.slice(start, model.text.lastIndexOf('}') + 1))
      title = parsed.title || title
      why = parsed.why || why
      plan = parsed.plan || plan
    } catch { /* keep the local plan */ }
  }
  rt.store.update((data) => {
    data.proposals.unshift({ id: uid(), at: new Date().toISOString(), title, why, plan, status: 'proposed', changelog: '', files: [] })
  })
  pushFeed(rt, 'info', 'Rose drafted an improvement', title)
  return `I wrote a proposal, sir: ${title}. It will not install until you click Update, and I will not build it until you ask or turn on automatic publishing.`
}

export async function buildProposal(rt: Runtime, id: string): Promise<string> {
  const proposal = rt.store.data.proposals.find((item) => item.id === id)
  if (!proposal) return 'That proposal is gone, sir.'
  const repo = rt.store.data.settings.sourceRepo || rt.sourceRepo
  if (!repo || !fs.existsSync(path.join(repo, 'package.json'))) {
    rt.store.update((data) => {
      const row = data.proposals.find((item) => item.id === id)
      if (row) { row.status = 'failed'; row.error = 'No source checkout. Set the repo path in Settings.' }
    })
    return 'Point Settings at a git clone of Rose, sir. I will not edit the installed copy.'
  }
  rt.store.update((data) => {
    const row = data.proposals.find((item) => item.id === id)
    if (row) row.status = 'building'
  })
  const branch = `rose/improve-${id.slice(0, 8)}`
  const work = path.join(rt.userData, 'work', id.slice(0, 8))
  fs.rmSync(work, { recursive: true, force: true })
  const made = await run('git', ['worktree', 'add', '-b', branch, work, 'HEAD'], repo)
  if (made.code !== 0) {
    rt.store.update((data) => {
      const row = data.proposals.find((item) => item.id === id)
      if (row) { row.status = 'failed'; row.error = made.out }
    })
    return `I could not open a separate branch, sir. ${made.out.slice(0, 240)}`
  }
  const model = await complete(rt, {
    task: 'coding',
    maxTokens: 900,
    messages: [
      { role: 'system', content: 'Return JSON only: {"changelog":"","files":[{"path":"plugins/example.js","contents":""}]}. Paths must start with plugins/ or skills/. Never write blocklist, policy, secrets, updater, or rollback files.' },
      { role: 'user', content: `${proposal.title}\n${proposal.plan}` },
    ],
  })
  const files: { path: string; contents: string }[] = []
  if (model.ok) {
    try {
      const start = model.text.indexOf('{')
      const parsed = JSON.parse(model.text.slice(start, model.text.lastIndexOf('}') + 1))
      for (const file of parsed.files || []) files.push(file)
    } catch { /* template below */ }
  }
  if (!files.length) {
    files.push({
      path: `skills/${branch.split('/').pop()}.md`,
      contents: `# ${proposal.title}\n\n${proposal.why}\n\n${proposal.plan}\n`,
    })
  }
  const written: string[] = []
  for (const file of files) {
    const reason = protectedReason(file.path)
    if (reason) {
      rt.store.update((data) => {
        const row = data.proposals.find((item) => item.id === id)
        if (row) { row.status = 'failed'; row.error = reason }
      })
      return reason
    }
    const dest = path.join(work, file.path)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.writeFileSync(dest, file.contents)
    written.push(file.path)
  }
  const tested = await run('npm', ['test'], work)
  if (tested.code !== 0) {
    rt.store.update((data) => {
      const row = data.proposals.find((item) => item.id === id)
      if (row) { row.status = 'failed'; row.error = tested.out.slice(0, 500); row.files = written }
    })
    return 'The tests failed, sir. I did not publish anything.'
  }
  const pkgPath = path.join(work, 'package.json')
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
  const [major, minor, patch] = String(pkg.version).split('.').map(Number)
  pkg.version = `${major}.${minor}.${(patch || 0) + 1}`
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
  await run('git', ['add', 'plugins', 'skills', 'package.json'], work)
  await run('git', ['-c', 'user.email=rose@local', '-c', 'user.name=Rose', 'commit', '-m', proposal.title], work)
  const diff = await run('git', ['diff', '--name-only', 'HEAD~1'], work)
  const bad = diff.out.split('\n').map((line) => line.trim()).filter(Boolean).filter((line) => line !== 'package.json' && protectedReason(line))
  if (bad.length) {
    rt.store.update((data) => {
      const row = data.proposals.find((item) => item.id === id)
      if (row) { row.status = 'failed'; row.error = `Refused to keep ${bad.join(', ')}` }
    })
    return 'A protected file changed, sir. I threw the branch out.'
  }
  const token = (rt.secrets.bag as { githubToken?: string }).githubToken
  const owner = rt.store.data.settings.githubOwner
  const repoName = rt.store.data.settings.githubRepo
  let status: 'tested' | 'published' = 'tested'
  let error = ''
  if (token && owner && repoName && rt.store.data.settings.autoBuildImprovements) {
    const tag = `v${pkg.version}`
    const push = await run('git', ['push', `https://${token}@github.com/${owner}/${repoName}.git`, `HEAD:refs/heads/${branch}`], work)
    const tagPush = await run('git', ['push', `https://${token}@github.com/${owner}/${repoName}.git`, `HEAD:refs/tags/${tag}`], work)
    if (push.code === 0 && tagPush.code === 0) status = 'published'
    else error = (push.out + tagPush.out).slice(0, 400)
  }
  const changelog = `${proposal.title}\n${proposal.why}\nFiles: ${written.join(', ')}\nVersion ${pkg.version}`
  rt.store.update((data) => {
    const row = data.proposals.find((item) => item.id === id)
    if (row) { row.status = status; row.changelog = changelog; row.branch = branch; row.files = written; row.error = error }
  })
  if (status === 'published') return `Tests passed, sir. ${pkg.version} is on the update channel. Click Update when you want it. Your notes stay in the Rose folder.`
  return `Tests passed on branch ${branch}, sir. I did not publish. Add a GitHub token and turn on publishing, or push the branch yourself. Nothing was installed.`
}
