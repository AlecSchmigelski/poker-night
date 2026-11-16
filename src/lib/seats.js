import { uid } from './id.js'

// How a seat begins. Kept out of the store so the opening buy-in — the one
// nobody taps, because the whole table pays at once — can be tested.

export function emptySeat(playerId) {
  return { playerId, buyIns: [], cashOut: null }
}

// A seat that has already paid. The opening buy-in carries no signature:
// everyone is handing over money at the table, so nobody is on credit. Every
// seat shares one timestamp because it is one event, not n of them.
export function paidSeat(playerId, amount, at) {
  return { playerId, buyIns: [{ id: uid(), amount, at, signature: null }], cashOut: null }
}

// The seats a game starts with. openingBuyIn is what they are all in for;
// null seats them owing, for a table where people pay as they sit down.
export function openingSeats(playerIds, openingBuyIn, at) {
  return playerIds.map((id) => (openingBuyIn ? paidSeat(id, openingBuyIn, at) : emptySeat(id)))
}
