import { LogoMark } from "~/components/brand/logo";

/**
 * Opening curtain, after Long Shadow's: the wordmark rises on a dark stage, a
 * saffron layer floods up from below, then the whole curtain lifts away.
 *
 * It only plays on the first landing visit of a browser session. The decision
 * is made by the boot script in the root layout *before* first paint (it sets
 * `html[data-intro]`), so returning visitors never see a flash of it. The
 * animation is pure CSS and the overlay never takes pointer events, so it
 * can't trap anyone even if a script fails.
 */
export function IntroCurtain() {
  return (
    <div className="intro" aria-hidden="true">
      <div className="intro__layer bg-[oklch(0.155_0.009_55)] text-[oklch(0.955_0.012_85)]">
        <div className="intro__body">
          <LogoMark className="size-12" />
          <p className="text-4xl font-medium tracking-tight sm:text-6xl">
            TrackDesi
            <span className="font-display text-[1.12em] text-[oklch(0.79_0.16_60)]">
              Calories
            </span>
          </p>
          <p className="eyebrow !text-[oklch(0.72_0.018_75)]">
            Real desi food · honest numbers
          </p>
        </div>
      </div>
      <div className="intro__layer intro__fill bg-[oklch(0.74_0.17_55)]" />
      <div className="intro__bar" />
    </div>
  );
}

/**
 * Runs before paint (inlined in <head>). Flags the intro for first visits to
 * the landing page and marks the document as motion-capable, which lets
 * split-text headlines hide until GSAP has measured them.
 */
export const BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var r=window.matchMedia('(prefers-reduced-motion: reduce)').matches;if(r)return;d.classList.add('motion-ok');if(location.pathname==='/'&&!sessionStorage.getItem('tdc-intro')){sessionStorage.setItem('tdc-intro','1');d.setAttribute('data-intro','');setTimeout(function(){d.removeAttribute('data-intro')},2600);}}catch(e){}})();`;
