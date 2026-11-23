// Net position per seat: what they walked out with minus what they put in.
export function nets(game) {
  return game.seats.map((seat) => {
    const buyIn = seat.buyIns.reduce((sum, b) => sum + b.amount, 0)
    const cashOut = seat.cashOut ?? 0
    return { playerId: seat.playerId, buyIn, cashOut, net: cashOut - buyIn }
  })
}

export function potTotal(game) {
  return game.seats.reduce(
    (sum, seat) => sum + seat.buyIns.reduce((s, b) => s + b.amount, 0),
    0,
  )
}

export function countedTotal(game) {
  return game.seats.reduce((sum, seat) => sum + (seat.cashOut ?? 0), 0)
}

// Greedy largest-debtor-to-largest-creditor. Produces at most n-1 payments and
// in practice lands on the minimum for the shapes a home game actually hits.
export function minimizePayments(netList) {
  const debtors = netList
    .filter((n) => n.net < 0)
    .map((n) => ({ id: n.playerId, amount: -n.net }))
    .sort((a, b) => b.amount - a.amount)

  const creditors = netList
    .filter((n) => n.net > 0)
    .map((n) => ({ id: n.playerId, amount: n.net }))
    .sort((a, b) => b.amount - a.amount)

  const payments = []
  let i = 0
  let j = 0

  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount)
    if (amount > 0) {
      payments.push({ from: debtors[i].id, to: creditors[j].id, amount })
    }
    debtors[i].amount -= amount
    creditors[j].amount -= amount
    if (debtors[i].amount === 0) i += 1
    if (creditors[j].amount === 0) j += 1
  }

  return payments
}

// The host banks the night: everyone who lost pays them, and they pay everyone
// who won. That is more transfers than minimizePayments — one per player rather
// than the minimum — but every one of them is the host's, which is the point.
// One person chases the money and everybody else has exactly one thing to do,
// with somebody they already know, for a number they can check against their
// own stack.
//
// It balances at the host's own net without a special case: they collect every
// loss and cover every win, so what sticks to them is the difference, which is
// theirs. Their own row is skipped because they are the counterparty to all of
// it — a payment from the host to the host is not a thing.
//
// Returns null when nobody has said which seat is holding the phone, because
// there is no bank to route through and guessing one would put a stranger's
// name on every row.
export function bankPayments(netList, hostId) {
  if (!hostId || !netList.some((n) => n.playerId === hostId)) return null

  // Collections first. The host is better off holding the money before they
  // start handing it out, and this is the order they will work down the list.
  const collect = []
  const send = []
  for (const n of netList) {
    if (n.playerId === hostId || n.net === 0) continue
    if (n.net < 0) collect.push({ from: n.playerId, to: hostId, amount: -n.net })
    else send.push({ from: hostId, to: n.playerId, amount: n.net })
  }
  return [...collect, ...send]
}

// Chips physically still on the table: everything bought in, minus anything a
// player already walked out with. A seat with a cashOut during play is someone
// who left early — the settle maths needs no special case, because their number
// is already counted, but the host is counting a smaller pile.
export function inPlay(game) {
  return potTotal(game) - countedTotal(game)
}

export function stillIn(game) {
  return game.seats.filter((s) => s.cashOut == null)
}
