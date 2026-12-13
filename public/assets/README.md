# Local 3D assets

The six fighters are **original procedural models** built in `../fighters.js` from
layered low-poly geometry, per-element materials, weapons and effects. They follow
the six supplied character references (silhouette, palette, armour, hair/helmet,
weapon, element) but are not the original meshes from those images.

`anime-female-mage.glb` is the free-tier 3D Anime Female Mage by Dawn to Dusk Games.
The creator labels the work CC0 1.0 Universal; source and license:
https://dawn-to-dusk-games.itch.io/3d-anime-female-mage-character. It remains
bundled locally for reference but the current arena does not load it.

The local renderer bundles Three.js 0.187.0 under its MIT license at
`../vendor/three/LICENSE`. No runtime requests leave the app host.
