# ELEMENTAL CLASH • command guide

## Arcade, record and variants

- **Arcade**: fight the other five warriors in a row. One round each and the CPU gets a little faster and reads guards from fight 4. A loss shows a continue screen: **CONTINUE** retries that fight, **GIVE UP** returns to the title. Progress shows as `FIGHT 2 OF 5` on the arcade select screen, in the fight status line and on the result card.
- **Record**: wins, losses, matches, best arcade streak, most used fighter and wins per fighter are saved in the browser under `ec:profile:v1`. The title **Record** button opens the stats screen.
- **Variant**: one colour and trim swap per fighter. Clear all five arcade fights with that fighter to unlock it. On the select screen press **V** or use the **VARIANT · V** button to switch colour and trim. Locked variants show `VARIANT LOCKED`.

Local P1, online and training share the first layout. On touch, use the numbered buttons and the direction pad. M or the Moves button opens the command card. Training opens it automatically.

| Action | P1 | Local P2 |
|---|---|---|
| Left punch, right punch, left kick, right kick | 1 (F), 2, 3, 4 (Q) | 7 (J), 8, 9, 0 (O) |
| Left, right | A, D | ←, → |
| Crouch (d) | S | ↓ |
| Sidestep left, right | W, E | ↑, period |
| Guard, jump, dash | H, Space, left Shift | I, Enter, L |
| Skill, ultimate | G, R | K, U |

- f is the direction toward the opponent. Tap three times within 15 ticks of each preceding tap. The run lasts up to 54 ticks. Attack on the last tap or during the run.
- WS is the 10-tick stand-up window after releasing down or completing a low. Hold down to remain crouched.
- Standing guard covers highs and mids. Crouch evades highs and unguarded crouch evades lows. Crouch guard blocks lows and is vulnerable to mids.
- SSL and SSR start a 13-tick step. Straight attacks miss on ticks 2–8. Press the attack during the step.
- Throws need 2.08 units of reach. Press the pair together or within two ticks of an unconnected opener. Press the break button on a fresh edge within 14 ticks after capture. Release damage occurs on tick 22. Jump or duck to avoid capture.
- Jab confirms into 2, 3 or 4. Hold guard after a blocked attack to cancel once, then release guard to rearm.
- Skills cost 18 energy with a 225-tick cooldown. Ultimate requires 100 energy. Skill range depends on projectile travel.
- Training offers a stationary dummy, normal CPU and hard CPU. Hard reacts to throws and attacks more often.

## Frame data

60 ticks per second. S/A/R = startup, active, recovery. HS/BS = hitstun, blockstun. Damage precedes armour, chip and awakening. KB and launch are initial velocities in world units per second. Cancel ticks are inclusive after hitstop. H = on hit, B = on block. Stop is hitstop on hit. Blockstop is two ticks.

## Inferno

