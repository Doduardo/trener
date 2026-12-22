import type { ReactNode } from 'react'
import { Logo } from './Logo'
import { davidPortrait, herculesPortrait } from './Sculpture'

/** The frame of every screen before the app: the brand with a sculpture above the form, or beside it on a wide window. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-[1.35fr_1fr]">
      <header className="obsidian relative isolate h-[216px] overflow-hidden lg:h-auto lg:min-h-dvh" style={{ paddingTop: 'var(--safe-top)' }}>
        <img src={davidPortrait} width={708} height={720} alt="" className="sculpture gallery-in bottom-0 -right-4 -z-10 h-[94%] w-auto lg:hidden" />
        <img src={herculesPortrait} width={931} height={720} alt="" loading="lazy" className="sculpture gallery-in bottom-0 -left-3 -z-10 hidden h-auto w-[calc(100%+4rem)] lg:block" />
        <div className="flex h-full max-w-[250px] flex-col justify-center pl-6 lg:h-auto lg:max-w-none lg:p-14">
          <h1>
            <Logo size="lg" />
          </h1>
          <span aria-hidden className="mt-4 h-0.5 w-12 bg-accent-line" />
          <p lang="en" className="editorial mt-3 max-w-[8.5em] text-[22px] leading-7 lg:max-w-none lg:text-[32px] lg:leading-10">
            Become your own masterpiece.
          </p>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-[420px] flex-col justify-center px-6 py-8">{children}</div>
    </main>
  )
}
