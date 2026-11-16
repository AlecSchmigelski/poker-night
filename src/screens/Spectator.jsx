import { fmt, fmtSigned } from '../lib/money'
import { decodeSnapshot, snapshotHandles, snapshotTotals } from '../lib/share'
import { cashAppLink, venmoLink } from '../lib/payments'
import { Avatar, Empty } from '../components/UI'

const when = (t) =>
  new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

// The read-only view a shared link opens. It renders entirely from the payload
// in the URL — no store, no network, nothing to load.
export function Spectator({ encoded }) {
  const snap = decodeSnapshot(encoded)

  if (!snap) {
    return (
      <div className="app">
        <header className="hdr">
          <div className="lamp" />
          <div className="left">
            <div className="title">Pit Boss</div>
            <div className="hint">Shared table</div>
          </div>
        </header>
        <div className="scroll">
          <Empty ring title="This link didn't open.">
            It may have been truncated on the way into the chat. Ask the host to
            send a fresh one.
          </Empty>
        </div>
      </div>
    )
  }

  const { pot, allCounted } = snapshotTotals(snap)
  const settled = snap.ph === 'settle'
  const players = snap.p.map(([name, color, inCents, count, outCents]) => ({
    player: { name, color },
    inCents,
    count,
    outCents,
    net: outCents == null ? null : outCents - inCents,
  }))
  const ranked = settled && allCounted ? [...players].sort((a, b) => b.net - a.net) : players
  // Whether to explain the buttons at all. A link made before handles were
  // carried, or by a host who has saved none, shows the same rows it always did.
  const anyLinks = !!snap.pay?.some(([, to]) => {
    const { venmo, cashapp } = snapshotHandles(snap, to)
    return venmo || cashapp
  })

  return (
    <div className="app">
      <header className="hdr">
        <div className="lamp" />
        <div className="left">
          <div className="title">{settled ? 'The night' : 'Tonight'}</div>
          <div className="hint">{settled ? 'Final numbers' : `${fmt(snap.b)} buy-in`}</div>
        </div>
        <div className="right">
          <div className="potlabel">On the table</div>
          <div className="pot num">{fmt(pot)}</div>
        </div>
      </header>

      <div className="ribbon">
        <span className="dot" aria-hidden="true" />
        Read-only · as of {when(snap.t)}
      </div>

      <div className="scroll">
        {settled && snap.pay?.length > 0 && (
          <>
            <div className="sec"><span>Who pays who</span></div>
            {/* Every viewer of this link is a different person and the page
                cannot know which one, so unlike the app's own settle screen it
                never guesses. The direction is fixed by the row instead: a
                button always pays the person on the right, which is correct for
                whoever is meant to tap it. So each one is labelled with the
                name of the one person who should. */}
            {anyLinks && (
              <div className="meta" style={{ margin: '0 2px 12px', lineHeight: 1.6 }}>
                Find your name and pay from your own phone. The amount is filled in
                for you — nothing moves until you confirm it in your app.
              </div>
            )}
            {snap.pay.map(([from, to, amount], i) => {
              const payer = players[from].player.name
              const payee = players[to].player.name
              const { venmo, cashapp } = snapshotHandles(snap, to)
              const v = venmoLink(venmo, amount, 'Poker night')
              const c = cashAppLink(cashapp, amount)
              return (
                <div className="pay" key={i}>
                  <div className="line">
                    <Avatar player={players[from].player} size={30} />
                    <div className="names">
                      <b>{payer}</b> <em>pays</em> <b>{payee}</b>
                    </div>
                    <Avatar player={players[to].player} size={30} />
                    <div className="big num">{fmt(amount)}</div>
                  </div>
                  {/* Pay only. A request link acts as whoever opens it too, and
                      on a page the whole table can see that is a button for
                      billing someone else's debt to your own account. */}
                  {(v || c) && (
                    <>
                      {/* The name sits above the buttons rather than inside
                          them: it has to be said, but saying it twice wrapped
                          both labels onto two lines at phone width. */}
                      <div className="whoami">If you’re {payer}</div>
                      <div className="acts">
                        {v && (
                          <a className="act" href={v} target="_blank" rel="noreferrer">
                            Venmo
                          </a>
                        )}
                        {c && (
                          <a className="act" href={c} target="_blank" rel="noreferrer">
                            Cash App
                          </a>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </>
        )}

        <div className="sec">
          <span>{settled ? 'Results' : 'At the table'}</span>
          <span className="num">{players.length} players</span>
        </div>

        <div className="list">
          {ranked.map((row, i) => (
            <div className="row compact" key={i}>
              <Avatar player={row.player} size={30} />
              <div className="who">
                <div className="nm sm">{row.player.name}</div>
                <div className="meta num">
                  {row.outCents == null
                    ? row.count === 0
                      ? 'No buy-in yet'
                      : `${row.count} × ${fmt(snap.b)}`
                    : `in ${fmt(row.inCents)} · out ${fmt(row.outCents)}`}
                </div>
              </div>
              {row.net == null ? (
                <div className={`amt num${row.inCents === 0 ? ' zero' : ''}`}>{fmt(row.inCents)}</div>
              ) : (
                <div className={`amt num ${row.net > 0 ? 'up' : row.net < 0 ? 'down' : 'flat'}`}>
                  {fmtSigned(row.net)}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="spectator-foot">
          A snapshot the host shared, not a live feed.
          <br />
          Ask them to send a new link to see the current numbers.
        </div>
      </div>
    </div>
  )
}
