// One level of undo, surfaced as a toast. Kept out of the store so the rule
// about which actions earn one can be tested without React.

// Actions that change money.
export const UNDOABLE = new Set([
  'BUY_IN', 'REMOVE_LAST_BUY_IN', 'REMOVE_SEAT', 'FINISH_GAME', 'SET_CASH_OUT',
  'CANCEL_GAME', 'DELETE_PLAYER', 'DELETE_GROUP', 'DELETE_HISTORY', 'EDIT_NIGHT',
])

// Wraps a plain reducer with the snapshot and the label the toast reads.
export function withUndo(reducer) {
  return function undoable(state, action) {
    if (action.type === 'UNDO') {
      return state.past ? { ...state.past, past: null, undoLabel: null } : state
    }
    const next = reducer(state, action)
    if (next === state) return state
    if (!UNDOABLE.has(action.type)) {
      return { ...next, past: state.past, undoLabel: state.undoLabel }
    }

    // An undoable action with no label has nothing to say. The one that
    // matters is a keystroke in a cash-out field, which fires SET_CASH_OUT per
    // digit: giving those a toast put one over the next two players' rows
    // every time the host typed, and it swallowed the taps aimed at them. A
    // field is its own undo — clear it and type again — so these pass quietly.
    // The snapshot goes with them: it is older than what is on screen now, and
    // restoring it would silently drop the stacks typed since.
    if (!action.label) return { ...next, past: null, undoLabel: null }

    const clean = { ...state }
    delete clean.past
    delete clean.undoLabel
    return { ...next, past: clean, undoLabel: action.label }
  }
}
