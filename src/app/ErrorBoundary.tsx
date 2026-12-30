import { Component } from 'react'
import type { ReactNode } from 'react'

export function Failure({ message, retry }: { message: string; retry: () => void }) {
  return <div className="surface board-error" role="alert"><h2>{message}</h2>
    <button className="primary" type="button" onClick={retry}>重新加载</button>
  </div>
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <Failure message="页面暂时无法显示" retry={() => location.reload()} />
      : this.props.children
  }
}