| Input | Move | Level | S/A/R | Damage | HS/BS | KB | Launch | Reach | Stop | Cancel |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Jab | high | 2/4/10 | 13 | 22/13 | 3.3 | 0 | 2.32 | 3 | H0–7 B0–4 |
| 2 | Right punch | high | 5/4/14 | 16 | 21/10 | 5.61 | 0 | 2.44 | 3 | B0–4 |
| 3 | Left kick | mid | 6/4/16 | 14 | 19/9 | 5.17 | 0 | 2.84 | 3 | B0–4 |
| 4 | Right kick | mid | 11/5/26 | 24 | 28/16 | 8.6 | 5.2 | 2.78 | 6 | B0–4 |
| 1+3 | Throw 1 (break 1) | high | 6/3/22 | 21 | 26/0 | 6.71 | 3.6 | 2.08 | 5 | — |
| 2+4 | Throw 2 (break 2) | high | 6/3/22 | 22 | 27/0 | 6.93 | 3.6 | 2.08 | 5 | — |
| d+1 | Low punch | low | 4/3/14 | 8 | 13/6 | 3.85 | 0 | 2.15 | 3 | B0–4 |
| d+3 | Long low kick | low | 6/3/16 | 10 | 15/7 | 4.29 | 0 | 2.93 | 3 | B0–4 |
| d+4 | Low kick | low | 7/3/17 | 11 | 16/8 | 4.51 | 0 | 2.58 | 3 | B0–4 |
| WS1 | Rising punch | mid | 5/4/14 | 14 | 19/9 | 5.17 | 0 | 2.48 | 3 | B0–4 |
| WS2 | Rising launcher | mid | 9/4/15 | 20 | 25/12 | 6.49 | 4.7 | 2.48 | 5 | B0–4 |
| WS3 | Rising kick | mid | 7/4/16 | 17 | 22/11 | 5.83 | 0 | 2.85 | 3 | B0–4 |
| WS4 | Fast rising kick | mid | 3/4/17 | 13 | 18/9 | 4.95 | 0 | 2.85 | 3 | B0–4 |
| f,f,f+2 | Running punch | mid | 7/5/19 | 17 | 22/11 | 5.83 | 0 | 3.16 | 3 | B0–4 |
| f,f,f+3 | Running kick | mid | 8/5/20 | 19 | 24/12 | 6.27 | 0 | 3.16 | 5 | B0–4 |
| f,f,f+4 | Running heavy kick | mid | 9/5/21 | 21 | 26/13 | 6.71 | 5 | 3.16 | 5 | B0–4 |
| SSL+1 | Left punch | high | 4/4/13 | 14 | 19/9 | 5.17 | 0 | 2.49 | 3 | B0–4 |
| SSL+2 | Right punch | mid | 5/4/14 | 15 | 20/10 | 5.39 | 0 | 2.49 | 3 | B0–4 |
| SSL+3 | Left kick | mid | 6/4/15 | 16 | 21/10 | 5.61 | 0 | 2.9 | 3 | B0–4 |
| SSL+4 | Right kick | mid | 7/4/16 | 17 | 22/11 | 5.83 | 0 | 2.9 | 3 | B0–4 |
| SSR+1 | Left punch | high | 4/4/13 | 14 | 19/9 | 5.17 | 0 | 2.49 | 3 | B0–4 |
| SSR+2 | Right punch | mid | 5/4/14 | 15 | 20/10 | 5.39 | 0 | 2.49 | 3 | B0–4 |
| SSR+3 | Left kick | mid | 6/4/15 | 16 | 21/10 | 5.61 | 0 | 2.9 | 3 | B0–4 |
| SSR+4 | Right kick | mid | 7/4/16 | 17 | 22/11 | 5.83 | 0 | 2.9 | 3 | B0–4 |
| G | Elemental skill | mid | 2/1/24 | 22 | 19/12 | 5 | 0 | Bolt | 4 | — |
| R | Ultimate | mid | 2/7/34 | 30 | 32/20 | 10 | 6 | 4.2 | 7 | — |

## Frost

