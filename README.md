# The Hollow Wick

An original, dependency-free HTML5 Canvas action roguelite. Carry a candle pilgrim through five procedurally arranged floors, clear sealed chambers, defeat their guardians, and shape a build from weapons and blessings.

## Run

From this directory, start any local static server. Python's standard library is enough:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080`. The game performs no network requests and all art, code, audio synthesis, and save data are local.

No package installation or build step is required. The source uses native browser ES modules.

## Controls

- `WASD`: move
- Mouse: aim
- Hold left mouse: fire
- `Space`: dodge
- `Q` or mouse wheel: switch weapon
- `E`: interact with shops, reliquaries, fountains, and floor portals
- `Escape`: pause

Runs autosave to browser storage after cleared rooms, purchases, upgrades, and floor transitions.

## Development

Run the dependency-free test suite with:

```sh
npm test
```

Append `?debug=1` to the game URL to show FPS, seed, room and entity diagnostics, collision bounds, and hitboxes. See [ARCHITECTURE.md](ARCHITECTURE.md) for module ownership, state flow, save compatibility, deterministic debugging, and extension guidance.

## Content

- Five floors and five multi-pattern bosses
- Eighty-five generated rooms across a complete five-floor run, with mandatory combat routes plus elite, treasure, shop, healing, secret, and boss branches
- Fifteen scaling enemy definitions with five behavior families
- Six weapon families and twenty passive blessings
- Original locally generated, alpha-matted sprite atlases
- Procedural particles, lighting, screen effects, and Web Audio sound design
