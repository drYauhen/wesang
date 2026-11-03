# Something is wrong: the admin says so

Status: **done** (2026-11-03, Claude Code with Eugene; built the same day — how it works now: [admin.md](../admin.md) → Attention)

## The problem

The daily pass keeps asking (the stores, the HyperFollow pages) until what it waits for arrives. When it never arrives, the pass just goes on, and nobody notices. A release out for a week and still missing from a store it should be in is not "waiting" any more: something did not go through (DistroKid's review, a store's delivery), and Eugene should act. Such things must be caught and shown, not retried for a year.

## Decided

- **A bar "Attention" in the admin**, on every page, next to the publishing reminders but of its own tone: one line per problem (*Mr. Handyman: 7 days after the release, not on YouTube Music, Deezer*), a click opens the song; the song's page shows the same next to the store. The admin is enough for now (no push).
- The same list goes into `songs.json` (per song) and `song_status`, so an agent asked "what now?" sees it too.
- **⋯ → Known, do not show** on a problem (a store that will never get the song, and that is fine), with a confirm.
- **After the grace period** the pass asks less often (weekly instead of daily); when the store does turn up, the problem goes by itself.

## The start of the clock: the day the release was submitted

The release date in the DistroKid form is the day the form is filled in (ASAP, `_WeSang/docs/publishing/DistroKid.md`); the stores show that date, though the song reaches them days later — DistroKid's review (cover, audio, rights) and the delivery come after it. The clock starts **when the release left our hands: the day Eugene pressed submit**. A review held longer than the grace period is worth seeing too: DistroKid likely wants something.

- **The song package gets `release.submittedOn`** (YYYY-MM-DD): the agent preparing the DistroKid form writes it the same day; when the release is submitted without an agent, Eugene (or an agent after) writes it (workflow.md → A release submitted). A day off does not matter against a grace of days.
- **The app takes it by itself**: Load from the package, and the daily pass for a song that has no date yet (reads its package from Drive).
- No date in the package: the earliest release date a store reports (older songs). No date at all: no store warning, a quiet "release date unknown".

## The first rules

- Days after the submission > the grace period (Settings, default **5**) and an expected store missing: the HyperFollow page's set (Spotify, Apple Music, YouTube Music, Deezer, Amazon Music, iTunes) and the code check (Deezer, Apple).
- Days after the submission > the grace period and no HyperFollow page, or an unfinished one.
- A link page gone (HyperFollow / SoundCloud: the check already knows, nothing shows it across songs).

Each rule stands on its own; more come later.

## Our own numbers

**The day each store first had the song** is kept (the code check's stores and a HyperFollow page's store links). After a few releases there are our own delivery times per store, and the grace period can follow them, even per store.

## Steps

1. ✅ `release.submittedOn` in the package: schema, validator, contract, the blank `Song.json`; stored on the song (migration), taken by Load from the package and by the daily pass; `DistroKid.md` (library) and workflow.md.
2. ✅ First seen per store.
3. ✅ The rules (`@wesang/shared`), the Attention bar, Settings → grace period, `songs.json` / `song_status`.
4. ✅ Known, do not show; weekly asking after the grace period.