| Input | Move | Level | S/A/R | Damage | HS/BS | KB | Launch | Reach | Stop | Cancel |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Jab | high | 4/4/10 | 11 | 22/13 | 3.3 | 0 | 2.32 | 3 | H0–7 B0–4 |
| 2 | Right punch | high | 7/4/14 | 14 | 23/10 | 5.31 | 0 | 2.44 | 3 | B0–4 |
| 3 | Left kick | mid | 8/4/16 | 12 | 21/9 | 4.87 | 0 | 2.84 | 3 | B0–4 |
| 4 | Right kick | mid | 12/5/26 | 20 | 28/16 | 8.6 | 5.2 | 2.78 | 6 | B0–4 |
| 1+3 | Throw 1 (break 1) | high | 8/3/22 | 19 | 28/0 | 6.41 | 3.6 | 2.08 | 5 | — |
| 2+4 | Throw 2 (break 2) | high | 8/3/22 | 20 | 29/0 | 6.63 | 3.6 | 2.08 | 5 | — |
| d+1 | Low punch | low | 6/3/14 | 6 | 15/6 | 3.55 | 0 | 2.15 | 3 | B0–4 |
| d+3 | Long low kick | low | 8/3/16 | 8 | 17/7 | 3.99 | 0 | 2.93 | 3 | B0–4 |
| d+4 | Low kick | low | 9/3/17 | 9 | 18/8 | 4.21 | 0 | 2.58 | 3 | B0–4 |
| WS1 | Rising punch | mid | 7/4/14 | 12 | 21/9 | 4.87 | 0 | 2.48 | 3 | B0–4 |
| WS2 | Rising launcher | mid | 11/4/15 | 18 | 27/12 | 6.19 | 4.7 | 2.48 | 5 | B0–4 |
| WS3 | Rising kick | mid | 9/4/16 | 15 | 24/11 | 5.53 | 0 | 2.85 | 3 | B0–4 |
| WS4 | Fast rising kick | mid | 5/4/17 | 11 | 20/9 | 4.65 | 0 | 2.85 | 3 | B0–4 |
| f,f,f+2 | Running punch | mid | 9/5/19 | 15 | 24/11 | 5.53 | 0 | 3.16 | 3 | B0–4 |
| f,f,f+3 | Running kick | mid | 10/5/20 | 17 | 26/12 | 5.97 | 0 | 3.16 | 5 | B0–4 |
| f,f,f+4 | Running heavy kick | mid | 11/5/21 | 19 | 28/13 | 6.41 | 5 | 3.16 | 5 | B0–4 |
| SSL+1 | Left punch | high | 6/4/13 | 12 | 21/9 | 4.87 | 0 | 2.49 | 3 | B0–4 |
| SSL+2 | Right punch | mid | 7/4/14 | 13 | 22/10 | 5.09 | 0 | 2.49 | 3 | B0–4 |
| SSL+3 | Left kick | mid | 8/4/15 | 14 | 23/10 | 5.31 | 0 | 2.9 | 3 | B0–4 |
| SSL+4 | Right kick | mid | 9/4/16 | 15 | 24/11 | 5.53 | 0 | 2.9 | 3 | B0–4 |
| SSR+1 | Left punch | high | 6/4/13 | 12 | 21/9 | 4.87 | 0 | 2.49 | 3 | B0–4 |
| SSR+2 | Right punch | mid | 7/4/14 | 13 | 22/10 | 5.09 | 0 | 2.49 | 3 | B0–4 |
| SSR+3 | Left kick | mid | 8/4/15 | 14 | 23/10 | 5.31 | 0 | 2.9 | 3 | B0–4 |
| SSR+4 | Right kick | mid | 9/4/16 | 15 | 24/11 | 5.53 | 0 | 2.9 | 3 | B0–4 |
| G | Elemental skill | mid | 7/1/24 | 18 | 19/12 | 5 | 0 | Bolt | 4 | — |
| R | Ultimate | mid | 10/7/34 | 30 | 32/20 | 10 | 6 | 4.2 | 7 | — |

## Volt

