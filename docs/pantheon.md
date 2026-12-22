# The Pantheon (proposal, not built)

A later phase, waiting for approval. Nothing here exists in the app's logic or database yet. Ready now: the three medals, the five sculptures and the `medal-in` and `gallery-in` motions.

**Collection.** David: weeks that met the goal. Atlas: strength milestones. Laocoön: finished plans. Hercules: personal records. Discobolus: progress in volume over a rolling 12 weeks.

**Stages.** Raw block, rough form, partly carved, refined, finished. The artwork for the first four stages still has to be made.

**Rules.** Everything is computed from workouts already stored, so no new user input. A stage once reached is never taken away. The weekly goal decides, not days in a row, so rest days cost nothing. More than the goal in a week earns nothing extra. Never based on body weight or looks.

**Build order.**
1. A pure function from workout history to stages, with tests. No schema change.
2. The gallery screen under Profil.
3. The reveal after saving a workout. This needs one stored value, the last stage seen, so it is the first step that touches synced data.
