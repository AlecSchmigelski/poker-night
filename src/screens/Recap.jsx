import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { fmt } from '../lib/money'
import { canvasToBlob, duration, recapStats, renderRecapCanvas } from '../lib/recap'
import { buildSnapshot, encodeSnapshot } from '../lib/share'
import { Sheet } from '../components/UI'
import { copyText, shareFile } from '../lib/device'
import { BuyInLog } from './BuyInLog'

export function Recap({ game, onClose }) {
  const { player } = useStore()
  const [url, setUrl] = useState(null)
  const [status, setStatus] = useState(null)
  const [log, setLog] = useState(false)
  const s = recapStats(game, player)

  // The card is a PNG, so pay links cannot live inside it. The link travels as
  // text beside the image and everyone taps their own row there. Built once per
  // open so the page it points at matches the card being sent.
  const [payUrl] = useState(() => {
    if (game.phase === 'playing' || !game.payments?.length) return null
    // A localhost link opens on nobody else's phone. The share sheet warns
    // about this; here it would ride out silently attached to an image, so it
    // is left off instead.
    if (['localhost', '127.0.0.1'].includes(window.location.hostname)) return null
    const snap = buildSnapshot(game, player)
    // No handles saved for anyone who is owed means every row would be a dead
    // end, and a link with nothing to tap is worse than no link.
    if (!snap.h) return null
    return `${location.origin}${location.pathname}#g=${encodeSnapshot(snap)}`
  })

  useEffect(() => {
    const canvas = renderRecapCanvas(game, player)
    let live = true
    let objectUrl
    canvasToBlob(canvas).then((blob) => {
      if (!live || !blob) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    })
    return () => {
      live = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [game, player])

  const filename = `poker-night-${s.date.toISOString().slice(0, 10)}.png`

  // The share sheet is the good path on a phone; the download link below is
  // the fallback everywhere else.
  const share = async () => {
    if (!url) return
    const blob = await fetch(url).then((r) => r.blob())
    const result = await shareFile(
      blob,
      filename,
      'Poker night',
      payUrl ? `Who owes who, with pay links: ${payUrl}` : undefined,
    )
    if (result === 'cancelled') setStatus('Share cancelled.')
    if (result === 'unsupported') setStatus('Sharing images is not supported here — use Save image.')
  }

  return (
    <Sheet title="The night, in one card" hint="Drop it in the group chat." onClose={onClose}>
      {url ? (
        <img className="recap-card" src={url} alt="Recap card for the night" />
      ) : (
        <div className="empty"><div className="ring" /></div>
      )}

      <div className="stat-grid">
        <div className="stat">
          <div className="k">On the table</div>
          <div className="v num">{fmt(s.pot)}</div>
        </div>
        <div className="stat">
          <div className="k">Ran for</div>
          <div className="v num">{s.minutes ? duration(s.minutes) : '—'}</div>
        </div>
        <div className="stat">
          <div className="k">Took the night</div>
          <div className="v">{s.winner ? player(s.winner.playerId).name : '—'}</div>
        </div>
        <div className="stat">
          <div className="k">Most reloads</div>
          <div className="v">
            {s.mostRebuys ? `${player(s.mostRebuys.playerId).name} · ${s.mostRebuyCount}` : 'None'}
          </div>
        </div>
      </div>

      {payUrl && (
        <>
          <div className="sec" style={{ marginTop: 18 }}><span>Pay links</span></div>
          <div className="meta" style={{ lineHeight: 1.6 }}>
            This link goes out with the card. Everyone opens it, finds their own
            name and taps it to pay, with the amount already filled in. Only the
            people who are owed need a handle saved.
          </div>
          <div className="linkbox" style={{ marginTop: 10 }}>{payUrl}</div>
        </>
      )}

      {status && <div className="meta" style={{ marginTop: 12 }}>{status}</div>}

      <button className="btn" style={{ marginTop: 16 }} disabled={!url} onClick={share}>
        Share
      </button>
      <a className="btn ghost" href={url || undefined} download={filename} style={{ marginTop: 8 }}>
        Save image
      </a>
      {/* Some share targets drop the text when an image is attached, so the
          link stays reachable on its own. */}
      {payUrl && (
        <button
          className="btn ghost"
          onClick={async () =>
            setStatus((await copyText(payUrl)) ? 'Pay link copied.' : 'Could not copy the link.')
          }
        >
          Copy pay link
        </button>
      )}
      <button className="btn ghost" onClick={() => setLog(true)}>
        Buy-in log
      </button>

      {log && <BuyInLog game={game} onClose={() => setLog(false)} />}
    </Sheet>
  )
}
