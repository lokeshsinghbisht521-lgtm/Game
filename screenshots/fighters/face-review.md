# Fighter face review

The front views and head crops use the in-game fighter loader and the same neutral pose and studio lighting for all six. The HUD and character select share the six refreshed portrait assets.

| Fighter | Comparison with the supplied sheet panel |
| --- | --- |
| Inferno | Individual brown coils and a trimmed beard follow the written direction. The panel has upswept orange flame hair. The coils form a rounder outline and the beard edge is more regular. |
| Frost | The pale face has a narrower jaw and a restrained expression. The panel has more prominent silver eyes, a softer chin and a longer diagonal fringe. |
| Volt | The black spikes have distinct tips and one corner of the mouth rises. The smile is subtle at portrait size. The spikes fan farther outward than the close crop on the panel. |
| Terra | The green locks hang clear of the eyes and the beard covers the cheeks and chin. The sheet has a higher tied-back crown, individual foliage accents and a more broken beard outline. |
| Zephyr | The raised strands give the silver hair volume above the forehead. The crown still looks angular, and the side strands hang straighter than the broad windswept sections on the panel. |
| Umbra | The face recedes inside the hood and both eyes catch a faint violet light. The sheet hides one eye more fully and its hood falls in softer, asymmetric folds. |

## Geometry

Triangle counts include the fighter's attached meshes before visibility culling, in the same pose on both revisions. They exclude the arena and repeat shadow draws.

| Fighter | Before | After |
| --- | ---: | ---: |
| Inferno | 33,771 | 36,622 |
| Frost | 35,360 | 34,285 |
| Volt | 32,392 | 31,410 |
| Terra | 44,732 | 41,975 |
| Zephyr | 48,366 | 47,865 |
| Umbra | 41,641 | 41,528 |

The Inferno–Terra pair totals 78,597 triangles against 78,503 before. The original joint lists, inverse bind matrices, skin weights and animation tracks were checked against both source rigs.
