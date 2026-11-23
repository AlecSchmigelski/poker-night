import { createContext, useContext, useEffect, useMemo, useReducer } from 'react'
import { uid } from './lib/id'
import { EMPTY, sanitise } from './lib/persist'
import { bankPayments, minimizePayments, nets } from './lib/settle'
import { withUndo } from './lib/undo'
import { emptySeat, openingSeats } from './lib/seats'

const KEY = 'poker-night/v1'

// Clay chip denominations rather than a generic colour wheel. Assigned in
// roster order and permanent — this is how two players named Sam stay apart.
export const COLORS = [
  '#D6473F', '#4A7FD1', '#3F9E62', '#8A5FCB',
  '#D9BC4A', '#4FAEB8', '#DB6E9E', '#E8E0D2',
]

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? sanitise(JSON.parse(raw)) : EMPTY
  } catch {
    return EMPTY
  }
}

// The night's settlement, and the one place that decides its shape. The host
// banks it when the phone's owner is at the table; without that we fall back to
// the fewest possible transfers between players, because there is nobody to
// route through.
//
// `before` carries the cleared marks across a recompute: a debt that survives
// unchanged keeps its tick, and anything whose number moved comes back unpaid.
function settlement(game, hostId, before = []) {
  const list = nets(game)
  const plan = bankPayments(list, hostId) ?? minimizePayments(list)
  return plan.map((p) => ({
    ...p,
    id: uid(),
    paid: before.some(
      (o) => o.paid && o.from === p.from && o.to === p.to && o.amount === p.amount,
    ),
  }))
}

