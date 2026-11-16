import { emptySeat, openingSeats, paidSeat } from '../src/lib/seats.js'
import { inPlay, potTotal, stillIn } from '../src/lib/settle.js'

let fail = 0
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`}`)
}

const ids = ['a', 'b', 'c', 'd', 'e']
const AT = 1_700_000_000_000

// --- everyone buys in at once, which is how a home game starts -------------

const table = openingSeats(ids, 2000, AT)
check('every seat is dealt in', table.length, 5)
check('each paid exactly once', table.map((s) => s.buyIns.length), [1, 1, 1, 1, 1])
check('each for the buy-in', table.map((s) => s.buyIns[0].amount), [2000, 2000, 2000, 2000, 2000])
// One event, not five: the money changes hands around the table at once.
check('they share the one timestamp', new Set(table.map((s) => s.buyIns[0].at)).size, 1)
// Nobody is on credit at the start, so there is nothing to sign for. The Game
// screen keys the signature prompt off "has bought in before", which means
// this is also what makes the first rebuy of the night ask for one.
check('and nobody signed for it', table.map((s) => s.buyIns[0].signature), [null, null, null, null, null])
check('nobody has cashed out', table.map((s) => s.cashOut), [null, null, null, null, null])

const game = { id: 'g', startedAt: AT, phase: 'playing', defaultBuyIn: 2000, payments: [], seats: table }
check('the pot is the whole table', potTotal(game), 10000)
check('and all of it is in play', inPlay(game), 10000)
check('with everybody still in', stillIn(game).length, 5)

// Ids are per buy-in, not per seat, or an undo would take two people's money.
check('each buy-in has its own id', new Set(table.map((s) => s.buyIns[0].id)).size, 5)

// --- or they pay as they sit down ------------------------------------------

const owing = openingSeats(ids, null, AT)
check('nobody is in yet', owing.map((s) => s.buyIns.length), [0, 0, 0, 0, 0])
check('so the pot is empty', potTotal({ ...game, seats: owing }), 0)
// An amount of zero is not a buy-in either — it would log a payment of nothing
// and make the first real one ask for a signature.
check('a zero opening seats them owing', openingSeats(['a'], 0, AT)[0].buyIns.length, 0)

// --- the pieces on their own -----------------------------------------------

check('an empty seat owes everything', emptySeat('a'), { playerId: 'a', buyIns: [], cashOut: null })
check('a paid seat is in for the amount', paidSeat('a', 5000, AT).buyIns[0].amount, 5000)

// Somebody who turns up mid-game joins owing, whatever the table did at the
// start — the Add player sheet says as much.
check('a late arrival starts empty', emptySeat('f').buyIns, [])

console.log(fail ? `\n${fail} failed` : '\nAll passed')
process.exit(fail ? 1 : 0)
