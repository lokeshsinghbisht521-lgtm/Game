# Local 3D assets

Grab3D supplied the rigged man and woman in humans/ under CC0 1.0 Universal.
Both include AI-assisted meshes, skin and hair textures and walk/run clips.
See [the original dedication and disclosure](humans/LICENSE.txt).
We simplified the meshes, compressed base and normal maps to 1024 pixels,
removed unused material maps and added local costume, pose and effect code.

`anime-female-mage.glb` is the free-tier 3D Anime Female Mage by Dawn to Dusk Games.
The creator labels the work CC0 1.0 Universal; source and license:
https://dawn-to-dusk-games.itch.io/3d-anime-female-mage-character. It remains
bundled locally for reference but the current arena does not load it.

The local renderer bundles Three.js 0.187.0 under its MIT license at
`../vendor/three/LICENSE`. No runtime requests leave the app host.
