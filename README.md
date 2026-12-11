# GTI — San Indie

A small, stylized third-person city sandbox built with Three.js and Vite. This is an independent prototype, not a recreation of GTA: San Andreas.

## Run

```sh
npm install
npm run dev
```

Open the address printed by Vite in a desktop browser with WebGL enabled. Click **شروع بازی** to start. Mouse capture may require permission; if it is blocked, hold a mouse button and drag to look around.

## Controls

- **WASD**: walk or drive
- **Mouse**: look; left click shoots (hold for the SMG), right click punches
- **Shift**: sprint on foot
- **Space**: jump on foot / brake while driving
- **E**: enter or exit a nearby civilian car
- **1–4** or the on-screen weapon buttons: select a weapon; **F** returns to fists. You start with a pistol.

Follow the dotted route to the turquoise pickup marker, then reach the gold delivery marker before the timer runs out. Deliveries earn cash. Collect red and blue pickups to restore health and armor. Collisions damage your car; its condition and speed appear above the minimap. Attacking pedestrians or cars raises the wanted level; get away from police to lose it.

## Development

```sh
npm test
npm run build
```

`src/game/world.js` builds the city and handles its collision map; `src/game/actors.js` builds character and vehicle models; `src/main.js` owns game state, simulation, input and HUD. City geometry is instanced to reduce draw calls; the road texture in `public/textures/asphalt.jpg` was generated for this project. The game is intentionally lightweight and does not include a full story, advanced NPC AI, or detailed GTA-scale assets.
