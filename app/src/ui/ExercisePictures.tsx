import type { ExercisePics } from '../data/exerciseImages'

/**
 * The start and the end of a movement. Side by side, or with `moving` one fading into the other in the same place
 * (statues only: both poses share the camera and the base; someone who prefers less motion gets them side by side).
 */
export function ExercisePictures({ pics, moving = false }: { pics: ExercisePics; moving?: boolean }) {
  if (!pics.statue)
    return (
      <div className="mb-4 grid grid-cols-2 gap-2">
        {pics.frames.map((src) => (
          <img key={src} src={src} alt="" className="w-full rounded-md bg-white" />
        ))}
      </div>
    )
  return (
    <div className={['statue-frames mb-4', moving ? 'moving' : ''].join(' ')}>
      {pics.frames.map((src) => (
        <img key={src} src={src} width={600} height={800} alt="" />
      ))}
    </div>
  )
}
