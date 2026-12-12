import { useState } from 'react'
import { useStore } from '../store'
import { fmt, fmtSigned } from '../lib/money'
import { nets, potTotal } from '../lib/settle'
import { Avatar, Dock, Empty } from '../components/UI'
import { Backup } from './Backup'
import { StandingsCard } from './StandingsCard'

export function Ledger({ onOpen, onOpenPlayer, side }) {
  const { state, player } = useStore()
  const [view, setView] = useState('standings')
  const [groupId, setGroupId] = useState(null)
  // Beside the panel there is no toggle: standings stay here, where the rows
  // are full width and still open a player, and the nights sit in the panel.
  const showing = side ? 'standings' : view
  const [backup, setBackup] = useState(false)
  const [card, setCard] = useState(false)

  // Looked up each render rather than held in state, so deleting the selected
  // group over on the Players tab falls back to everyone instead of filtering
  // by something that no longer exists.
  const group = state.groups.find((g) => g.id === groupId) ?? null

  if (state.history.length === 0) {
    return (
      <>
        <div className="scroll">
          <Empty ring title="No games yet.">
            Finish a night and it lands here, with everyone's running total.
          </Empty>

          {/* Always reachable, including on a phone with nothing on it. This
              used to be hidden until the roster had someone in it, which got
              it exactly backwards: an empty app is the one that needs to
              restore, and a new phone is empty by definition. */}
          <div className="subrow">
            <button className="lnk" onClick={() => setBackup(true)}>
              {state.players.length > 0 ? 'Back up or restore' : 'Restore from a backup'}
            </button>
          </div>
        </div>
        <Dock>
          <div className="btn ghost" style={{ opacity: 0.6 }}>Start a game from the Game tab</div>
        </Dock>

        {backup && <Backup onClose={() => setBackup(false)} />}
      </>
    )
  }

  // Lifetime standing across every saved night.
  const totals = {}
  for (const game of state.history) {
    for (const n of nets(game)) {
      const t = (totals[n.playerId] ??= { net: 0, nights: 0, inTotal: 0 })
      t.net += n.net
      t.nights += 1
      t.inTotal += n.buyIn
    }
  }
  const standings = Object.entries(totals).sort((a, b) => b[1].net - a[1].net)

  // A group is a roster, not a tag on a night. Filtering therefore picks whose
  // rows appear and leaves the money alone: every row still carries that
  // player's whole record. Narrowing the nights as well would mean guessing
  // which night "belonged" to which group, and nothing in the data says.
  const members = group && new Set(group.playerIds)
  const shown = members ? standings.filter(([id]) => members.has(id)) : standings

  // The card is handed exactly what is on screen, filter included, so what you
  // send is what you were looking at.
  const oldest = state.history[state.history.length - 1]
  // Nights these players actually sat at, not the size of the book. Filtered to
  // four people, "9 nights" would have been the group's record by implication.
  const attended = members
    ? state.history.filter((g) => g.seats.some((s) => members.has(s.playerId))).length
    : state.history.length
  const cardProps = {
    rows: shown.map(([id, t]) => ({ playerId: id, ...t })),
    title: group ? group.name : 'All time',
    meta: [
      `${shown.length} player${shown.length === 1 ? '' : 's'}`,
      `${attended} night${attended === 1 ? '' : 's'}`,
      `since ${new Date(oldest.endedAt ?? oldest.startedAt).toLocaleDateString(undefined, {
        month: 'long', year: 'numeric',
      })}`,
    ].join(' · '),
    note: group ? 'Lifetime totals, not only nights this group played together.' : null,
  }

  return (
    <>
      <div className="scroll">
        {/* Rank numerals were what made this a podium. Sorted rows with signed
            money carry the same order without the ceremony. */}
        {!side && <div className="segwrap" role="tablist">
          {[['standings', 'Standings'], ['nights', 'Nights']].map(([id, label]) => (
            <button
              key={id}
              className="seg"
              role="tab"
              aria-selected={view === id}
              data-on={view === id}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </div>}

        {/* Groups already read as chips on the Players tab, so they read as
            chips here too. Only on standings: the nights list is the whole
            table's record and a roster has nothing to say about it. */}
        {state.groups.length > 0 && showing === 'standings' && (
          <>
            <div className="chips" style={{ marginBottom: 12 }}>
              <button
                className="chip sm"
                data-on={!group}
                aria-pressed={!group}
                onClick={() => setGroupId(null)}
              >
                Everyone
              </button>
              {state.groups.map((g) => (
                <button
                  key={g.id}
                  className="chip sm"
                  data-on={g.id === groupId}
                  aria-pressed={g.id === groupId}
                  onClick={() => setGroupId(g.id === groupId ? null : g.id)}
                >
                  {g.name} · {g.playerIds.length}
                </button>
              ))}
            </div>
            {group && shown.length > 0 && (
              <div className="meta" style={{ margin: '-4px 0 14px' }}>
                Each row is that player's whole record, not only the nights this
                group played together.
              </div>
            )}
          </>
        )}

        {showing === 'standings' ? (
          shown.length === 0 ? (
            <Empty title={group ? `Nobody in ${group.name} has played yet.` : 'No standings yet.'}>
              Seat them on a night and they turn up here.
            </Empty>
          ) : (
            <div className="list">
              {shown.map(([id, t]) => (
                <button key={id} className="row" onClick={() => onOpenPlayer(id)}>
                  <Avatar player={player(id)} size={30} />
                  <div className="who">
                    <div className="nm">{player(id).name}</div>
                    <div className="meta num">
                      {t.nights} night{t.nights === 1 ? '' : 's'} · {fmt(t.inTotal)} in
                    </div>
                  </div>
                  <div className={`amt num ${t.net > 0 ? 'up' : t.net < 0 ? 'down' : 'zero'}`}>
                    {fmtSigned(t.net)}
                  </div>
                  <span className="chev" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          )
        ) : (
          <div className="list">
            {state.history.map((game) => {
              const ranked = nets(game).sort((a, b) => b.net - a.net)
              const winner = ranked[0]
              return (
                <button key={game.id} className="row compact" onClick={() => onOpen(game)}>
                  <div className="who">
                    <div className="nm sm">
                      {new Date(game.endedAt).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </div>
                    <div className="meta num">
                      {game.seats.length} players · {fmt(potTotal(game))} pot
                      {game.editedAt && <span className="edited"> · edited</span>}
                    </div>
                  </div>
                  {winner && (
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 14, fontWeight: 580 }}>{player(winner.playerId).name}</div>
                      <div className={`amt num ${winner.net > 0 ? 'up' : 'flat'}`}
                        style={{ fontSize: 13.5, marginTop: 2 }}>
                        {fmtSigned(winner.net)}
                      </div>
                    </div>
                  )}
                  <span className="chev" aria-hidden="true">›</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Only on standings, and only when there is a row to put on it. The
            nights list already has its own card, one per night. */}
        {showing === 'standings' && shown.length > 0 && (
          <button className="ghostbtn" onClick={() => setCard(true)}>
            Share the standings
          </button>
        )}

        <div className="subrow">
          <button className="lnk" onClick={() => setBackup(true)}>Back up or restore</button>
        </div>
      </div>

      {backup && <Backup onClose={() => setBackup(false)} />}
      {card && <StandingsCard {...cardProps} onClose={() => setCard(false)} />}
    </>
  )
}
