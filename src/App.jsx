import { useEffect, useRef, useState } from 'react'
import { useStore } from './store'
import { useWide } from './lib/layout'
import { fmt } from './lib/money'
import { countedTotal, inPlay, potTotal } from './lib/settle'
import { Home } from './screens/Home'
import { NightReport } from './screens/NightReport'
import { PlayerDetail } from './screens/PlayerDetail'
import { TableSide, hasSide } from './screens/TableSide'
import { activityState, apply, reconcile, shouldShow } from './lib/liveActivity'
import { nightReport } from './lib/report'
import { NewGame } from './screens/NewGame'
import { Game } from './screens/Game'
import { CashOut } from './screens/CashOut'
import { Settle } from './screens/Settle'
import { Players } from './screens/Players'
import { Ledger } from './screens/Ledger'
import { Toast } from './components/Toast'
import { Icon } from './components/UI'

const TABS = [
  ['home', 'Home'],
  ['game', 'Game'],
  ['players', 'Players'],
  ['ledger', 'Ledger'],
]

export default function App() {
  const { state, player } = useStore()
  const [tab, setTab] = useState('home')
  // A finished night being read. 'latest' resolves to the game just saved.
  // Held by id, not as a snapshot: a night that gets corrected or deleted has
  // to be reflected here, and a captured object never changes.
  const [report, setReport] = useState(null)
  // A player being read. Remembers which tab it was opened from.
  const [person, setPerson] = useState(null)
  const game = state.game

  const reportGame =
    report === 'latest' ? state.history[0] : state.history.find((g) => g.id === report)
  const openNight = (game) => setReport(game.id)
  const openTab = (id) => {
    setReport(null)
    setPerson(null)
    setTab(id)
  }
  const openPlayer = (playerId) => setPerson({ playerId, from: tab === 'players' ? 'Players' : 'Ledger' })

  // In landscape the shell is two columns on every surface, drill-downs
  // included, so the frame never jumps as you move around. TableSide decides
  // what the second column says; the shell only decides that there is one.
  // The single exception is an app with nobody saved, where there is nothing
  // to put in it.
  const surface = person ? 'person' : reportGame ? 'report' : tab
  const withSide = useWide() && hasSide(state)

  // The header is the one persistent thing across the three game phases. The
  // content swaps underneath it; there is no page transition.
  let title = ['New game', 'Pick a buy-in and who is playing']
  let right = null
  let tone = null
  let body

  if (person) {
    // The player screen carries its own back nav, so the app header steps aside.
    title = null
    body = (
      <PlayerDetail
        playerId={person.playerId}
        from={person.from}
        onBack={() => setPerson(null)}
        onOpenNight={(game) => {
          setPerson(null)
          setReport(game.id)
        }}
      />
    )
  } else if (reportGame) {
    const r = nightReport(reportGame, player)
    title = [
      r.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
      `Biggest swing ${fmt(r.maxAbsNet)}`,
    ]
    right = ['On the table', fmt(r.pot)]
    body = <NightReport game={reportGame} onDeleted={() => setReport(null)} />
  } else if (tab === 'home') {
    title = ['Pit Boss', game ? 'A game is running' : homeHint(state)]
    body = <Home onGo={openTab} onOpenNight={openNight} side={withSide} />
  } else if (tab === 'players') {
    const missing = state.players.filter((p) => !p.venmo && !p.cashapp).length
    title = ['Players', missing ? 'Handles make settling one tap' : 'Roster and groups']
    body = <Players onOpenPlayer={openPlayer} />
  } else if (tab === 'ledger') {
    title = ['Ledger', ledgerHint(state.history)]
    body = <Ledger onOpen={openNight} onOpenPlayer={openPlayer} side={withSide} />
  } else if (!game) {
    body = <NewGame />
  } else if (game.phase === 'playing') {
    const gone = potTotal(game) - inPlay(game)
    title = [
      'Tonight',
      gone > 0
        ? `${fmt(potTotal(game))} bought in · ${fmt(gone)} cashed out`
        : `${fmt(game.defaultBuyIn)} buy-in · tap + to add chips`,
    ]
    right = ['On the table', fmt(inPlay(game))]
    body = <Game />
  } else if (game.phase === 'cashout') {
    const balanced =
      game.seats.every((s) => s.cashOut != null) && countedTotal(game) === potTotal(game)
    tone = balanced ? 'ok' : null
    title = ['Cash out', balanced ? 'Every stack accounted for' : 'Count every stack']
    right = ['On the table', fmt(potTotal(game))]
    body = <CashOut />
  } else {
    const banked =
      state.meId != null &&
      game.payments.length > 0 &&
      game.payments.every((p) => p.from === state.meId || p.to === state.meId)
    title = [
      'Settle up',
      !game.payments.length
        ? 'Nothing to move'
        : banked
          ? 'Everything through you'
          : 'Fewest possible payments',
    ]
    right = ['Payments', String(game.payments.length)]
    body = <Settle />
  }

  // The lock screen card follows the game, not any one screen, so it lives at
  // the shell. Keyed on the numbers it shows: a re-render that changes nothing
  // sends nothing. The duration is not in the key because the system draws that
  // clock itself from the start date.
  const shown = useRef(false)
  const live = shouldShow(game) ? activityState(game) : null
  useEffect(() => {
    const action = reconcile(game, shown.current)
    if (action === 'none') return
    shown.current = action !== 'end'
    apply(action, game)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live?.potCents, live?.boughtInCents, live?.players, live?.stillIn, live?.bombPotAt, game?.id, game?.phase])


  return (
    <div className={`app${withSide ? ' with-side' : ''}`}>
      <div className="main">
        {title && (
          <header className="hdr">
            <div className="lamp" data-tone={tone || undefined} />
            <div className="left">
              <div className="title">{title[0]}</div>
              <div className="hint">{title[1]}</div>
            </div>
            {right && (
              <div className="right">
                <div className="potlabel">{right[0]}</div>
                <div className={`pot num${reportGame ? ' report' : ''}`} data-tone={tone || undefined}>
                  {right[1]}
                </div>
              </div>
            )}
          </header>
        )}

        {body}

        <div className="dock">
          <Toast />
          {/* Screens portal their primary action here, above the tab bar. */}
          <div id="dock-slot" />
        </div>
      </div>

      {withSide && <TableSide surface={surface} onOpenNight={openNight} />}

      <nav className="tabs">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => openTab(id)}
          >
            <Icon name={id} />
            {label}
          </button>
        ))}
      </nav>

      <div id="sheet-slot" />
    </div>
  )
}


function homeHint(state) {
  if (state.history.length === 0) return 'Your table, start to finish'
  return `${state.history.length} night${state.history.length === 1 ? '' : 's'} on the books`
}

function ledgerHint(history) {
  if (!history.length) return 'Standings and past nights'
  const first = new Date(history[history.length - 1].endedAt)
  const month = first.toLocaleDateString(undefined, { month: 'long' })
  return `${history.length} night${history.length === 1 ? '' : 's'} since ${month}`
}
