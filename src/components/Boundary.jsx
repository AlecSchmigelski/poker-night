import { Component } from 'react'

// Without this, any render error is a black screen with nothing to act on —
// which is indistinguishable from "the app didn't load". Persisted state is the
// most likely culprit, so the recovery offered is to clear it.
export class Boundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Pit Boss crashed:', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children

    // A shared link is somebody else's payload opening in a read-only view that
    // never touches saved data — so "clear your saved data" cannot be the fix,
    // and offering it here talked people into deleting a roster that was not
    // the problem. Worse, reloading kept the bad link in the address bar and
    // broke again, so the one thing it did reliably was lose the data. On this
    // route the way out is to leave the link, not to burn the phone down.
    const { shared } = this.props

    return (
      <div className="app">
        <header className="hdr">
          <div className="lamp" />
          <div className="left">
            <div className="title">{shared ? 'This link didn’t open' : 'Something broke'}</div>
            <div className="hint">
              {shared ? 'The shared table could not be read' : 'The app hit an error while drawing'}
            </div>
          </div>
        </header>
        <div className="scroll">
          <div className="empty" style={{ paddingTop: 40 }}>
            <div className="ring" />
            <h4>This is a bug, not something you did.</h4>
            <p>
              {shared
                ? 'Nothing on this phone is involved — the link itself is the problem, most likely cut short on the way into the chat. Ask the host to send a fresh one.'
                : 'Reloading usually clears it. If it keeps happening, the saved data on this phone is the likely cause — clearing it starts you fresh, and loses your roster and past games.'}
            </p>
          </div>
          <div className="linkbox" style={{ marginTop: 8 }}>
            {String(this.state.error?.message || this.state.error)}
          </div>
        </div>
        <div className="dock">
          <div className="dock-inner">
            {shared ? (
              // Drops the payload out of the address bar, so this opens the
              // app rather than reloading the same broken link.
              <button
                className="btn"
                onClick={() => {
                  window.location.href = window.location.pathname
                }}
              >
                Open Pit Boss
              </button>
            ) : (
              <>
                <button className="btn" onClick={() => window.location.reload()}>
                  Reload
                </button>
                <button
                  className="btn ghost danger"
                  style={{ marginTop: 8 }}
                  onClick={() => {
                    localStorage.removeItem('poker-night/v1')
                    window.location.reload()
                  }}
                >
                  Clear saved data and restart
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }
}
