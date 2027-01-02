<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- The app is one client-only screen-state SPA (`src/App.tsx`) mounted at `/` inside `ClientOnly`; screens are tabs and overlays, not routes (the one extra route is `/reset-password`, the target of the reset email). Why: ported as-is from the Bolt source, and everything depends on the browser session.
- Data is read and written from the browser through the Lovable Cloud client under RLS; the only server function is @username sign-in (`src/lib/auth.functions.ts`), which resolves the email server-side so emails never reach the browser. Why: same as the source app.
- Uploaded videos go to Cloudinary (config and link helpers in `src/lib/cloudinary.ts`); Cloud storage holds only avatars and banners. Why: owner's choice for smooth playback.
- Every feed uses `SwipeFeed` + `VideoCard`, with sound state in `src/lib/sound.ts` and tap rules in `src/lib/taps.ts`. Why: one player behaviour everywhere.
- Styling keeps the source's raw Tailwind colour utilities instead of semantic tokens. Why: preserves the imported design.
- The feed reads all videos page by page (`src/lib/feed.ts`), never with a fixed row cap; later pages append after the videos already shown. Why: owner asked for a feed without a video limit.
- Sign-in screen texts live in `src/lib/i18n.ts` (five languages, choice saved in the browser) and legal documents in `src/lib/legal.ts` as plain blocks, never raw HTML. Why: owner supplied them in index.html; the rest of the app is still Russian-only.
- Live streams: video goes through VDO.Ninja iframes (links built in `src/lib/live.ts`; the broadcaster's link never changes during a stream — camera and microphone are switched by messages to the loaded iframe, which takes no pointer events); the database keeps only stream state. "Active" is decided by the server clock (`active_live_streams`, `ping_live_stream`), likes are written only through `increment_stream_likes` in batches, instant hearts and the viewer count use one shared realtime room per stream. Why: no media server of our own, and phone clocks and per-tap writes must not matter.
- The whole app code is the owner's "live-story-circle" archive, taken as-is as the main version; change its feed, camera or live behaviour only on request. Why: the owner chose this archive as the main version and asked for nothing to be added.
