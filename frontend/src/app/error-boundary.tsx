import { Component, type ReactNode } from 'react'
import { Button } from '@/shared/components/ui/button'

export class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    /* No raw errors or user data in browser logs. */
  }
  render() {
    if (this.state.failed)
      return (
        <main className="fatal-state">
          <h1>Không gian học tạm gián đoạn.</h1>
          <p>Vui lòng tải lại trang để tiếp tục.</p>
          <Button onClick={() => window.location.reload()}>Tải lại trang</Button>
        </main>
      )
    return this.props.children
  }
}
