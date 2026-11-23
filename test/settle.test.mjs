import {
  bankPayments,
  countedTotal,
  minimizePayments,
  nets,
  potTotal,
} from '../src/lib/settle.js'
import { fmt, fmtSigned, toCents, toInput } from '../src/lib/money.js'

const seat = (id, buyIns, cashOut) => ({
  playerId: id,
  buyIns: buyIns.map((a, i) => ({ id: `${id}${i}`, amount: a })),
  cashOut,
})

let fail = 0
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`}`)
}

// Buy-ins: 40 + 20 + 60 + 20 + 20 = $160. Cash-outs must match exactly.
const g = { seats: [
  seat('alec', [2000, 2000], 8000),
  seat('sam',  [2000], 0),
  seat('jo',   [2000, 2000, 2000], 3000),
  seat('kim',  [2000], 2000),
  seat('lee',  [2000], 3000),
]}

check('pot total', potTotal(g), 16000)
check('counted equals pot', countedTotal(g), potTotal(g))

const n = nets(g)
check('nets sum to zero', n.reduce((s, x) => s + x.net, 0), 0)
check('alec net +40', n.find(x => x.playerId === 'alec').net, 4000)
check('jo net -30', n.find(x => x.playerId === 'jo').net, -3000)
check('kim breaks even', n.find(x => x.playerId === 'kim').net, 0)

const pay = minimizePayments(n)
check('at most n-1 payments', pay.length <= g.seats.length - 1, true)
check('payments total the winnings', pay.reduce((s, p) => s + p.amount, 0), 5000)
check('break-even player is untouched', pay.some(p => p.from === 'kim' || p.to === 'kim'), false)
console.log('   ->', pay.map(p => `${p.from} pays ${p.to} ${fmt(p.amount)}`).join(', '))

const settled = {}
for (const p of pay) {
  settled[p.from] = (settled[p.from] || 0) - p.amount
  settled[p.to] = (settled[p.to] || 0) + p.amount
}
check('settlement exactly clears every net', n.every(x => (settled[x.playerId] || 0) === x.net), true)

// Two-player edge case.
const g2 = { seats: [seat('a', [2000], 3500), seat('b', [2000], 500)] }
check('heads up: one payment', minimizePayments(nets(g2)).length, 1)
check('heads up: correct amount', minimizePayments(nets(g2))[0].amount, 1500)

// Everyone flat: no payments at all.
const g3 = { seats: [seat('a', [2000], 2000), seat('b', [2000], 2000)] }
check('all flat: no payments', minimizePayments(nets(g3)).length, 0)

check('toCents 47.50', toCents('47.50'), 4750)
check('toCents $20', toCents('$20'), 2000)
check('toCents empty', toCents(''), 0)
check('toCents junk', toCents('abc'), 0)
check('toCents rounds to the cent', toCents('33.333'), 3333)
check('fmt whole', fmt(2000), '$20')
check('fmt cents', fmt(4750), '$47.50')
check('fmt groups thousands', fmt(123456), '$1,234.56')
check('fmt negative', fmt(-2000), '-$20')
check('fmtSigned up', fmtSigned(4000), '+$40')
check('fmtSigned down', fmtSigned(-3000), '-$30')
check('fmtSigned flat', fmtSigned(0), '$0')
// What a text field shows: never a trailing .00 the host has to backspace past.
check('toInput whole', toInput(2000), '20')
check('toInput cents', toInput(4750), '47.50')
check('toInput empty', toInput(null), '')

// A three-way split with cents: the settlement still has to clear exactly.
const g4 = { seats: [
  seat('a', [3333], 5000),
  seat('b', [3333], 2500),
  seat('c', [3334], 2500),
]}
const n4 = nets(g4)
check('odd cents: counted equals pot', countedTotal(g4), potTotal(g4))
const pay4 = minimizePayments(n4)
const cleared = {}
for (const p of pay4) {
  cleared[p.from] = (cleared[p.from] || 0) - p.amount
  cleared[p.to] = (cleared[p.to] || 0) + p.amount
}
check('odd cents: settlement clears every net', n4.every(x => (cleared[x.playerId] || 0) === x.net), true)

// --- the host banks it -------------------------------------------------------
//
// Everyone who lost pays the host, the host pays everyone who won. More
// transfers than the minimum, but all of them the host's, so one person chases
// the money and nobody else has to work out who to find.

// alec +$40, sam -$20, jo +$20, martin -$20, will -$20 (sums to zero)
const gb = { seats: [
  seat('alec', [2000, 2000], 8000),
  seat('sam', [2000], 0),
  seat('jo', [2000], 4000),
  seat('martin', [2000], 0),
  seat('will', [2000], 0),
]}
const nb = nets(gb)
check('the fixture balances', countedTotal(gb), potTotal(gb))

const bank = bankPayments(nb, 'alec')
check('one payment per player, minus the host', bank.length, 4)
check('every payment touches the host',
  bank.every((p) => p.from === 'alec' || p.to === 'alec'), true)
check('the host never pays themselves',
  bank.some((p) => p.from === p.to), false)

// Collections first: the host holds the money before handing any of it out.
check('money in before money out',
  bank.map((p) => (p.to === 'alec' ? 'in' : 'out')),
  ['in', 'in', 'in', 'out'])

// The whole point: it has to clear every net exactly, same as the minimised
// version, or someone is out of pocket.
const viaHost = {}
for (const p of bank) {
  viaHost[p.from] = (viaHost[p.from] || 0) - p.amount
  viaHost[p.to] = (viaHost[p.to] || 0) + p.amount
}
check('banking clears every net', nb.every((x) => (viaHost[x.playerId] || 0) === x.net), true)
check('and the host comes out at their own net', viaHost.alec, 4000)

// A host who lost still banks it — they collect from the other losers and
// cover every winner, and the difference that sticks to them is their own.
const bankLoser = bankPayments(nb, 'sam')
const asSam = {}
for (const p of bankLoser) {
  asSam[p.from] = (asSam[p.from] || 0) - p.amount
  asSam[p.to] = (asSam[p.to] || 0) + p.amount
}
check('a losing host still clears every net',
  nb.every((x) => (asSam[x.playerId] || 0) === x.net), true)
check('and is down their own loss', asSam.sam, -2000)

// Nobody owes nobody. A $0 net is not a payment of zero.
const gz = { seats: [seat('alec', [2000], 2000), seat('sam', [2000], 2000)] }
check('an even night moves nothing', bankPayments(nets(gz), 'alec'), [])

// Without a named host there is no bank to route through, and guessing one
// would put a stranger's name on every row. The caller falls back to minimising.
check('no host means no plan', bankPayments(nb, null), null)
check('a host who is not at the table means no plan', bankPayments(nb, 'ghost'), null)

console.log(fail ? `\n${fail} FAILED` : '\nAll passed')
process.exit(fail ? 1 : 0)
