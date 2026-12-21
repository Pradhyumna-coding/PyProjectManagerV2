import { useQuery } from '@tanstack/react-query'
import { fetchHealth } from '../../api/system'

interface StatusBarProps {
  left?: React.ReactNode
  right?: React.ReactNode
}

export function StatusBar({ left, right }: StatusBarProps) {
  const { isSuccess, isError } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    refetchInterval: 30_000,
    retry: 1,
  })

  return (
    <footer className="ide-statusbar">
      <div className="ide-statusbar-group">{left ?? <span>PyProjectManager</span>}</div>
      <div className="ide-statusbar-group">
        {right}
        <span
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          title={isSuccess ? 'Backend connected' : isError ? 'Backend unreachable' : 'Checking backend'}
        >
          <span className={`status-dot ${isSuccess ? 'ok' : isError ? 'err' : ''}`} />
          <span>{isSuccess ? 'API' : isError ? 'Offline' : '...'}</span>
        </span>
      </div>
    </footer>
  )
}
