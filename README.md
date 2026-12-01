# SWE482 – HCI prototypes

One site for all four flows (desktop, Arabic RTL, fake data).

| Route | Member | Flow |
|---|---|---|
| `/spl/calculator` | Abdulaziz | SPL price calculator |
| `/spl/business` | Mohammed | SPL business shipping |
| `/haraj/filters` | Abdullah | Haraj search filters |
| `/haraj/alerts` | Ahmed | Haraj search alerts |

## Run locally
```
npm install
npm run dev
```

## Deploy
**Vercel (recommended):** push this folder to a GitHub repo → vercel.com → Add New Project → import the repo → Deploy (Vite is detected automatically). `vercel.json` already handles page refreshes on sub-pages.


## Evaluation form

| Route | What |
|---|---|
| `/eval` | The study: 6 tasks (one or two per flow), SUS for each website, and for group members a heuristic review of the flows they pick. English, self-paced, progress kept in the browser. |
| `/eval/results` | Live results: task success, time, ease (SEQ), SUS scores, expert verdicts, heuristic ratings, problems found, comments. Every table exports to CSV. |

**How task success is measured.** Participants are never asked whether they finished. The prototype logs what they actually do (`src/eval/track.ts`), and each task checks the outcome when they leave the task page (`evaluate` in `src/eval/study.ts`):

| Task | Counts as done when… |
|---|---|
| 1. Send a box to Jeddah | A Riyadh → Jeddah parcel is created with Express (cheapest within 5 days), chargeable weight 7.2 kg (size entered), home pickup |
| 2. Sign up your store | The e-commerce signup is completed with cash on delivery and Salla |
| 3. Find the right cars | The results show exactly the 11 model-2025 Toyotas under 50,000 km |
| 4. Post your car | A 2014 Hilux ad is published with 560,000 km |
| 5. Get told about new cars | A saved-search alert for that search exists, set to daily |
| 6. Pause your alert | The alert still exists and is paused (not deleted) |

Time on task runs from first opening the prototype to the last action in it.

### One-time setup on Vercel (storage)
Answers are saved by `api/eval.ts` into a Redis store.
1. Vercel project → **Storage** → **Create** → **Upstash for Redis** (free plan) → connect it to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
2. Optional: **Settings → Environment Variables** → add `RESULTS_KEY` (a passcode for `/eval/results`). Without it, anyone with the link can read the results.
3. Redeploy.

Locally, `npm run dev` stores answers in `.eval-dev/sessions.json` instead, so no setup is needed to try it.

Before the real sessions, delete your test runs from the **Responses** table on `/eval/results`.
