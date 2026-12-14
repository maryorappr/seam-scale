import { readFile, appendFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export function releaseDecision({ version, branch, releaseExists }) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?$/.test(version))
    throw new Error(
      'Release version must be a semantic version such as 0.3.0 or 0.3.0-beta.1.',
    )
  return {
    tag: `v${version}`,
    version,
    prerelease: version.includes('-'),
    publish: branch === 'main' && !releaseExists,
  }
}

async function main() {
  const { version } = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
  )
  const repository = process.env.GITHUB_REPOSITORY
  const sha = process.env.GITHUB_SHA
  if (
    !/^[\w.-]+\/[\w.-]+$/.test(repository ?? '') ||
    !/^[a-f0-9]{40}$/.test(sha ?? '') ||
    !process.env.GH_TOKEN
  )
    throw new Error(
      'Release policy must run in the authenticated GitHub workflow.',
    )
  const headers = {
    Authorization: `Bearer ${process.env.GH_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  const request = (route) =>
    fetch(`https://api.github.com/repos/${repository}/${route}`, { headers })
  const initial = releaseDecision({
    version,
    branch: process.env.GITHUB_REF_NAME,
    releaseExists: false,
  })
  const response = await request(
    `releases/tags/${encodeURIComponent(initial.tag)}`,
  )
  if (![200, 404].includes(response.status))
    throw new Error(`Could not check existing release: HTTP ${response.status}`)
  const decision = releaseDecision({
    version,
    branch: process.env.GITHUB_REF_NAME,
    releaseExists: response.status === 200,
  })
  if (decision.publish) {
    const reference = await request(
      `git/ref/tags/${encodeURIComponent(decision.tag)}`,
    )
    if (reference.status !== 404) {
      if (!reference.ok)
        throw new Error(`Could not check release tag: HTTP ${reference.status}`)
      let object = (await reference.json()).object
      for (let depth = 0; object.type === 'tag' && depth < 5; depth++) {
        const tag = await request(`git/tags/${object.sha}`)
        if (!tag.ok) throw new Error('Could not resolve annotated release tag.')
        object = (await tag.json()).object
      }
      if (object.type !== 'commit' || object.sha !== sha)
        throw new Error(
          'The version tag already points to a different commit. Bump the package version; existing tags will not be moved.',
        )
    }
  }
  if (!process.env.GITHUB_OUTPUT)
    throw new Error('Missing workflow output file.')
  await appendFile(
    process.env.GITHUB_OUTPUT,
    Object.entries(decision)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n') + '\n',
  )
  console.log(
    decision.publish
      ? `New version ${decision.tag}: publish after the verified build.`
      : `No new release for ${decision.tag}.`,
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
