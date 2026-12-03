# App Review notes

Paste the section below into **App Review Information → Notes** in App Store
Connect. The rest of this file is the reasoning behind it, for you, not them.

---

## Notes for the reviewer

Pit Boss is a scorekeeper for a private home poker game among friends — a
ledger, not a game. It is the paper notepad the host usually keeps, with the
arithmetic done for them.

**No gambling takes place in this app.** There is nothing to play. There are no
cards, no dealing, no betting, no random number generator, no odds, no chance
mechanic of any kind, and no prizes. The app cannot be used to gamble; it can
only record what people did at a physical table.

**No money moves through this app.** Pit Boss has no payment processing and no
wallet, and holds no funds at any point. Where a player has saved a Venmo
username or Cash App cashtag, the app can open those apps with the recipient
and amount pre-filled. The payment is reviewed and confirmed by the user inside
Venmo or Cash App, under that company's terms. Nothing is reported back, which
is why every payment in Pit Boss has a manual "Mark paid" toggle — the app
never knows whether a payment happened.

**No accounts and no server.** Everything is stored on the device. There is no
sign-in, nothing to provision, and no network request to make. The app works
fully offline — please feel free to test in airplane mode.

**How to try it:** no credentials needed. Add two or more players, set a
buy-in, and start a game. Tap `+` to add buy-ins, then "End the game", enter a
final stack for each player, and the settle-up screen shows who pays whom.

---

## Why these claims hold (internal reference, not for submission)

### Guideline 5.3 — Gaming, Gambling, and Lotteries

5.3 governs apps that *offer* gambling. Pit Boss offers no play of any kind, so
the licensing requirements in 5.3.4 do not attach: there is no wagering
surface to license. The closest comparable category is expense-splitting and
scorekeeping utilities, which is what this functionally is.

The risk is being mistaken for a gambling app on a glance at the name,
screenshots and icon. The notes above exist to close that gap before a reviewer
has to guess. Keep screenshots on the ledger and settle-up screens rather than
anything that reads as table action.

### Guideline 3.1.1 — In-App Purchase

No digital goods or services are sold, so IAP does not apply. The Venmo and
Cash App links settle a real-world debt between two people for a real-world
activity, which is person-to-person payment and explicitly outside IAP.

### Age rating

Answer the questionnaire deliberately rather than clicking through:

- **Simulated Gambling — None.** There is no simulated gambling because there
  is no gameplay to simulate. The app records results of play that happened
  elsewhere.
- **Contests — None.**

Expect a 17+ outcome to be unnecessary on these answers. If App Review pushes
back and asks for 17+, that is a cheap concession — take it rather than
arguing, as the rating does not restrict distribution meaningfully.

### Other submission facts

- **Category:** Utilities. (Not Games — there is no game.)
- **Export compliance:** declared in `Info.plist` via
  `ITSAppUsesNonExemptEncryption = false`. The app ships no cryptography and
  makes no network calls.
- **Privacy nutrition label:** "Data Not Collected" across the board. This is
  literally true — the app has no network code at all.
- **Privacy policy URL:** required. Host `docs/privacy-policy.md` publicly and
  enter the URL.
- **Device support:** the app is universal (`TARGETED_DEVICE_FAMILY = "1,2"`),
  so **iPad screenshots are mandatory** alongside iPhone. The iPad layout has
  been checked and renders correctly. If you would rather not maintain iPad
  screenshots, change the target to iPhone-only before the first submission —
  dropping iPad support after release is a far more disruptive change.
