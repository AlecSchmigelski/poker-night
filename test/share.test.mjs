import {
  buildSnapshot,
  encodeSnapshot,
  decodeSnapshot,
  snapshotHandles,
  snapshotTotals,
} from '../src/lib/share.js'

let fail = 0
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (!ok) fail++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`}`)
}

const seat = (id, amounts, cashOut = null) => ({
  playerId: id,
  buyIns: amounts.map((a, i) => ({ id: `${id}${i}`, amount: a, at: 1, signature: [[[0, 0], [1, 1]]] })),
  cashOut,
})

const people = {
  // Leading/trailing space on the handle is what a real roster looks like after
  // someone types one on a phone.
  a: { name: 'Alec', color: '#D6473F', venmo: ' alec-s ', cashapp: 'alecs' },
  b: { name: 'Sam K.', color: '#4A7FD1', venmo: 'sam-k' },
  c: { name: 'Ana Sofía Ruiz-Hernández', color: '#3F9E62' },
}
const player = (id) => people[id]

const game = {
  defaultBuyIn: 2000,
  phase: 'playing',
  seats: [seat('a', [2000, 2000]), seat('b', [2000]), seat('c', [2000, 2000, 2000])],
  payments: [],
}

const snap = buildSnapshot(game, player)
check('pot survives the round trip', snapshotTotals(snap).pot, 12000) // 6 buy-ins at $20
check('buy-in counts carried', snap.p.map((r) => r[3]), [2, 1, 3])

const round = decodeSnapshot(encodeSnapshot(snap))
check('round trip is lossless', round, snap)
check('non-ASCII name survives', round.p[2][0], 'Ana Sofía Ruiz-Hernández')

// Signatures must never leave the host's phone.
const encoded = encodeSnapshot(snap)
check('no signature data in payload', JSON.stringify(snap).includes('signature'), false)
check('payload is link-sized', encoded.length < 1200, true)
console.log(`   -> ${encoded.length} chars for 3 players`)

// Settled game carries the payments.
const settled = {
  ...game,
  phase: 'settle',
  seats: [seat('a', [2000, 2000], 8000), seat('b', [2000], 0), seat('c', [2000, 2000, 2000], 2000)],
  payments: [{ from: 'b', to: 'a', amount: 2000 }, { from: 'c', to: 'a', amount: 2000 }],
}
const s2 = decodeSnapshot(encodeSnapshot(buildSnapshot(settled, player)))
check('payments carried as indices', s2.pay, [[1, 0, 2000], [2, 0, 2000]])
check('cash-outs carried', s2.p.map((r) => r[4]), [8000, 0, 2000])
check('counted total', snapshotTotals(s2).counted, 10000)
check('all counted flag', snapshotTotals(s2).allCounted, true)

// --- handles -----------------------------------------------------------------
//
// A viewer settles their own row from the link, so the page needs the handle of
// whoever is OWED. Nobody else's travels: a payer's handle can never be tapped,
// and this payload goes into a group chat.

check('only the people who are owed carry a handle', Object.keys(s2.h), ['0'])
check('the recipient handle is trimmed', s2.h['0'], ['alec-s', 'alecs'])
check('a payer handle never travels', JSON.stringify(s2).includes('sam-k'), false)
check('handles read back by seat index', snapshotHandles(s2, 0), {
  venmo: 'alec-s',
  cashapp: 'alecs',
})
check('a seat with no handle reads as nulls', snapshotHandles(s2, 2), {
  venmo: null,
  cashapp: null,
})

// A live game has no payments, so there is nothing to pay and no reason to
// publish anyone's handle.
check('a running game carries no handles', snap.h, undefined)

// Everyone owed is handle-less: the key is left off entirely rather than
// shipped empty, so the page can tell "no buttons" from "no data".
const noHandles = {
  ...settled,
  payments: [{ from: 'a', to: 'c', amount: 2000 }],
}
check('nobody owed with a handle means no key',
  buildSnapshot(noHandles, player).h, undefined)

