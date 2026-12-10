import { useStore } from '../store'
import { fmt, fmtSigned } from '../lib/money'
import { nets, potTotal } from '../lib/settle'
import { Avatar } from '../components/UI'

// The right panel on a landscape tablet. The left stays the surface the host
// operates; the right is what the rest of the table wants to look at.
//
// Every surface gets one. The panel's standing answer is "where does everyone
// stand", which is the question the room is always asking, and the surfaces
// that have something more immediate to say override it: during a live game it
// follows the phase, and on the ledger it carries the night history so the
// tablet can drop a segmented control instead of showing one list twice.
//
// It deliberately does not show tonight's win/loss during play. There isn't
// one - the pot is communal and nobody's net exists until they count down.

// Whether the panel has anything to say. The shell asks this before it reserves
// a column, so the two can never disagree and leave an empty 330px of felt.
// A roster is enough: with nobody saved there is nothing to rank, and that is
// the only state where the app falls back to one column.
export function hasSide(state) {
  return !!state.game || state.players.length > 0
}

export function TableSide({ surface, onOpenNight }) {
  const { state, player } = useStore()
  const game = state.game
  if (!hasSide(state)) return null

  // The game tab is the only one that tracks tonight. On the others a live
  // game's phase has no bearing on what is being read, and the lifetime
  // record is the honest companion to a roster, a report or a player.
  if (surface === 'game' && game) {
    if (game.phase === 'settle') return <Settling game={game} player={player} />
    if (game.phase === 'cashout') return <Counting game={game} player={player} />
    return <AllTime ids={game.seats.map((s) => s.playerId)} state={state} player={player} seated />
  }

  if (surface === 'ledger' && state.history.length > 0) {
    return <Nights history={state.history} player={player} onOpen={onOpenNight} />
  }

  return (
    <AllTime ids={state.players.map((p) => p.id)} state={state} player={player} seated={false} />
  )
}

// Lifetime standings for the given players: whoever is at the table tonight
// once a game is running, otherwise the whole roster. Known, real, and the
// thing worth arguing about between hands.
function AllTime({ ids, state, player, seated }) {
  const history = state.history
  const totals = {}
  for (const past of history) {
    for (const n of nets(past)) {
      const t = (totals[n.playerId] ??= { net: 0, nights: 0 })
      t.net += n.net
      t.nights += 1
    }
  }

  const rows = ids
    .map((id) => ({ id, ...(totals[id] ?? { net: 0, nights: 0 }) }))
    .sort((a, b) => b.net - a.net || b.nights - a.nights)

  return (
    <Panel
      title="All time"
      hint={
        seated
          ? `${history.length} night${history.length === 1 ? '' : 's'} on the books`
          : `${rows.length} in the roster`
      }
    >
      {rows.map((r) => (
        <div className="siderow" key={r.id}>
          <Avatar player={player(r.id)} size={26} />
          <div className="who">
            <div className="nm sm">{player(r.id).name}</div>
            <div className="meta">
              {r.nights === 0 ? 'First night' : `${r.nights} night${r.nights === 1 ? '' : 's'}`}
            </div>
          </div>
          <div className={`amt sm num ${r.nights === 0 ? 'flat' : r.net > 0 ? 'up' : r.net < 0 ? 'down' : 'flat'}`}>
            {r.nights === 0 ? '—' : fmtSigned(r.net)}
          </div>
        </div>
      ))}
    </Panel>
  )
}

// Beside the ledger. These rows stay tappable: the ledger is the only way into
// a night's recap, and moving the list into the panel must not take that away.
function Nights({ history, player, onOpen }) {
  return (
    <Panel
      title="Nights"
      hint={`${history.length} on the books`}
    >
      {history.map((game) => {
        const winner = nets(game).sort((a, b) => b.net - a.net)[0]
        return (
          <button className="siderow tap" key={game.id} onClick={() => onOpen(game)}>
            <div className="who">
              <div className="nm sm">
                {new Date(game.endedAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </div>
              <div className="meta num">
                {game.seats.length} players · {fmt(potTotal(game))}
              </div>
            </div>
            {winner && (
              <div className="amt sm num up">{player(winner.playerId).name}</div>
            )}
          </button>
        )
      })}
    </Panel>
  )
}

// Counting down: tonight's net appears as each stack is entered, and not before.
function Counting({ game, player }) {
  const rows = game.seats.map((seat) => {
    const inTotal = seat.buyIns.reduce((s, b) => s + b.amount, 0)
    return {
      id: seat.playerId,
      counted: seat.cashOut != null,
      net: seat.cashOut == null ? null : seat.cashOut - inTotal,
      inTotal,
    }
  })
  const done = rows.filter((r) => r.counted).length

  return (
    <Panel title="Tonight" hint={`${done} of ${rows.length} counted`}>
      {rows.map((r) => (
        <div className="siderow" key={r.id}>
          <Avatar player={player(r.id)} size={26} />
          <div className="who">
            <div className="nm sm">{player(r.id).name}</div>
            <div className="meta num">in {fmt(r.inTotal)}</div>
          </div>
          <div className={`amt sm num ${!r.counted ? 'flat' : r.net > 0 ? 'up' : r.net < 0 ? 'down' : 'flat'}`}>
            {r.counted ? fmtSigned(r.net) : '—'}
          </div>
        </div>
      ))}
    </Panel>
  )
}

function Settling({ game, player }) {
  const ranked = nets(game).sort((a, b) => b.net - a.net)
  return (
    <Panel title="Tonight" hint={`${game.payments.length} payment${game.payments.length === 1 ? '' : 's'}`}>
      {ranked.map((n) => (
        <div className="siderow" key={n.playerId}>
          <Avatar player={player(n.playerId)} size={26} />
          <div className="who">
            <div className="nm sm">{player(n.playerId).name}</div>
            <div className="meta num">in {fmt(n.buyIn)} · out {fmt(n.cashOut)}</div>
          </div>
          <div className={`amt sm num ${n.net > 0 ? 'up' : n.net < 0 ? 'down' : 'flat'}`}>
            {fmtSigned(n.net)}
          </div>
        </div>
      ))}
    </Panel>
  )
}

function Panel({ title, hint, children }) {
  return (
    <aside className="side" aria-label={title}>
      <div className="side-head">
        <div className="side-title">{title}</div>
        <div className="side-hint">{hint}</div>
      </div>
      <div className="side-list">{children}</div>
    </aside>
  )
}