| Input | Move | Level | S/A/R | Damage | HS/BS | KB | Launch | Reach | Stop | Cancel |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Jab | high | 3/4/10 | 12 | 22/13 | 3.3 | 0 | 2.32 | 3 | H0–7 B0–4 |
| 2 | Right punch | high | 6/4/14 | 15 | 22/10 | 5.46 | 0 | 2.44 | 3 | B0–4 |
| 3 | Left kick | mid | 7/4/16 | 13 | 20/9 | 5.02 | 0 | 2.84 | 3 | B0–4 |
| 4 | Right kick | mid | 9/5/26 | 22 | 28/16 | 8.6 | 5.2 | 2.78 | 6 | B0–4 |
| 1+3 | Throw 1 (break 1) | high | 7/3/22 | 20 | 27/0 | 6.56 | 3.6 | 2.08 | 5 | — |
| 2+4 | Throw 2 (break 2) | high | 7/3/22 | 21 | 28/0 | 6.78 | 3.6 | 2.08 | 5 | — |
| d+1 | Low punch | low | 5/3/14 | 7 | 14/6 | 3.7 | 0 | 2.15 | 3 | B0–4 |
| d+3 | Long low kick | low | 7/3/16 | 9 | 16/7 | 4.14 | 0 | 2.93 | 3 | B0–4 |
| d+4 | Low kick | low | 8/3/17 | 10 | 17/8 | 4.36 | 0 | 2.58 | 3 | B0–4 |
| WS1 | Rising punch | mid | 6/4/14 | 13 | 20/9 | 5.02 | 0 | 2.48 | 3 | B0–4 |
| WS2 | Rising launcher | mid | 10/4/15 | 19 | 26/12 | 6.34 | 4.7 | 2.48 | 5 | B0–4 |
| WS3 | Rising kick | mid | 8/4/16 | 16 | 23/11 | 5.68 | 0 | 2.85 | 3 | B0–4 |
| WS4 | Fast rising kick | mid | 4/4/17 | 12 | 19/9 | 4.8 | 0 | 2.85 | 3 | B0–4 |
| f,f,f+2 | Running punch | mid | 8/5/19 | 16 | 23/11 | 5.68 | 0 | 3.16 | 3 | B0–4 |
| f,f,f+3 | Running kick | mid | 9/5/20 | 18 | 25/12 | 6.12 | 0 | 3.16 | 5 | B0–4 |
| f,f,f+4 | Running heavy kick | mid | 10/5/21 | 20 | 27/13 | 6.56 | 5 | 3.16 | 5 | B0–4 |
| SSL+1 | Left punch | high | 5/4/13 | 13 | 20/9 | 5.02 | 0 | 2.49 | 3 | B0–4 |
| SSL+2 | Right punch | mid | 6/4/14 | 14 | 21/10 | 5.24 | 0 | 2.49 | 3 | B0–4 |
| SSL+3 | Left kick | mid | 7/4/15 | 15 | 22/10 | 5.46 | 0 | 2.9 | 3 | B0–4 |
| SSL+4 | Right kick | mid | 8/4/16 | 16 | 23/11 | 5.68 | 0 | 2.9 | 3 | B0–4 |
| SSR+1 | Left punch | high | 5/4/13 | 13 | 20/9 | 5.02 | 0 | 2.49 | 3 | B0–4 |
| SSR+2 | Right punch | mid | 6/4/14 | 14 | 21/10 | 5.24 | 0 | 2.49 | 3 | B0–4 |
| SSR+3 | Left kick | mid | 7/4/15 | 15 | 22/10 | 5.46 | 0 | 2.9 | 3 | B0–4 |
| SSR+4 | Right kick | mid | 8/4/16 | 16 | 23/11 | 5.68 | 0 | 2.9 | 3 | B0–4 |
| G | Elemental skill | mid | 5/1/24 | 20 | 19/12 | 5 | 0 | Bolt | 4 | — |
| R | Ultimate | mid | 8/7/34 | 30 | 32/20 | 10 | 6 | 4.2 | 7 | — |

## Terra