// Backward compatibility is the whole reason handles are an optional key rather
// than a version bump: links sent before this existed are still in group chats.
const v1 = { v: 1, t: 1, b: 2000, ph: 'settle', p: [['Jo', '#fff', 2000, 1, 4000]], pay: [] }
check('a link with no handles still decodes', decodeSnapshot(encodeSnapshot(v1)) !== null, true)
check('and asks for a handle without throwing', snapshotHandles(v1, 0), {
  venmo: null,
  cashapp: null,
})

const withHandles = encodeSnapshot(buildSnapshot(settled, player))
check('handles keep the payload link-sized', withHandles.length < 1200, true)
console.log(`   -> ${withHandles.length} chars for 3 players + handles`)

// --- a link is somebody else's input ------------------------------------------
//
// The spectator screen renders whatever a link decodes to, and it is reached by
// tapping a URL from a group chat. A payload that does not describe a table has
// to be rejected HERE, because the screen that receives it cannot cope: a
// payment row pointing past the end of the table used to throw mid-render, and
// the error screen that caught it blamed the viewer's own saved data and
// offered to delete it. A mangled link could talk somebody into wiping a roster
// that had nothing to do with it.

const bad = (label, payload) =>
  check(label, decodeSnapshot(encodeSnapshot(payload)), null)

const ok = { v: 1, t: 1, b: 2000, ph: 'settle', p: [['A', '#fff', 2000, 1, 3000],
  ['B', '#fff', 2000, 1, 1000]], pay: [[1, 0, 1000]] }
check('a well-formed payload still decodes', decodeSnapshot(encodeSnapshot(ok)) !== null, true)

bad('payment index past the end of the table', { ...ok, pay: [[99, 0, 1000]] })
bad('negative payment index', { ...ok, pay: [[-1, 0, 1000]] })
bad('payment row is not a row', { ...ok, pay: [42] })
bad('pay is not a list', { ...ok, pay: 'nope' })
bad('a seat that is not a row', { ...ok, p: [{ name: 'x' }] })
bad('a seat that is null', { ...ok, p: [null], pay: [] })
bad('a name that is not text', { ...ok, p: [[{}, '#fff', 1, 1, 1]], pay: [] })
bad('an amount that is text', { ...ok, pay: [[1, 0, '1000']] })
bad('an amount that is null', { ...ok, pay: [[1, 0, null]] })
bad('a handle index with no seat', { ...ok, h: { 77: ['a', 'b'] } })
bad('handles that are not a map', { ...ok, h: [['a', 'b']] })
bad('a handle pair that is not a pair', { ...ok, h: { 0: 'notapair' } })
bad('a buy-in that is not a number', { ...ok, b: 'lots', pay: [] })

// 1e999 parses as Infinity, which formats as "NaN" all the way down the screen.
check('an infinite amount is rejected',
  decodeSnapshot(encodeSnapshot(JSON.parse(
    '{"v":1,"t":1,"b":2000,"ph":"settle","p":[["A","#fff",1,1,1]],"pay":[[0,0,1e999]]}'))),
  null)

// Mid-game links have no payments and no handles at all, and must keep working.
check('a running table with no payments still decodes',
  decodeSnapshot(encodeSnapshot(
    { v: 1, t: 1, b: 2000, ph: 'playing', p: [['A', '#fff', 2000, 1, null]] })) !== null,
  true)

// Garbage in, null out — never a crash on a mangled link.
check('rejects nonsense', decodeSnapshot('not-base64!!'), null)
check('rejects empty', decodeSnapshot(''), null)
check('rejects wrong version', decodeSnapshot(encodeSnapshot({ v: 99, p: [] })), null)

console.log(fail ? `\n${fail} FAILED` : '\nAll passed')
process.exit(fail ? 1 : 0)
