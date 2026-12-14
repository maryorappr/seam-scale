import { test } from 'node:test'
import assert from 'node:assert/strict'
import { releaseDecision } from './release-policy.mjs'

test('a new version on main creates one release', () => {
  assert.deepEqual(
    releaseDecision({ version: '0.3.0', branch: 'main', releaseExists: false }),
    { tag: 'v0.3.0', version: '0.3.0', publish: true, prerelease: false },
  )
})
test('an existing version is never republished', () => {
  assert.equal(
    releaseDecision({ version: '0.3.0', branch: 'main', releaseExists: true })
      .publish,
    false,
  )
})
test('feature branches and pull-request refs do not publish', () => {
  for (const branch of ['feature/editor', '42/merge', 'develop'])
    assert.equal(
      releaseDecision({ version: '0.3.0', branch, releaseExists: false })
        .publish,
      false,
    )
})
test('beta versions produce prereleases', () => {
  assert.equal(
    releaseDecision({
      version: '0.4.0-beta.1',
      branch: 'main',
      releaseExists: false,
    }).prerelease,
    true,
  )
})
test('invalid versions are refused before being used in tags or shell arguments', () => {
  for (const version of [
    '',
    'latest',
    'v1.2.3',
    '1.2',
    '1.2.3;echo unsafe',
    '1.2.3\nmore',
  ])
    assert.throws(() =>
      releaseDecision({ version, branch: 'main', releaseExists: false }),
    )
})
