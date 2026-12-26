# Lucky Draw – end-to-end test plan (mobile app)

Build: Expo dev build on the test phone, staging server. Nothing here is committed yet.

## Before you start
- Phone on Wi-Fi, app reloaded (latest bundle).
- One test campaign whose draw you can run from the admin panel, with at least **2 verified participants** (so the wheel has names).
- A second account (or the same account) that has qualified for that draw, to check the "You won" flow.

## A. Logged-out flow
| Step | Expected |
|------|----------|
| 1. Profile → Log out | Home shows the green Lucky Draw card with **"Sign in to join live gold & silver lucky draws"** and a **Sign in** button. No tabs. |
| 2. Tap the card | Login sheet opens. |
| 3. Close the sheet without logging in | Nothing else happens; still on Home. |
| 4. Tap again → log in with OTP | After login the app opens **Campaigns → Active** list automatically. |
| 5. Back to Home | Lucky Draw section shows tabs (Active / Live Draw / Winners / Upcoming) with counts. |
| 6. Logged out, open Campaigns from anywhere | "Sign in to view lucky draws" prompt, no tabs, no error. |

## B. Home Lucky Draw section (logged in)
| Check | Expected |
|-------|----------|
| Tabs | Only tabs that have campaigns; counts = server totals (e.g. Winners 15, not capped). Active selected first. |
| Active card | Green banner, blinking **Live now**, reward ("Win 1g Silver"), live countdown, gold **Join now** → campaign details. |
| Several cards | Swipe sideways; auto-slides every 4 s; dots follow. |
| Live Draw card | "Awaiting lucky draw · Purchase closed · Min Xg · N Winner"; strip "Waiting for admin to run draw — wheel opens automatically" with participant count. |
| Tap a Live Draw card | Bottom sheet "Waiting for the draw", prize + **entries** (must match website's verified participants, e.g. 5 for campaign 79). Carousel stops moving while the sheet is open. |
| Winners tab | Strip cycles "#1 Name won Prize" every 3 s; tap → campaign results. |
| My Entries / My Prizes | Open Rewards screen on the right tab. |

## C. Live draw – run the draw from admin
Do this twice: once with the phone on **Home → Live Draw tab**, once **inside the campaign page**.

| Step | Expected on Home | Expected on campaign page |
|------|------------------|---------------------------|
| Draw pending | Strip "Waiting for admin to run draw" | Green panel "Waiting for results", **Waiting for** time counting every second, participant chips sliding |
| Admin runs draw / publishes winner | Within ~4 s the sheet opens by itself: **12 s countdown → "Opening the wheel…" → wheel spins (~8 s) → "Winner verified" → winner card** (prize, entry #) | Within ~1.5 s the wheel spins **inside the panel** to the published winner, then the winners list appears |
| Not your win | Winner card closes itself after 4 s | Winners list shows the winner |
| Your win | Sheet stays open: **"Congratulations, you won!"** + **Claim prize now** → My Prizes | "View Winners" takes you to your prize |
| Re-open later | Old winners **do not** replay the spin | Same |

Also check: phone **Reduce motion** ON → no spinning, goes straight to the winner card.

## D. Campaign page
- Top button green: Shop Eligible Products / View Draw Details / View Winners.
- Buy & Enter on eligible products is green.
- "My purchases" is **hidden** while the server returns 500 (see BACKEND_ISSUES.md #1).

## What to send back if something is wrong
Screenshot + which step + campaign name. For the live draw, note the time you pressed "run draw" in admin and when the phone reacted.
