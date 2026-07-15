# Architecture

The Hollow Wick is a dependency-free browser game built with native ES modules. The runtime is split so gameplay rules can be executed and tested without Canvas, the DOM, Web Audio, or a browser.

## Runtime flow

```text
InputController ──snapshot──> GameSimulation ──events──> GameController
                                 │                          │
                                 │ state                    ├── UIController
                                 ▼                          ├── AudioEngine
                              Renderer                      └── StorageService
```

`GameController` owns the fixed-step loop and service lifecycle. `GameSimulation` is the authority for mutable game state. It receives immutable input snapshots, advances at 60 Hz, and emits plain events for presentation or persistence. Rendering is read-only.

## Module ownership

- `src/content/`: immutable themes, enemies, bosses, weapons, upgrades, and room layouts.
- `src/core/`: deterministic random numbers, math, collision, and floor generation.
- `src/state/`: factories for complete, valid player and game state.
- `src/game/`: simulation rules and the application controller.
- `src/render/`: Canvas drawing and sprite-atlas access.
- `src/services/`: input, assets, audio, settings, and versioned persistence.
- `src/ui/`: DOM screens, HUD, choices, and settings controls.
- `src/debug/`: the disabled-by-default diagnostic overlay.

## Determinism

Gameplay and visual effects use separate random streams. Only the gameplay stream is persisted. Rendering never consumes either stream or mutates state. Boss follow-up attacks are scheduled against simulation time, so pausing cannot allow wall-clock callbacks to change combat.

The floor generator creates a shortcut-free 12-room critical path and five required branches. New floors carry `generatorVersion: 2` in the v1 save envelope. Saves from the original monolithic runtime omit that field and are reconstructed with the legacy generator before their room progress is applied.

## Saves

The public browser keys remain:

- `hollow-wick-save-v1`
- `hollow-wick-settings-v1`

`StorageService` validates saves, maps original compact player fields to descriptive runtime fields, and serializes them back to the compatible v1 shape. Invalid saves are cleared safely; invalid settings fall back to defaults.

When extending saved state, add an optional field with a default and retain the current migration. Increase the top-level save version only for a genuinely incompatible wire format.

## Adding content

Weapons and upgrades use stable IDs. Add definitions to the relevant content registry and avoid branching on display names. Passive upgrade functions should modify only the supplied player. Enemy families belong in the simulation; visual appearance belongs in the renderer and atlas mapping.

Room layouts contain collision rectangles as `[x, y, width, height]`. Floor topology and room encounter geometry are intentionally separate.

## Debugging

Open the game with `?debug=1` to display FPS, seed, room ID, room title, entity counts, particle counts, and gameplay RNG state. Collision rectangles and entity hit circles are drawn over the game. The controller is also exposed as `window.hollowWick.controller` only in debug mode.

Reproduce procedural issues by recording the seed and floor shown in the overlay. Simulation tests should use an explicit seed and fixed input sequence.

## Testing

Run:

```sh
npm test
```

The suite uses Node's built-in test runner and has no package dependencies. It covers floor invariants, deterministic replay, collision, upgrades, weapons, scheduled boss actions, rendering purity, corrupt data, current saves, and original v1 migration.