function reducer(state, action) {
  switch (action.type) {
    case 'ADD_PLAYER': {
      const player = {
        // The caller may pass an id so it can select the new player right away.
        id: action.id || uid(),
        name: action.name.trim(),
        color: COLORS[state.players.length % COLORS.length],
        venmo: '',
        cashapp: '',
      }
      return { ...state, players: [...state.players, player] }
    }

    case 'SET_ME': {
      const next = { ...state, meId: action.id }
      // The whole settlement runs through whoever is holding the phone, so
      // saying who that is re-routes the night. Picking again after a mis-tap
      // re-routes it back.
      if (state.game?.phase === 'settle') {
        next.game = {
          ...state.game,
          payments: settlement(state.game, action.id, state.game.payments),
        }
      }
      return next
    }

    case 'UPDATE_PLAYER':
      return {
        ...state,
        players: state.players.map((p) =>
          p.id === action.id ? { ...p, ...action.patch } : p,
        ),
      }

    case 'DELETE_PLAYER':
      return {
        ...state,
        meId: state.meId === action.id ? null : state.meId,
        players: state.players.filter((p) => p.id !== action.id),
        groups: state.groups.map((g) => ({
          ...g,
          playerIds: g.playerIds.filter((id) => id !== action.id),
        })),
        // An orphaned seat would show up as "Unknown" all night; drop it too.
        game: state.game
          ? { ...state.game, seats: state.game.seats.filter((s) => s.playerId !== action.id) }
          : null,
      }

    case 'SAVE_GROUP': {
      const exists = state.groups.some((g) => g.id === action.group.id)
      return {
        ...state,
        groups: exists
          ? state.groups.map((g) => (g.id === action.group.id ? action.group : g))
          : [...state.groups, { ...action.group, id: action.group.id || uid() }],
      }
    }

    case 'DELETE_GROUP':
      return { ...state, groups: state.groups.filter((g) => g.id !== action.id) }

    case 'START_GAME': {
      // Everyone buying in at once is how a home game actually starts, so it
      // is the default: openingBuyIn is the amount they are all in for.
      // Passing nothing seats them owing, for a table where people pay as
      // they sit down.
      const at = Date.now()
      return {
        ...state,
        game: {
          id: uid(),
          startedAt: at,
          defaultBuyIn: action.defaultBuyIn,
          phase: 'playing',
          seats: openingSeats(action.playerIds, action.openingBuyIn, at),
          payments: [],
        },
      }
    }

    case 'ADD_SEAT': {
      if (state.game.seats.some((s) => s.playerId === action.playerId)) return state
      return {
        ...state,
        game: { ...state.game, seats: [...state.game.seats, emptySeat(action.playerId)] },
      }
    }

    case 'REMOVE_SEAT':
      return {
        ...state,
        game: {
          ...state.game,
          seats: state.game.seats.filter((s) => s.playerId !== action.playerId),
        },
      }

    case 'BUY_IN':
      return {
        ...state,
        game: {
          ...state.game,
          seats: state.game.seats.map((s) =>
            s.playerId === action.playerId
              ? {
                  ...s,
                  buyIns: [
                    ...s.buyIns,
                    {
                      id: uid(),
                      amount: action.amount,
                      at: Date.now(),
                      signature: action.signature ?? null,
                    },
                  ],
                }
              : s,
          ),
        },
      }

    case 'REMOVE_LAST_BUY_IN':
      return {
        ...state,
        game: {
          ...state.game,
          seats: state.game.seats.map((s) =>
            s.playerId === action.playerId ? { ...s, buyIns: s.buyIns.slice(0, -1) } : s,
          ),
        },
      }

    case 'SET_CASH_OUT':
      return {
        ...state,
        game: {
          ...state.game,
          seats: state.game.seats.map((s) =>
            s.playerId === action.playerId
              ? {
                  ...s,
                  cashOut: action.amount,
                  // When they left, so the log can place it in sequence.
                  cashedOutAt: action.amount == null ? null : (s.cashedOutAt ?? Date.now()),
                  // Marks someone who left mid-game, so the end-of-night count
                  // shows their number as already settled rather than asking
                  // the host to count a stack that is no longer there.
                  leftEarly: action.amount == null ? false : (action.leftEarly ?? s.leftEarly ?? false),
                }
              : s,
          ),
        },
      }

    case 'SET_PHASE': {
      const game = { ...state.game, phase: action.phase }
      if (action.phase === 'settle') {
        // Stepping back to the stacks and forward again must not lose the ticks
        // the host has already made against debts that did not change.
        game.payments = settlement(game, state.meId, state.game.payments)
      }
      return { ...state, game }
    }

    case 'TOGGLE_PAID':
      return {
        ...state,
        game: {
          ...state.game,
          payments: state.game.payments.map((p) =>
            p.id === action.id ? { ...p, paid: !p.paid } : p,
          ),
        },
      }

    case 'FINISH_GAME':
      return {
        ...state,
        game: null,
        history: [{ ...state.game, endedAt: Date.now() }, ...state.history],
      }

    case 'CANCEL_GAME':
      return { ...state, game: null }

    // The bomb pot lives on the game because it is part of how tonight is being
    // played. It deliberately never touches seats, buy-ins, or the pot.
    case 'SET_BOMB_POT':
      return { ...state, game: { ...state.game, bombPot: action.bombPot } }

    case 'SET_CHIPS':
      return { ...state, chips: action.chips }

    case 'SET_BLINDS':
      return { ...state, blinds: action.blinds }

    // Debts outlive the night they came from, so paid state has to be editable
    // after a game is archived.
    case 'TOGGLE_HISTORY_PAID':
      return {
        ...state,
        history: state.history.map((g) =>
          g.id !== action.gameId
            ? g
            : {
                ...g,
                payments: g.payments.map((p) =>
                  p.id === action.paymentId ? { ...p, paid: !p.paid } : p,
                ),
              },
        ),
      }

    // Restoring a backup replaces everything at once.
    case 'REPLACE_STATE':
      return { ...sanitise(action.state) }

    // Correcting a saved night. Only cash-outs move: buy-ins carry signatures,
    // and changing the amount behind a signature would make the signature a
    // record of something that never happened.
    case 'EDIT_NIGHT': {
      const history = state.history.map((g) => {
        if (g.id !== action.gameId) return g
        const seats = g.seats.map((seat) =>
          action.cashOuts[seat.playerId] != null
            ? { ...seat, cashOut: action.cashOuts[seat.playerId] }
            : seat,
        )
        const edited = { ...g, seats, editedAt: Date.now() }
        // The stored settlement described the old numbers, so it is recomputed.
        // A cleared mark only survives where the identical debt survives.
        edited.payments = settlement(edited, state.meId, g.payments ?? [])
        return edited
      })
      return { ...state, history }
    }

    case 'DELETE_HISTORY':
      return { ...state, history: state.history.filter((g) => g.id !== action.id) }

    default:
      return state
  }
}

const undoable = withUndo(reducer)

const Ctx = createContext(null)

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(undoable, null, () => ({
    ...load(),
    past: null,
    undoLabel: null,
  }))

  useEffect(() => {
    const { past, undoLabel, ...persist } = state
    localStorage.setItem(KEY, JSON.stringify(persist))
  }, [state])

  const value = useMemo(() => {
    const byId = Object.fromEntries(state.players.map((p) => [p.id, p]))
    return { state, dispatch, player: (id) => byId[id] || { name: 'Unknown', color: '#666' } }
  }, [state])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