| Input | Move | Level | S/A/R | Damage | HS/BS | KB | Launch | Reach | Stop | Cancel |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Jab | high | 5/4/10 | 14 | 22/13 | 3.3 | 0 | 2.32 | 3 | H0–7 B0–4 |
| 2 | Right punch | high | 8/4/14 | 17 | 24/10 | 5.76 | 0 | 2.44 | 3 | B0–4 |
| 3 | Left kick | mid | 9/4/16 | 15 | 22/9 | 5.32 | 0 | 2.84 | 3 | B0–4 |
| 4 | Right kick | mid | 13/5/26 | 26 | 28/16 | 8.6 | 5.2 | 2.78 | 6 | B0–4 |
| 1+3 | Throw 1 (break 1) | high | 9/3/22 | 22 | 29/0 | 6.86 | 3.6 | 2.08 | 5 | — |
| 2+4 | Throw 2 (break 2) | high | 9/3/22 | 23 | 30/0 | 7.08 | 3.6 | 2.08 | 5 | — |
| d+1 | Low punch | low | 7/3/14 | 9 | 16/6 | 4 | 0 | 2.15 | 3 | B0–4 |
| d+3 | Long low kick | low | 9/3/16 | 11 | 18/7 | 4.44 | 0 | 2.93 | 3 | B0–4 |
| d+4 | Low kick | low | 10/3/17 | 12 | 19/8 | 4.66 | 0 | 2.58 | 3 | B0–4 |
| WS1 | Rising punch | mid | 8/4/14 | 15 | 22/9 | 5.32 | 0 | 2.48 | 3 | B0–4 |
| WS2 | Rising launcher | mid | 12/4/15 | 21 | 28/12 | 6.64 | 4.7 | 2.48 | 5 | B0–4 |
| WS3 | Rising kick | mid | 10/4/16 | 18 | 25/11 | 5.98 | 0 | 2.85 | 3 | B0–4 |
| WS4 | Fast rising kick | mid | 6/4/17 | 14 | 21/9 | 5.1 | 0 | 2.85 | 3 | B0–4 |
| f,f,f+2 | Running punch | mid | 10/5/19 | 18 | 25/11 | 5.98 | 0 | 3.16 | 3 | B0–4 |
| f,f,f+3 | Running kick | mid | 11/5/20 | 20 | 27/12 | 6.42 | 0 | 3.16 | 5 | B0–4 |
| f,f,f+4 | Running heavy kick | mid | 12/5/21 | 22 | 29/13 | 6.86 | 5 | 3.16 | 5 | B0–4 |
| SSL+1 | Left punch | high | 7/4/13 | 15 | 22/9 | 5.32 | 0 | 2.49 | 3 | B0–4 |
| SSL+2 | Right punch | mid | 8/4/14 | 16 | 23/10 | 5.54 | 0 | 2.49 | 3 | B0–4 |
| SSL+3 | Left kick | mid | 9/4/15 | 17 | 24/10 | 5.76 | 0 | 2.9 | 3 | B0–4 |
| SSL+4 | Right kick | mid | 10/4/16 | 18 | 25/11 | 5.98 | 0 | 2.9 | 3 | B0–4 |
| SSR+1 | Left punch | high | 7/4/13 | 15 | 22/9 | 5.32 | 0 | 2.49 | 3 | B0–4 |
| SSR+2 | Right punch | mid | 8/4/14 | 16 | 23/10 | 5.54 | 0 | 2.49 | 3 | B0–4 |
| SSR+3 | Left kick | mid | 9/4/15 | 17 | 24/10 | 5.76 | 0 | 2.9 | 3 | B0–4 |
| SSR+4 | Right kick | mid | 10/4/16 | 18 | 25/11 | 5.98 | 0 | 2.9 | 3 | B0–4 |
| G | Elemental skill | mid | 9/1/24 | 17 | 19/12 | 5 | 0 | Bolt | 4 | — |
| R | Ultimate | mid | 12/7/34 | 30 | 32/20 | 10 | 6 | 4.2 | 7 | — |

## Zephyr

