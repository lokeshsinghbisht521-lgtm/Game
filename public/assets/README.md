# Local 3D assets

Grab3D supplied the rigged man and woman in humans/ under CC0 1.0 Universal.
Both include AI-assisted meshes, skin and hair textures and walk/run clips.
See [the original dedication and disclosure](humans/LICENSE.txt).
We simplified the meshes, compressed base and normal maps to 1024 pixels,
removed unused material maps and added local costume, pose and effect code.

Each fighter uses a separate mesh reshaped from the Grab3D CC0 sources at
load time. The facial deformations, tapered locks, Terra torso, fitted clothing,
trim and energy effects are original project code. No image from the design
reference is embedded in the game. The two GLBs include all required textures.
The armour and hair share the original skin's joints through inverse bind
matrices, with independent skeletons and animation mixers per player.

`anime-female-mage.glb` is the free-tier 3D Anime Female Mage by Dawn to Dusk Games.
The creator labels the work CC0 1.0 Universal; source and license:
https://dawn-to-dusk-games.itch.io/3d-anime-female-mage-character. It remains
bundled locally for reference but the current arena does not load it.

The local renderer bundles Three.js 0.187.0 under its MIT license at
`../vendor/three/LICENSE`. No runtime requests leave the app host.

The title uses Cinzel by Natanael Gama, distributed locally under the [SIL Open Font License 1.1](fonts/OFL.txt). The star field, galaxies, tree silhouettes and elemental symbols are original procedural artwork.

The courtyard geometry and procedural textures (fir, granite, scarlet, slabs and summit WebP files) are original project artwork. No external stage assets are required.

The six portraits in portraits/ and the reference renders in `screenshots/fighters/` are local renders of the game fighters using the same licensed base meshes and project costumes described above.

Each fighter's hair (fitted scalp cap plus tapered strand meshes), beard, armour changes and elemental hand/trail effects are original project code built from the character blueprints. No new external assets were added for this pass; the effects use procedural canvas textures generated at load, and no image from any reference sheet is embedded.

Performance pass: the skinned bodies and heavy costume and hair meshes are simplified at load by a small vertex-cluster step in `../fighter-sculpt.js` (finer on the head), and the arena renderer picks a quality level from measured frame time. Each level lowers the pixel ratio cap, the shadow map size and refresh rate, the aura sprite count and the petal refresh rate. `?quality=0..5` forces a level and `?aura=off` removes the auras.

Client physics uses the single-threaded WebAssembly distribution of [jolt-physics 1.1.2](https://www.npmjs.com/package/jolt-physics/v/1.1.2), copyright Jorrit Rouwe, bundled in [vendor/jolt](../vendor/jolt/) under the [MIT license](../vendor/jolt/LICENSE).
