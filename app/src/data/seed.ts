import type { ExerciseType } from './types'

// The starter exercise list is written fresh: a name, a main muscle and the
// equipment. Nothing (no names list, text, image or video) is taken from any
// other app. The pictures (see exerciseImages.ts) come from a public-domain dataset.

export const MUSCLES = [
  'Prsia',
  'Chrbát',
  'Ramená',
  'Biceps',
  'Triceps',
  'Predlaktie',
  'Štvorhlavý sval',
  'Zadné stehná',
  'Sedacie svaly',
  'Lýtka',
  'Brucho',
  'Celé telo',
] as const

export const EQUIPMENT = ['Činka', 'Jednoručky', 'Stroj', 'Kladka', 'Vlastná váha', 'Kettlebell', 'Iné'] as const

type Row = [name: string, muscle: (typeof MUSCLES)[number], equipment: (typeof EQUIPMENT)[number], type?: ExerciseType]

const B: ExerciseType = 'bodyweight_reps'
const D: ExerciseType = 'duration'

export const STARTER_EXERCISES: Row[] = [
  // Prsia
  ['Tlak na rovnej lavičke', 'Prsia', 'Činka'],
  ['Tlak na šikmej lavičke', 'Prsia', 'Činka'],
  ['Tlak s jednoručkami na rovnej lavičke', 'Prsia', 'Jednoručky'],
  ['Tlak s jednoručkami na šikmej lavičke', 'Prsia', 'Jednoručky'],
  ['Rozpažovanie s jednoručkami', 'Prsia', 'Jednoručky'],
  ['Rozpažovanie na kladke', 'Prsia', 'Kladka'],
  ['Tlak na prsnom stroji', 'Prsia', 'Stroj'],
  ['Peck deck', 'Prsia', 'Stroj'],
  ['Kliky', 'Prsia', 'Vlastná váha', B],
  ['Dipy na bradlách', 'Triceps', 'Vlastná váha', B],
  // Chrbát
  ['Mŕtvy ťah', 'Chrbát', 'Činka'],
  ['Rumunský mŕtvy ťah', 'Zadné stehná', 'Činka'],
  ['Veslovanie s činkou', 'Chrbát', 'Činka'],
  ['Veslovanie s jednoručkou', 'Chrbát', 'Jednoručky'],
  ['Veslovanie na kladke v sede', 'Chrbát', 'Kladka'],
  ['Veslovanie na stroji', 'Chrbát', 'Stroj'],
  ['Stiahnutie kladky k hrudníku', 'Chrbát', 'Kladka'],
  ['Stiahnutie kladky širokým úchopom', 'Chrbát', 'Kladka'],
  ['Zhyby nadhmatom', 'Chrbát', 'Vlastná váha', B],
  ['Zhyby podhmatom', 'Chrbát', 'Vlastná váha', B],
  ['Predkopávanie ramien na kladke', 'Chrbát', 'Kladka'],
  ['Hyperextenzie', 'Chrbát', 'Vlastná váha', B],
  ['Shrugy s činkou', 'Chrbát', 'Činka'],
  ['Shrugy s jednoručkami', 'Chrbát', 'Jednoručky'],
  // Ramená
  ['Tlak nad hlavu s činkou', 'Ramená', 'Činka'],
  ['Tlak nad hlavu s jednoručkami', 'Ramená', 'Jednoručky'],
  ['Tlak na ramenovom stroji', 'Ramená', 'Stroj'],
  ['Upažovanie s jednoručkami', 'Ramená', 'Jednoručky'],
  ['Upažovanie na kladke', 'Ramená', 'Kladka'],
  ['Predpažovanie s jednoručkami', 'Ramená', 'Jednoručky'],
  ['Zadné ramená na stroji', 'Ramená', 'Stroj'],
  ['Face pull', 'Ramená', 'Kladka'],
  ['Arnoldov tlak', 'Ramená', 'Jednoručky'],
  // Biceps
  ['Bicepsový zdvih s činkou', 'Biceps', 'Činka'],
  ['Bicepsový zdvih s jednoručkami', 'Biceps', 'Jednoručky'],
  ['Kladivový zdvih', 'Biceps', 'Jednoručky'],
  ['Scott curl', 'Biceps', 'Činka'],
  ['Bicepsový zdvih na kladke', 'Biceps', 'Kladka'],
  ['Koncentračný zdvih', 'Biceps', 'Jednoručky'],
  // Triceps
  ['Francúzsky tlak', 'Triceps', 'Činka'],
  ['Tlak úzkym úchopom', 'Triceps', 'Činka'],
  ['Stláčanie kladky nadol', 'Triceps', 'Kladka'],
  ['Tricepsový zdvih nad hlavou', 'Triceps', 'Jednoručky'],
  ['Tricepsový kickback', 'Triceps', 'Jednoručky'],
  ['Dipy na lavičke', 'Triceps', 'Vlastná váha', B],
  // Nohy
  ['Drep s činkou', 'Štvorhlavý sval', 'Činka'],
  ['Predný drep', 'Štvorhlavý sval', 'Činka'],
  ['Goblet drep', 'Štvorhlavý sval', 'Kettlebell'],
  ['Bulharský drep', 'Štvorhlavý sval', 'Jednoručky'],
  ['Výpady s jednoručkami', 'Štvorhlavý sval', 'Jednoručky'],
  ['Chôdza vo výpade', 'Štvorhlavý sval', 'Jednoručky'],
  ['Leg press', 'Štvorhlavý sval', 'Stroj'],
  ['Hack drep', 'Štvorhlavý sval', 'Stroj'],
  ['Predkopávanie na stroji', 'Štvorhlavý sval', 'Stroj'],
  ['Zakopávanie v ľahu', 'Zadné stehná', 'Stroj'],
  ['Zakopávanie v sede', 'Zadné stehná', 'Stroj'],
  ['Dobré ráno', 'Zadné stehná', 'Činka'],
  ['Hip thrust s činkou', 'Sedacie svaly', 'Činka'],
  ['Mostík na zadok', 'Sedacie svaly', 'Vlastná váha', B],
  ['Zášvihy na kladke', 'Sedacie svaly', 'Kladka'],
  ['Abdukcia na stroji', 'Sedacie svaly', 'Stroj'],
  ['Výpony v stoji', 'Lýtka', 'Stroj'],
  ['Výpony v sede', 'Lýtka', 'Stroj'],
  ['Výpony s činkou', 'Lýtka', 'Činka'],
  // Brucho
  ['Sklapovačky', 'Brucho', 'Vlastná váha', B],
  ['Zdvihy nôh vo visu', 'Brucho', 'Vlastná váha', B],
  ['Zdvihy kolien vo visu', 'Brucho', 'Vlastná váha', B],
  ['Brušné kľuky na kladke', 'Brucho', 'Kladka'],
  ['Ruské twisty', 'Brucho', 'Vlastná váha', B],
  ['Koliesko na brucho', 'Brucho', 'Iné', B],
  // Predlaktie a celé telo
  ['Zápästný zdvih', 'Predlaktie', 'Činka'],
  ['Reverzný bicepsový zdvih', 'Predlaktie', 'Činka'],
  ['Farmárska chôdza', 'Celé telo', 'Jednoručky'],
  ['Kettlebell swing', 'Celé telo', 'Kettlebell'],
  ['Nadhod s činkou', 'Celé telo', 'Činka'],
  ['Trhy s činkou', 'Celé telo', 'Činka'],
  ['Thruster', 'Celé telo', 'Činka'],
  ['Burpees', 'Celé telo', 'Vlastná váha', B],
  // Na čas
  ['Plank', 'Brucho', 'Vlastná váha', D],
  ['Bočný plank', 'Brucho', 'Vlastná váha', D],
  ['Visenie na hrazde', 'Predlaktie', 'Vlastná váha', D],
  ['Skákanie cez švihadlo', 'Celé telo', 'Iné', D],
  ['Beh na páse', 'Celé telo', 'Stroj', D],
  ['Veslovací trenažér', 'Celé telo', 'Stroj', D],
]