| Input | Move | Level | S/A/R | Damage | HS/BS | KB | Launch | Reach | Stop | Cancel |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Jab | high | 3/4/10 | 10 | 22/13 | 3.3 | 0 | 2.32 | 3 | H0–7 B0–4 |
| 2 | Right punch | high | 6/4/14 | 13 | 22/10 | 5.16 | 0 | 2.44 | 3 | B0–4 |
| 3 | Left kick | mid | 7/4/16 | 11 | 20/9 | 4.72 | 0 | 2.84 | 3 | B0–4 |
| 4 | Right kick | mid | 8/5/26 | 19 | 28/16 | 8.6 | 5.2 | 2.78 | 6 | B0–4 |
| 1+3 | Throw 1 (break 1) | high | 7/3/22 | 18 | 27/0 | 6.26 | 3.6 | 2.08 | 5 | — |
| 2+4 | Throw 2 (break 2) | high | 7/3/22 | 19 | 28/0 | 6.48 | 3.6 | 2.08 | 5 | — |
| d+1 | Low punch | low | 5/3/14 | 5 | 14/6 | 3.4 | 0 | 2.15 | 3 | B0–4 |
| d+3 | Long low kick | low | 7/3/16 | 7 | 16/7 | 3.84 | 0 | 2.93 | 3 | B0–4 |
| d+4 | Low kick | low | 8/3/17 | 8 | 17/8 | 4.06 | 0 | 2.58 | 3 | B0–4 |
| WS1 | Rising punch | mid | 6/4/14 | 11 | 20/9 | 4.72 | 0 | 2.48 | 3 | B0–4 |
| WS2 | Rising launcher | mid | 10/4/15 | 17 | 26/12 | 6.04 | 4.7 | 2.48 | 5 | B0–4 |
| WS3 | Rising kick | mid | 8/4/16 | 14 | 23/11 | 5.38 | 0 | 2.85 | 3 | B0–4 |
| WS4 | Fast rising kick | mid | 4/4/17 | 10 | 19/9 | 4.5 | 0 | 2.85 | 3 | B0–4 |
| f,f,f+2 | Running punch | mid | 8/5/19 | 14 | 23/11 | 5.38 | 0 | 3.16 | 3 | B0–4 |
| f,f,f+3 | Running kick | mid | 9/5/20 | 16 | 25/12 | 5.82 | 0 | 3.16 | 5 | B0–4 |
| f,f,f+4 | Running heavy kick | mid | 10/5/21 | 18 | 27/13 | 6.26 | 5 | 3.16 | 5 | B0–4 |
| SSL+1 | Left punch | high | 5/4/13 | 11 | 20/9 | 4.72 | 0 | 2.49 | 3 | B0–4 |
| SSL+2 | Right punch | mid | 6/4/14 | 12 | 21/10 | 4.94 | 0 | 2.49 | 3 | B0–4 |
| SSL+3 | Left kick | mid | 7/4/15 | 13 | 22/10 | 5.16 | 0 | 2.9 | 3 | B0–4 |
| SSL+4 | Right kick | mid | 8/4/16 | 14 | 23/11 | 5.38 | 0 | 2.9 | 3 | B0–4 |
| SSR+1 | Left punch | high | 5/4/13 | 11 | 20/9 | 4.72 | 0 | 2.49 | 3 | B0–4 |
| SSR+2 | Right punch | mid | 6/4/14 | 12 | 21/10 | 4.94 | 0 | 2.49 | 3 | B0–4 |
| SSR+3 | Left kick | mid | 7/4/15 | 13 | 22/10 | 5.16 | 0 | 2.9 | 3 | B0–4 |
| SSR+4 | Right kick | mid | 8/4/16 | 14 | 23/11 | 5.38 | 0 | 2.9 | 3 | B0–4 |
| G | Elemental skill | mid | 6/1/24 | 17 | 19/12 | 5 | 0 | Bolt | 4 | — |
| R | Ultimate | mid | 8/7/34 | 30 | 32/20 | 10 | 6 | 4.2 | 7 | — |

## Umbra

