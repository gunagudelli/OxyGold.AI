# Backend issues found during Lucky Draw app testing

Environment: **staging** (`https://meta.oxyglobal.tech/api`). Observed 24 Dec 2026 while testing the OxyGold mobile app (Campaigns & Lucky Draw). The app's requests were not changed; these are server responses.

| # | Severity | Endpoint / area | What happens | Impact in app | App workaround |
|---|----------|-----------------|--------------|---------------|----------------|
| 1 | High | `GET /oxygold-api/campaigns/{campaignId}/my-purchases` | Returns **HTTP 500** for a signed-in customer (seen on several campaigns, e.g. "Silver Lucky Draw - Gift Test", "silver campaign offer Test2") | Customer cannot see which of their orders counted towards the campaign | Section is **hidden** when the request fails; it shows again by itself once the API returns 200 |
| 2 | High | `GET /product-service/all-different-gold-rates` | Returns **HTTP 503 Service Unavailable** (checked 24 Dec 2026) | Home "Live Prices" shows "Unavailable" | Card shows an "unavailable" line and keeps retrying |
| 3 | Medium | Lucky draws stuck in `FINALIZING` | Campaign **79 "silver campaign offer Test2"**, draw **54**: draw time 22 Dec 2026 01:25 IST, 5 verified participants, 1 configured winner. Still `FINALIZING`, **no winner published** (website shows "Elapsed 45h+"). "Silver Lucky Draw - Gift Test": draw 18 Dec 2026 4:23 pm, still `FINALIZING` with 0 participants and 2 configured winners | Customers wait on "Waiting for results" forever; a draw with 0 participants never closes | None (display only) |
| 4 | Question | `GET /oxygold-api/campaigns` and `/campaigns/{id}` with the guest `X-API-KEY` | Return **HTTP 401** (staging and live) | Logged-out users cannot preview campaigns | App asks guests to sign in first. **Please confirm this is intended.** If guests should see campaigns, these two endpoints need to accept the guest key |
| 5 | Low (data) | Campaign list, `filter=awaiting_results` | Two campaigns with the **same name** "silver campaign offer Test2": **#78** (4 verified participants) and **#79** (5 verified participants). Both have the same purchase window (21 Dec 2026, 12:55–1:20 pm) and the same draw time (22 Dec 2026, 1:25 pm IST); both are still `FINALIZING` | Confusing for customers (two identical cards) | None. They are genuinely separate campaigns (different IDs and participants), not an app duplicate. Please rename or clean up the test data |
| 6 | Low (data) | Campaign banners (`banners[0].url`) | Campaign **60 "Test"** (Live Draw tab) has an **agriculture / rice-and-wheat image** as its banner (`campaigns/60/f3bbc919-….png`, portrait 941×1672). It is stored under that campaign's own banner folder, so it comes from the campaign data, not the app | A farming image appears in a gold & silver lucky draw | App shows portrait banners in a compact layout. **Please replace the banner** (landscape 2:1, e.g. 1600×800, like the other campaigns) |
| 7 | Low (data) | Campaign banners | Campaigns **81** and **82** ("QA Test … Buy 5g Silver Win 5g Silver") have **no banner** (`banners: []`) | No campaign image | App shows a neutral "OXYGOLD.AI Lucky Draw" placeholder. Please upload banners |
| 8 | High (request) | `GET /oxygold-api/campaigns/{campaignId}/lucky-draws/{drawId}/results` → `winners[]` | Each winner has only `maskedWinnerName` (e.g. "T*** P****"). There is no public display name and no flag saying the campaign or winner allows the full name to be shown. | The winner popup can only show the masked name. | The app is ready: when a winner has `publicDisplayName` **and** `publicNameDisclosure: true`, the popup shows that name; otherwise it keeps the masked name. Backend decides disclosure (winner consent / campaign rule). Other participants stay masked. |

## Notes for the web team (frontend, not backend)

- The web storefront hub loads `GET /campaigns?page=0&size=20` **without a filter**. When 20 or more finished campaigns exist, the first page fills up with them and **active campaigns never appear** (the web currently shows only "Live Draw 5" and "Winners 15"). The app now requests each tab with its own filter (`active`, `awaiting_results`, `completed`, `upcoming`) and uses `totalElements` for the counts.

## How to reproduce (1–3)

1. Sign in on the app (staging) and open Campaigns → Awaiting Results → any campaign: the purchases request returns 500 (#1).
2. Open Home: Live Prices shows "Unavailable" (#2).
3. Open campaign 79 (draw 54) on the website: `?view=draw` shows "Draw in progress", elapsed time keeps growing, no winner published (#3).
