# Tapehost ad (Remotion + motion-film)

Product demo video driven by **[motion-film](https://github.com/arhen/motion-film)** conventions: `clock.json`, `vo/film/*.json`, `FilmShell`, and `anim.ts` (`useSec`, `prS`, easing).

## motion-film install (pnpm only)

```bash
# from monorepo root
pnpm install
pnpm --filter tapehost-ad sync:motion-film   # agent skills + build templates from dependency
pnpm --filter tapehost-ad sync:clock        # clock + VO timings from transcript + MP3
```

Dependency (git, not npm registry):

```bash
pnpm add motion-film@git+https://github.com/arhen/motion-film.git
```

**Skill files:** `apps/tapehost-ad/.agents/skills/motion-film*` (synced on `postinstall`).

**Runtime templates:** `apps/tapehost-ad/src/motion-film/` (synced from `motion-film-build`).

## Assets

- `voice/voiceover.mp3` — ElevenLabs narration source (copied to `public/voiceover.mp3` for Remotion)
- `transcript.md` — narration script
- `vo/script.json` — motion-film voice script (14 lines)
- `vo/film/V1.json` … `V14.json` — word timing per line (proportional; refine with `motion-film-voice` / ElevenLabs timestamps)
- `src/clock.json` — master clock (`vo[]` + `cues` scene ranges)

## Develop & render

```bash
pnpm --filter tapehost-ad dev
pnpm --filter tapehost-ad render:hq
```

**Output:** `apps/tapehost-ad/out/tapehost-ad.mp4`

## Layout

```
apps/tapehost-ad/
  .agents/skills/          # motion-film agent skills (from pnpm dependency)
  voice/voiceover.mp3
  transcript.md
  public/voiceover.mp3     # generated copy for studio (gitignored)
  vo/film/                 # motion-film word JSON per VO line
  vo/script.json
  scripts/
    sync-motion-film.mjs
    sync-motion-film-clock.mjs
  src/
    clock.json / clock.ts  # motion-film clock accessors (VO, wordAt, activeSceneAt)
    motion-film/           # FilmShell, anim.ts (from motion-film-build)
    TapehostAd.tsx         # FilmShell + audio
    TapehostFilmScene.tsx  # scene router using useSec + cues
    scenes/                # Tapehost UI mocks per cue
```