| Input | Move | Level | S/A/R | Damage | HS/BS | KB | Launch | Reach | Stop | Cancel |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Jab | high | 4/4/10 | 12 | 22/13 | 3.3 | 0 | 2.32 | 3 | H0–7 B0–4 |
| 2 | Right punch | high | 7/4/14 | 15 | 23/10 | 5.46 | 0 | 2.44 | 3 | B0–4 |
| 3 | Left kick | mid | 8/4/16 | 13 | 21/9 | 5.02 | 0 | 2.84 | 3 | B0–4 |
| 4 | Right kick | mid | 10/5/26 | 22 | 28/16 | 8.6 | 5.2 | 2.78 | 6 | B0–4 |
| 1+3 | Throw 1 (break 1) | high | 8/3/22 | 20 | 28/0 | 6.56 | 3.6 | 2.08 | 5 | — |
| 2+4 | Throw 2 (break 2) | high | 8/3/22 | 21 | 29/0 | 6.78 | 3.6 | 2.08 | 5 | — |
| d+1 | Low punch | low | 6/3/14 | 7 | 15/6 | 3.7 | 0 | 2.15 | 3 | B0–4 |
| d+3 | Long low kick | low | 8/3/16 | 9 | 17/7 | 4.14 | 0 | 2.93 | 3 | B0–4 |
| d+4 | Low kick | low | 9/3/17 | 10 | 18/8 | 4.36 | 0 | 2.58 | 3 | B0–4 |
| WS1 | Rising punch | mid | 7/4/14 | 13 | 21/9 | 5.02 | 0 | 2.48 | 3 | B0–4 |
| WS2 | Rising launcher | mid | 11/4/15 | 19 | 27/12 | 6.34 | 4.7 | 2.48 | 5 | B0–4 |
| WS3 | Rising kick | mid | 9/4/16 | 16 | 24/11 | 5.68 | 0 | 2.85 | 3 | B0–4 |
| WS4 | Fast rising kick | mid | 5/4/17 | 12 | 20/9 | 4.8 | 0 | 2.85 | 3 | B0–4 |
| f,f,f+2 | Running punch | mid | 9/5/19 | 16 | 24/11 | 5.68 | 0 | 3.16 | 3 | B0–4 |
| f,f,f+3 | Running kick | mid | 10/5/20 | 18 | 26/12 | 6.12 | 0 | 3.16 | 5 | B0–4 |
| f,f,f+4 | Running heavy kick | mid | 11/5/21 | 20 | 28/13 | 6.56 | 5 | 3.16 | 5 | B0–4 |
| SSL+1 | Left punch | high | 6/4/13 | 13 | 21/9 | 5.02 | 0 | 2.49 | 3 | B0–4 |
| SSL+2 | Right punch | mid | 7/4/14 | 14 | 22/10 | 5.24 | 0 | 2.49 | 3 | B0–4 |
| SSL+3 | Left kick | mid | 8/4/15 | 15 | 23/10 | 5.46 | 0 | 2.9 | 3 | B0–4 |
| SSL+4 | Right kick | mid | 9/4/16 | 16 | 24/11 | 5.68 | 0 | 2.9 | 3 | B0–4 |
| SSR+1 | Left punch | high | 6/4/13 | 13 | 21/9 | 5.02 | 0 | 2.49 | 3 | B0–4 |
| SSR+2 | Right punch | mid | 7/4/14 | 14 | 22/10 | 5.24 | 0 | 2.49 | 3 | B0–4 |
| SSR+3 | Left kick | mid | 8/4/15 | 15 | 23/10 | 5.46 | 0 | 2.9 | 3 | B0–4 |
| SSR+4 | Right kick | mid | 9/4/16 | 16 | 24/11 | 5.68 | 0 | 2.9 | 3 | B0–4 |
| G | Elemental skill | mid | 8/1/24 | 24 | 19/12 | 5 | 0 | Bolt | 4 | — |
| R | Ultimate | mid | 9/7/34 | 30 | 32/20 | 10 | 6 | 4.2 | 7 | — |
