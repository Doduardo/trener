// Pictures for the starter exercises: two frames (start and end of the movement) from the free
// "free-exercise-db" (https://github.com/yuhonas/free-exercise-db), released into the public domain
// (Unlicense). Scaled down and kept in public/exercises. Matched by the starter exercise's name, so a
// custom or renamed exercise simply has none and shows the muscle figure instead.

const BY_NAME: Record<string, string> = {
  'Tlak na rovnej lavičke': 'Barbell_Bench_Press_-_Medium_Grip',
  'Tlak na šikmej lavičke': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'Tlak s jednoručkami na rovnej lavičke': 'Dumbbell_Bench_Press',
  'Tlak s jednoručkami na šikmej lavičke': 'Incline_Dumbbell_Press',
  'Rozpažovanie s jednoručkami': 'Dumbbell_Flyes',
  'Rozpažovanie na kladke': 'Cable_Crossover',
  'Tlak na prsnom stroji': 'Machine_Bench_Press',
  'Peck deck': 'Butterfly',
  Kliky: 'Pushups',
  'Dipy na bradlách': 'Parallel_Bar_Dip',
  'Mŕtvy ťah': 'Barbell_Deadlift',
  'Rumunský mŕtvy ťah': 'Romanian_Deadlift',
  'Veslovanie s činkou': 'Bent_Over_Barbell_Row',
  'Veslovanie s jednoručkou': 'One-Arm_Dumbbell_Row',
  'Veslovanie na kladke v sede': 'Seated_Cable_Rows',
  'Veslovanie na stroji': 'Leverage_Iso_Row',
  'Stiahnutie kladky k hrudníku': 'Full_Range-Of-Motion_Lat_Pulldown',
  'Stiahnutie kladky širokým úchopom': 'Wide-Grip_Lat_Pulldown',
  'Zhyby nadhmatom': 'Pullups',
  'Zhyby podhmatom': 'Chin-Up',
  'Predkopávanie ramien na kladke': 'Straight-Arm_Pulldown',
  Hyperextenzie: 'Hyperextensions_Back_Extensions',
  'Shrugy s činkou': 'Barbell_Shrug',
  'Shrugy s jednoručkami': 'Dumbbell_Shrug',
  'Tlak nad hlavu s činkou': 'Standing_Military_Press',
  'Tlak nad hlavu s jednoručkami': 'Dumbbell_Shoulder_Press',
  'Tlak na ramenovom stroji': 'Leverage_Shoulder_Press',
  'Upažovanie s jednoručkami': 'Side_Lateral_Raise',
  'Upažovanie na kladke': 'Standing_Low-Pulley_Deltoid_Raise',
  'Predpažovanie s jednoručkami': 'Front_Dumbbell_Raise',
  'Zadné ramená na stroji': 'Reverse_Machine_Flyes',
  'Face pull': 'Face_Pull',
  'Arnoldov tlak': 'Arnold_Dumbbell_Press',
  'Bicepsový zdvih s činkou': 'Barbell_Curl',
  'Bicepsový zdvih s jednoručkami': 'Dumbbell_Bicep_Curl',
  'Kladivový zdvih': 'Hammer_Curls',
  'Scott curl': 'Preacher_Curl',
  'Bicepsový zdvih na kladke': 'Standing_Biceps_Cable_Curl',
  'Koncentračný zdvih': 'Concentration_Curls',
  'Francúzsky tlak': 'EZ-Bar_Skullcrusher',
  'Tlak úzkym úchopom': 'Close-Grip_Barbell_Bench_Press',
  'Stláčanie kladky nadol': 'Triceps_Pushdown',
  'Tricepsový zdvih nad hlavou': 'Standing_Dumbbell_Triceps_Extension',
  'Tricepsový kickback': 'Tricep_Dumbbell_Kickback',
  'Dipy na lavičke': 'Bench_Dips',
  'Drep s činkou': 'Barbell_Squat',
  'Predný drep': 'Front_Barbell_Squat',
  'Goblet drep': 'Goblet_Squat',
  'Výpady s jednoručkami': 'Dumbbell_Lunges',
  'Chôdza vo výpade': 'Bodyweight_Walking_Lunge',
  'Leg press': 'Leg_Press',
  'Hack drep': 'Hack_Squat',
  'Predkopávanie na stroji': 'Leg_Extensions',
  'Zakopávanie v ľahu': 'Lying_Leg_Curls',
  'Zakopávanie v sede': 'Seated_Leg_Curl',
  'Dobré ráno': 'Good_Morning',
  'Hip thrust s činkou': 'Barbell_Hip_Thrust',
  'Mostík na zadok': 'Butt_Lift_Bridge',
  'Zášvihy na kladke': 'One-Legged_Cable_Kickback',
  'Abdukcia na stroji': 'Thigh_Abductor',
  'Výpony v stoji': 'Standing_Calf_Raises',
  'Výpony v sede': 'Seated_Calf_Raise',
  'Výpony s činkou': 'Standing_Barbell_Calf_Raise',
  Sklapovačky: 'Crunches',
  'Zdvihy nôh vo visu': 'Hanging_Leg_Raise',
  'Brušné kľuky na kladke': 'Cable_Crunch',
  'Ruské twisty': 'Russian_Twist',
  'Koliesko na brucho': 'Ab_Roller',
  'Zápästný zdvih': 'Palms-Up_Barbell_Wrist_Curl_Over_A_Bench',
  'Reverzný bicepsový zdvih': 'Reverse_Barbell_Curl',
  'Farmárska chôdza': 'Farmers_Walk',
  'Kettlebell swing': 'One-Arm_Kettlebell_Swings',
  'Nadhod s činkou': 'Clean',
  'Trhy s činkou': 'Snatch',
  Plank: 'Plank',
  'Bočný plank': 'Side_Bridge',
  'Skákanie cez švihadlo': 'Rope_Jumping',
  'Beh na páse': 'Running_Treadmill',
  'Veslovací trenažér': 'Rowing_Stationary',
}

/** Exercises already shown as our own marble statue (generated, 600 × 800, both poses from one camera) instead of a photo. */
const STATUES = new Set(['Barbell_Squat', 'Barbell_Bench_Press_-_Medium_Grip'])

export interface ExercisePics {
  /** The start and the end of the movement. */
  frames: [string, string]
  /** The picture for a small square. */
  thumb: string
  statue: boolean
}

/** The pictures of an exercise by the name it is stored under, or null when it has none. */
export function exerciseImages(name: string | undefined): ExercisePics | null {
  const id = name ? BY_NAME[name] : undefined
  if (!id) return null
  const statue = STATUES.has(id)
  // a statue has a name of its own: phones keep a picture they once loaded, so the old name would show the old photo
  const base = import.meta.env.BASE_URL + 'exercises/' + (statue ? 'statue-' : '') + id
  return { frames: [base + '-0.webp', base + '-1.webp'], thumb: base + (statue ? '-thumb.webp' : '-0.webp'), statue }
}
