import { withUndo } from '../src/lib/undo.js'

let fail = 0
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`}`)
}

// A stand-in for the real reducer: it only has to return a new object when the
// action changes something, which is the contract withUndo relies on.
const base = (state, action) =>
  action.type === 'NOOP' ? state : { ...state, n: (state.n ?? 0) + 1 }
const run = withUndo(base)

const start = { n: 0, past: null, undoLabel: null }

// --- a labelled money action earns a toast and a snapshot ------------------

const bought = run(start, { type: 'BUY_IN', label: { text: 'Will', amount: '+$20' } })
check('a labelled buy-in sets the toast', bought.undoLabel, { text: 'Will', amount: '+$20' })
check('and keeps a snapshot to go back to', bought.past.n, 0)
check('the snapshot never nests its own history', 'past' in bought.past, false)

check('undo restores it', run(bought, { type: 'UNDO' }).n, 0)
check('undo clears the toast', run(bought, { type: 'UNDO' }).undoLabel, null)
check('undo with nothing to undo is a no-op', run(start, { type: 'UNDO' }), start)

// --- typing a stack must stay silent ---------------------------------------
//
// The cash-out screen fires SET_CASH_OUT on every keystroke. When those got a
// toast it appeared over the next two players' rows and swallowed taps aimed
// at them for four seconds — once per digit. A field is its own undo.

const typed = run(bought, { type: 'SET_CASH_OUT', playerId: 'a', amount: 2500 })
check('an unlabelled cash-out raises no toast', typed.undoLabel, null)
check('but it still applies', typed.n, 2)
// The old snapshot predates the stacks typed since, so offering it back would
// quietly discard them. It goes when the toast does.
check('and it drops the stale snapshot', typed.past, null)

const typedAgain = run(typed, { type: 'SET_CASH_OUT', playerId: 'a', amount: 2550 })
check('a second keystroke is just as quiet', typedAgain.undoLabel, null)
check('undo after typing does nothing', run(typed, { type: 'UNDO' }), typed)

// Cashing somebody out from the Game screen does carry a label, so that one
// keeps its undo — it is a single decision, not a digit.
const cashed = run(start, {
  type: 'SET_CASH_OUT', playerId: 'a', amount: 2500, leftEarly: true,
  label: { text: 'Will cashed out', amount: '+$5' },
})
check('a deliberate cash-out keeps its toast', cashed.undoLabel.text, 'Will cashed out')
check('and stays undoable', run(cashed, { type: 'UNDO' }).n, 0)

// --- everything else leaves the undo point where it is ---------------------

const navigated = run(bought, { type: 'SET_PHASE', phase: 'cashout' })
check('a non-money action keeps the toast up', navigated.undoLabel, bought.undoLabel)
check('and keeps the buy-in undoable', navigated.past.n, 0)

check('an action that changes nothing is returned untouched',
  run(bought, { type: 'NOOP' }), bought)

console.log(fail ? `\n${fail} failed` : '\nAll passed')
process.exit(fail ? 1 : 0)
