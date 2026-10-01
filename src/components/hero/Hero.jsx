import { heroWords } from '../../data/heroWords';
import WordCycle from './WordCycle';
import { TEAR_OUTLINE } from './tearOutline';

export default function Hero() {
  return (
    <section className="hero">
      <div className="wrap">
        <h1 className="mega">
          <span className="row"><span className="up"><b>L</b>et&apos;s</span></span>
          <span className="row"><span className="up"><b>G</b>et</span></span>
          <span className="row line3">
            <span className="up"><WordCycle words={heroWords} /></span>
            <span id="gavelCrater" aria-hidden="true">
              <svg className="tear" viewBox="0 0 120 46" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="gpVoid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#3A4157" />
                    <stop offset=".34" stopColor="#111A2C" />
                    <stop offset="1" stopColor="#04070D" />
                  </linearGradient>
                  <linearGradient id="gpFlap" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#FDFAF0" />
                    <stop offset="1" stopColor="#CFC2A2" />
                  </linearGradient>
                </defs>
                <path className="cast" d={TEAR_OUTLINE} />
                <path className="edge" d={TEAR_OUTLINE} />
                <path className="void" d={TEAR_OUTLINE} />
                <path className="wall" d="M16 16 28 11 40 12 52 8 64 9 78 12 92 10 102 17 88 17 72 17 56 18 40 19 26 20Z" />
                <path className="lip" d="M14 13 26 9 33 13 44 5 54 9 64 3 76 8 88 4 99 12" />
                <g className="flaps">
                  <path d="M44 5 51 -3 56 6Z" />
                  <path d="M107 9 119 5 112 17Z" />
                  <path d="M50 42 57 51 64 43Z" />
                </g>
                <g className="cracks">
                  <path d="M116 22 124 20M99 12 105 5M38 35 32 43M14 13 7 7M64 3 65 -4" />
                </g>
              </svg>
              <i className="dust"></i>
            </span>
          </span>
        </h1>
      </div>
      <div className="scrollcue">
        <span>Scroll</span>
        <span className="l"></span>
      </div>
    </section>
  );
}
