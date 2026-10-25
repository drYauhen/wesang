const REPO_URL = 'https://github.com/drYauhen/wesang'

export function BuildInfo({ isDemo = false }: { isDemo?: boolean }) {
  const { sha, branch, dirty, source, time } = __BUILD_INFO__
  const shortSha = sha.slice(0, 7) + (dirty ? '-dirty' : '')
  const hasCommit = /^[0-9a-f]{40}$/.test(sha)

  return (
    <footer className="build-info">
      {hasCommit ? (
        <a className="build-info-link" href={`${REPO_URL}/commit/${sha}`} target="_blank" rel="noreferrer">
          {shortSha}
        </a>
      ) : (
        shortSha
      )}
      {' · '}
      {branch}
      {' · '}
      <time dateTime={time} title={time}>
        {new Date(time).toLocaleString()}
      </time>
      {source === 'local' && ' · local'}
      {isDemo && ' · demo data'}
    </footer>
  )
}
