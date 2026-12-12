import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { canvasToBlob, renderStandingsCanvas } from '../lib/recap'
import { Sheet } from '../components/UI'
import { shareFile } from '../lib/device'

// The standings as one image, for the argument that runs between games. It is
// the recap card's sibling and deliberately shares its look: the same lamp,
// the same rows, so a group chat reads them as two views of one thing.
export function StandingsCard({ rows, title, meta, note, onClose }) {
  const { player } = useStore()
  const [url, setUrl] = useState(null)
  const [status, setStatus] = useState(null)

  useEffect(() => {
    const canvas = renderStandingsCanvas({ rows, title, meta, note, player })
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
  }, [rows, title, meta, note, player])

  const filename = `pit-boss-standings-${new Date().toISOString().slice(0, 10)}.png`

  const share = async () => {
    if (!url) return
    const blob = await fetch(url).then((r) => r.blob())
    const result = await shareFile(blob, filename, 'Standings')
    if (result === 'cancelled') setStatus('Share cancelled.')
    if (result === 'unsupported') setStatus('Sharing images is not supported here — use Save image.')
  }

  return (
    <Sheet
      title="The standings, in one card"
      hint="Drop it in the group chat."
      onClose={onClose}
    >
      {url ? (
        <img className="recap-card" src={url} alt={`Standings card for ${title}`} />
      ) : (
        <div className="empty"><div className="ring" /></div>
      )}

      {status && <div className="meta" style={{ marginTop: 12 }}>{status}</div>}

      <button className="btn" style={{ marginTop: 16 }} disabled={!url} onClick={share}>
        Share
      </button>
      <a className="btn ghost" href={url || undefined} download={filename} style={{ marginTop: 8 }}>
        Save image
      </a>
    </Sheet>
  )
}
