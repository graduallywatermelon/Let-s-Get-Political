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
                    <stop offset="0" stopColor="#242C3D" />
                    <stop offset=".3" stopColor="#0B1220" />
                    <stop offset="1" stopColor="#03060B" />
                  </linearGradient>
                  <linearGradient id="gpFlap" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#FDFAF0" />
                    <stop offset="1" stopColor="#CFC2A2" />
                  </linearGradient>
                </defs>


                <path className="cast" d={TEAR_OUTLINE} />

                <path className="edge" d={TEAR_OUTLINE} />

                <path className="void" d={TEAR_OUTLINE} />

                <path className="wall" d="M3 23 11 14 19 21 27 7 35 17 45 3 55 15 61 9 71 19 79 6 88 16 96 10 106 18 112 12 117 22 112 17 106 23 96 16 88 21 79 12 71 24 61 15 55 20 45 9 35 22 27 13 19 26 11 20Z" />

                <path className="lip" d="M3 23 11 14 19 21 27 7 35 17 45 3 55 15 61 9 71 19 79 6 88 16 96 10 106 18 112 12 117 22" />

                <g className="flaps">
                  <path d="M27 7 30 1 33 9Z" />
                  <path d="M77 42 80 48 83 40Z" />
                </g>

                <g className="cracks">
                  <path d="M45 3 43 -5M79 6 83 -2M112 12 121 8M117 22 128 20M3 23 -8 25M11 33 4 38M52 29 49 40M95 38 101 45" />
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
