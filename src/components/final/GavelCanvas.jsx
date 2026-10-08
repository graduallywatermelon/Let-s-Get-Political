import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { TEAR_OUTLINE } from '../hero/tearOutline';

export const DISPLAY_GAVEL = true;

const TEAR_PTS = (TEAR_OUTLINE.match(/-?[\d.]+ -?[\d.]+/g) || []).map((s) => s.split(' ').map(Number));
const TEAR_KEEP = (() => {
  const p = TEAR_PTS; if (!p.length) return '';
  let r = 0; p.forEach((q, i) => { if (q[0] > p[r][0]) r = i });
  const jaw = p.slice(r).concat([p[0]]);
  const d = 'M0 0 H120 V' + jaw[0][1] + ' L' + jaw.map((q) => q.join(' ')).join(' ') + ' L0 ' + p[0][1] + ' Z';
  return 'url("data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 46" preserveAspectRatio="none">' +
    '<path d="' + d + '" fill="#fff"/></svg>') + '")';
})();

const HOLD = 1.1;
const LEAD = 0;

const JOLT = 1;
const TIP = 0.18;
const FALL = 1.45;

const BOUNCE = 1.15;
const SETTLE = 1.8;

const IMPACT = HOLD + LEAD + TIP + FALL;
const SETTLED = IMPACT + BOUNCE + SETTLE;
const TRAVEL = 1.6;
const KNOCK = 0.95;
const CUT_OUT = .14;

const LEAN = 3.55;

const TOUCH_R = 2.0;

const LIE_FLAT = Math.PI - .30;

const STRIKE = Math.PI / 2 + 0.1;

const TOPPLE_EXTRA = 0;
const FALL_TURN = (LEAN - STRIKE) + TOPPLE_EXTRA;
const TIP_TURN = TIP * FALL_TURN / ((2 - JOLT) * FALL + TIP);
const TOPPLE = LEAN - TIP_TURN;
const SWEEP = STRIKE - TOPPLE - TOPPLE_EXTRA;

const REST_BLOCK = Math.PI - 0.10;
const REST_RX = .05;
const REST_RY = .60;
const REBOUND = .55;
const REBOUND_LIFT = .16;
const BLOCK_AT = .5;
const DIVE = 1.6;

const _e = new THREE.Euler(); const _m = new THREE.Matrix4(); const _v = new THREE.Vector3();

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const f1 = (v) => Math.round(v * 10) / 10;
const easeOut = (u) => 1 - (1 - u) * (1 - u);
const easeInOut = (u) => (u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const lerp = THREE.MathUtils.lerp;

const lerpA = (a, b, u) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * u;
};

function canvasTex(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);

  const t = new THREE.CanvasTexture(c); t.anisotropy = 16;
  return t;
}

function timeControl() {
  window.__gavelTime = window.__gavelTime || { scale: 1, offset: 0 };
  return window.__gavelTime;
}

function jolt(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function Gavel() {
  const mats = useMemo(() => ({
    wood: new THREE.MeshStandardMaterial({
      transparent: true,
      map: canvasTex(512, 512, (g, w, h) => {
        g.fillStyle = '#5d3a20'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 420; i++) {
          const x = Math.random() * w;
          g.strokeStyle = `rgba(${30 + Math.random() * 40 | 0},${16 + Math.random() * 22 | 0},8,${.05 + Math.random() * .14})`;
          g.lineWidth = .6 + Math.random() * 2.4;
          g.beginPath(); g.moveTo(x, 0);
          let px = x;
          for (let y = 0; y < h; y += 18) { px += (Math.random() - .5) * 7; g.lineTo(px, y) }
          g.stroke();
        }
      }),
      roughness: .5, metalness: .05,
    }),
    woodLt: new THREE.MeshStandardMaterial({ transparent: true, color: 0x8F6B42, roughness: .45, metalness: .05 }),
    brass: new THREE.MeshStandardMaterial({ transparent: true, color: 0xC9A24B, roughness: .26, metalness: .92 }),
    dark: new THREE.MeshStandardMaterial({ transparent: true, color: 0x33210F, roughness: .55 }),
  }), []);

  const group = useRef(null);
  const cur = useRef(null);
  const hull = useRef({ pts: [], ref: 4.4 });
  const st = useRef({ mode: '', enter: -9, struck: null, knocked: false });

  const intro = useRef(typeof window !== 'undefined' && window.scrollY > window.innerHeight * .3);

  const tearRef = useRef(null);

  const landedRef = useRef(false);
  const throughRef = useRef(false);
  const knock = useRef(null);
  const maskY = useRef('');
  const kShown = useRef(-1);
  const holeLeft = useRef(null);
  const holeRef = useRef(null);

  const dropRef = useRef(0);
  const dropSpan = useRef(null);
  const dropDone = useRef(false);
  const uSm = useRef(0);
  const khShown = useRef(1);
  const { camera, size } = useThree();

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
    const pts = [];

    g.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
      m.updateWorldMatrix(true, false);
      const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const pos = m.geometry.attributes.position;
      const stride = Math.max(1, Math.floor(pos.count / 160));
      for (let i = 0; i < pos.count; i += stride) {
        pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mat));
      }
    });
    let min = 1e9, max = -1e9;
    pts.forEach((p) => { min = Math.min(min, p.y); max = Math.max(max, p.y) });
    hull.current = { pts, ref: Math.max(1, max - min) };
    if (import.meta.env.DEV) {
      window.__hull = pts.map((p) => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]);
    }
  }, []);

  useEffect(() => {
    const ask = (e) => {
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target && e.target.closest && e.target.closest('#gavelBlock')) knock.current = true;
    };
    document.addEventListener('click', ask);
    document.addEventListener('keydown', ask);
    return () => { document.removeEventListener('click', ask); document.removeEventListener('keydown', ask) };
  }, []);

  useFrame(({ clock }, dt) => {
    if (!group.current) return;

    const vt = import.meta.env.DEV ? timeControl() : { scale: 1, offset: 0 };
    const t = clock.elapsedTime * vt.scale + vt.offset;
    const vw = size.width, vh = size.height;
    const wpu = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 40) / vh;
    const toWorld = (px, py) => ({ x: (px - vw / 2) * wpu, y: -(py - vh / 2) * wpu });

    const stage = document.getElementById('gavelStage');

    const rim = document.getElementById('gavelTearRim');

    const spot = document.getElementById('gavelSpot');

    const pGlyph = (() => {
      const set = spot.parentElement && spot.parentElement.querySelectorAll('.lgp i');
      return set && set.length ? set[set.length - 1] : spot;
    })();
    const hero = document.querySelector('.hero');
    const crater = document.getElementById('gavelCrater');
    const cyc = document.getElementById('cycleWrap');
    const block = document.getElementById('gavelBlock');
    const zone = document.getElementById('blockZone');
    if (!stage) return;
    if (!spot) {

      if (cur.current) cur.current.o = 0;
      Object.values(mats).forEach((m) => { m.opacity = 0 });
      group.current.visible = false;
      return;
    }

    const setSink = (hole) => {

      const v = !hole ? '' : [
        `linear-gradient(#fff 0 ${f1(hole.cy - hole.hy)}px, rgba(0,0,0,0) ${f1(hole.cy - hole.hy)}px)`,
        TEAR_KEEP,
      ].join(', ');
      const pos = !hole ? '' : [`0 0`, `${f1(hole.cx - hole.hx)}px ${f1(hole.cy - hole.hy)}px`].join(', ');
      const sz = !hole ? '' : [`100% 100%`, `${f1(hole.hx * 2)}px ${f1(hole.hy * 2)}px`].join(', ');
      if (maskY.current === v) return;
      maskY.current = v;
      stage.style.maskImage = v;
      stage.style.webkitMaskImage = v;
      stage.style.maskPosition = pos;
      stage.style.maskSize = sz;
      stage.style.maskRepeat = 'no-repeat';
      stage.style.webkitMaskPosition = pos;
      stage.style.webkitMaskSize = sz;
      stage.style.webkitMaskRepeat = 'no-repeat';

      if (rim) {
        rim.style.opacity = hole ? '1' : '0';
        if (hole) {
          rim.style.left = f1(hole.cx - hole.hx) + 'px';
          rim.style.top = f1(hole.cy - hole.hy) + 'px';
          rim.style.width = f1(hole.hx * 2) + 'px';
          rim.style.height = f1(hole.hy * 2) + 'px';
        }
      }
    };

    const setK = (k, kh) => {
      kh = kh == null ? 1 : kh;

      if (!crater || (Math.abs(k - kShown.current) < .0006 && Math.abs(kh - khShown.current) < .0006)) return;
      kShown.current = k; khShown.current = kh;
      crater.style.setProperty('--k', k.toFixed(3));
      crater.style.setProperty('--kh', kh.toFixed(3));
    };

    const heroR = hero && hero.getBoundingClientRect();
    const zoneR = zone && zone.getBoundingClientRect();

    const uPage = clamp((window.scrollY - vh * .03) / (vh * .5));

    if (uPage < .42) throughRef.current = false;
    const was = st.current.mode;
    const inHero = !!(heroR && crater) && heroR.bottom > vh * (was === 'crater' ? .30 : .38);
    const atBlock = !!(zoneR && block) && zoneR.top < vh * (was === 'block' ? .96 : .88) &&
      zoneR.bottom > vh * (was === 'block' ? .02 : .08);
    let mode = inHero ? 'crater' : atBlock ? 'block' : 'perch';

    if (dropRef.current >= .999) { dropRef.current = 0; dropDone.current = true; throughRef.current = true; }

    if (throughRef.current && !atBlock) mode = 'perch';
    if (inHero) dropDone.current = false;
    const dropping = dropRef.current > .001;
    if (!inHero && was === 'crater' && !dropDone.current && landedRef.current) {
      mode = 'crater';
      if (!dropping) dropRef.current = .0011;
    }

    if (import.meta.env.DEV) {
      window.__leave = { inHero, was, y: Math.round(window.scrollY), yLast: Math.round(st.current.yLast == null ? -1 : st.current.yLast),
        drop: +dropRef.current.toFixed(3), struck: st.current.struck == null ? null : Math.round(st.current.struck),
        landed: landedRef.current, done: dropDone.current, mode };
    }
    let cut = false;
    if (st.current.mode !== mode) {
      st.current = { mode, enter: t, struck: null, knocked: false, knockedHit: null };
      if (mode === 'crater') {

        st.current.anchorNow = true;
        document.body.classList.add('gavel-hold');

        st.current.cue = intro.current ? -1e4 : null;
        if (intro.current) st.current.struck = st.current.enter;
        st.current.tear = tearRef.current;

        st.current.uRel = 0;

        st.current.dv = (dropRef.current > .001 && dropRef.current < .999) ? dropRef.current : null;
      }
      cut = true;

      knock.current = null;
      if (mode !== 'crater') {
        holeRef.current = null; setSink(null);

        if (dropRef.current >= .999) dropRef.current = 0;
      }
    }
    const c = t - st.current.enter;

    const CAMZ = 40;
    const hullAt = (rx, ry, rz, s, reach = 1e9) => {
      _e.set(rx, ry, rz); _m.makeRotationFromEuler(_e);
      let low = 1e9, max = -1e9, cx = 0, cy = 0, k = 1;
      let lowR = 1e9, cxR = 0, cyR = 0, kR = 1;
      for (const p of hull.current.pts) {
        const near = p.length() <= reach;
        _v.copy(p).applyMatrix4(_m);
        const kk = CAMZ / (CAMZ - _v.z * s);
        const q = _v.y * s * kk;
        if (q < low) { low = q; cx = _v.x * s; cy = _v.y * s; k = kk }
        if (near && q < lowR) { lowR = q; cxR = _v.x * s; cyR = _v.y * s; kR = kk }
        if (q > max) max = q;
      }
      return { low, max, cx, cy, k, h: max - low, cxR, cyR, kR, hasR: lowR < 1e8 };
    };

    const fit = (px) => (px * (import.meta.env.DEV && window.__gavelScale || 1) * wpu) / hull.current.ref;
    const seat = (rx, ry, rz, s, ax, ay, reach) => {
      const h = hullAt(rx, ry, rz, s, reach);
      const t = reach !== undefined && h.hasR ? { cx: h.cxR, cy: h.cyR, k: h.kR } : h;

      return { x: ax / t.k - t.cx, y: ay / t.k - t.cy, span: h.h };
    };

    const seatMid = (rx, ry, rz, s, ax, ay) => {
      const h = hullAt(rx, ry, rz, s);

      return { x: ax, y: ay / h.k - h.cy, span: h.h };
    };

    const perch = () => {
      const r = pGlyph.getBoundingClientRect();

      const pf = (import.meta.env.DEV && window.__gavelPerch) || [.96, 1.0];
      const p = toWorld(r.left + r.width * pf[0], r.top + r.height * pf[1]);

      let s = fit(clamp(r.height * .95, 19, 40));

      const lean = (import.meta.env.DEV && window.__gavelLean) || LEAN;
      const prx = .05, pry = (import.meta.env.DEV && window.__gavelPerchRy) || .1;
      let h, g;
      for (let i = 0; i < 6; i++) {
        g = seat(prx, pry, lean, s, p.x, p.y, TOUCH_R);
        h = hullAt(prx, pry, lean, s);

        if (vh / 2 - (g.y + h.max) / wpu >= 3) break;
        s *= .85;
      }
      return { ...g, s, span: h.h, rz: lean, rx: prx, ry: pry };
    };

    const currentWord = () => {
      if (!cyc) return null;
      const wrap = cyc.getBoundingClientRect();
      let best = null, near = 1e9;
      for (const w of cyc.querySelectorAll('.w')) {
        const r = w.getBoundingClientRect();
        const d = Math.abs(r.top - wrap.top);
        if (d < near) { near = d; best = r }
      }
      return near < wrap.height * .25 ? best : null;
    };

    const anchorHole = (again) => {
      if (!crater || (holeLeft.current != null && !again)) return;
      const host = crater.offsetParent;
      const wr = currentWord();
      if (!host || !wr) return;
      const hr = host.getBoundingClientRect();
      const w = crater.offsetWidth;
      let left = wr.right - hr.left + w * .13;
      left = Math.min(left, hr.right - w * .62);
      holeLeft.current = left;
      crater.style.left = Math.round(left) + 'px';

      crater.style.top = Math.round(wr.top + wr.height * .56 - hr.top - crater.offsetHeight / 2) + 'px';
      crater.style.bottom = 'auto';
    };

    let tg = null;
    let dbg = null;

    let rate = 8;
    let knockC = -1;
    let relNow = null;

    if (st.current.anchorNow) { st.current.anchorNow = false; anchorHole(!intro.current); }

    if (mode === 'crater' && clamp((window.scrollY - vh * .03) / (vh * .5)) < .08) anchorHole(true);

    if (mode === 'crater') {
      const cR = crater.getBoundingClientRect();

      const sG = fit(clamp(crater.offsetWidth * 1.2, 150, 250));
      const kV = Math.max(.001, kShown.current);
      const khV = Math.max(.001, khShown.current);
      const hole = holeRef.current = {
        cx: cR.left + cR.width / 2, cy: cR.top + cR.height / 2,
        hx: crater.offsetWidth * kV / 2, hy: crater.offsetHeight * kV * khV / 2,
      };

      if (st.current.struck == null && st.current.cue != null && c - st.current.cue >= TIP + FALL) {
        st.current.struck = st.current.enter;
        st.current.tear = tearRef.current = {
          fx: (hole.cx - cR.left) / Math.max(1, cR.width),
          fy: (hole.cy - cR.top) / Math.max(1, cR.height),
          k: kV, kh: khV,
        };
        intro.current = true;
        anchorHole();
        jolt(cyc, 'struck');
        jolt(crater, 'punch');
      }
      const torn = st.current.tear;

      const t0 = torn
        ? { cx: cR.left + torn.fx * cR.width, cy: cR.top + torn.fy * cR.height,
            hy: crater.offsetHeight * torn.kh * torn.k / 2, hw: crater.offsetWidth * torn.k }
        : { cx: hole.cx, cy: hole.cy, hy: hole.hy, hw: crater.offsetWidth * .88 };
      const ink = toWorld(t0.cx, t0.cy - t0.hy * .1);

      const lip = toWorld(t0.cx + t0.hw * .52, t0.cy + t0.hy * .38);
      const pk = perch();

      if (st.current.cue == null && !(import.meta.env.DEV && window.__gavelHold)) {
        const f = document.getElementById('fly2');
        const a = f && f.getAnimations && f.getAnimations()[0];
        if (a && a.currentTime != null) {
          const d = (a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming().delay) || 0;

          const flown = (+a.currentTime - d) / 1000;
          if (flown >= 0) {

            if (flown > TIP + FALL - .05) {
              st.current.cue = -1e4;
              st.current.uRel = 0;
              intro.current = true;
            } else st.current.cue = c - flown + LEAD;
          }
        }
        if (st.current.cue == null && c > HOLD) st.current.cue = c;
      }
      const rel = c - (st.current.cue == null ? Infinity : st.current.cue);
      relNow = rel;
      const IMP = TIP + FALL;
      const SETL = IMP + BOUNCE + SETTLE;

      if (rel > 0) intro.current = true;

      rate = rel < TIP ? 7 : rel < SETL ? 30 : 13;

      const uRaw = clamp((window.scrollY - vh * .03) / (vh * .5));
      uSm.current += (uRaw - uSm.current) * Math.min(1, dt * 15);
      if (Math.abs(uRaw - uSm.current) < .0004) uSm.current = uRaw;

      if (intro.current && rel < SETL) st.current.uRel = uSm.current;
      const u = clamp(uSm.current - (st.current.uRel == null ? uSm.current : st.current.uRel));

      landedRef.current = st.current.struck != null || rel >= SETL;
      st.current.yLast = window.scrollY;
      if (import.meta.env.DEV) {
        window.__gate = { uSm: +uSm.current.toFixed(3), uRel: st.current.uRel == null ? null : +st.current.uRel.toFixed(3),
          u: +u.toFixed(3), rel: isFinite(rel) ? +rel.toFixed(2) : rel, scr: Math.round(window.scrollY),
          landed: landedRef.current, struck: st.current.struck != null };
      }

      const open = rel < IMP ? 0 : easeOut(clamp((rel - IMP) / .26));
      setK(open * (1 + .3 * easeOut(clamp(u / .6))),
        open < .001 ? 1 : .34 + 1.15 * easeOut(clamp((u - .06) / .7)));
      let x, y, s, rx = .05, ry = .24, rz;
      let rigid = false;
      let tgHide = false;

      if (rel < 0) {

        ({ x, y } = pk); s = pk.s; rz = LEAN + Math.sin(t * 1.1) * .012;
      } else if (rel < TIP) {

        const q = rel / TIP; const k = q * (JOLT + (1 - JOLT) * q);
        s = pk.s; rz = LEAN - TIP_TURN * k;
        const p = seat(.05, .24, rz, s, pk.x + .05 * k, pk.y);
        x = p.x; y = p.y;
      } else if (rel < IMP) {

        const q = (rel - TIP) / FALL;
        const aim = seat(.05, .24, STRIKE, sG, ink.x, ink.y);
        s = lerp(pk.s, sG, clamp(q / .3));
        x = lerp(pk.x, aim.x, q);
        y = lerp(pk.y, aim.y, q * q);

        rz = TOPPLE + SWEEP * q;
        rx = .05; ry = .24;
      } else if (rel < IMP + BOUNCE) {

        const bu = (rel - IMP) / BOUNCE;
        const st2 = seat(.05, .24, STRIKE, sG, ink.x, ink.y);
        s = sG; x = st2.x; rx = .05; ry = .24;
        rz = STRIKE + Math.sin(Math.PI * bu) * .16;
        y = st2.y + sG * .8 * Math.sin(Math.PI * bu);

        rigid = true;
      } else if (rel < SETL) {

        const su = (rel - IMP - BOUNCE) / SETTLE; const k = easeInOut(su);
        s = sG; rz = lerpA(STRIKE, LIE_FLAT, k);
        rx = lerp(.05, REST_RX, k); ry = lerp(.24, REST_RY, k);

        const p0 = seat(.05, .24, STRIKE, sG, ink.x, ink.y);
        const p1 = seat(REST_RX, REST_RY, LIE_FLAT, sG, lip.x, lip.y);
        x = lerp(p0.x, p1.x, k);
        y = lerp(p0.y, p1.y, k) + s * Math.sin(k * Math.PI) * .16;
        rigid = true;
      } else {

        const DROP_S = .5;
        const dWant = inHero ? clamp((u - .42) / .5) : 1;

        const dPrev = st.current.dv == null ? dropRef.current : st.current.dv;
        const d = st.current.dv = dWant > dPrev
          ? Math.min(dWant, dPrev + dt / DROP_S)
          : Math.max(dWant, dPrev - dt * 2 / DROP_S);
        dropRef.current = d;
        const over = easeInOut(clamp(d / .46));

        const go = Math.pow(clamp((d - .44) / .56), 2);

        s = sG * (1 - .34 * go);

        rz = LIE_FLAT + .18 * go; rx = REST_RX; ry = REST_RY;

        const p = seat(REST_RX, REST_RY, LIE_FLAT, sG, lerp(lip.x, ink.x, over), lip.y);
        rigid = true;

        if (d <= .001) dropSpan.current = null;
        if (dropSpan.current == null) dropSpan.current = p.span / wpu + hole.hy * 2 + 30;
        const drop = go * dropSpan.current * wpu;
        dbg = { u: +u.toFixed(2), d: +d.toFixed(2), over: +over.toFixed(2), dropPx: Math.round(drop / wpu) };
        x = p.x; y = p.y - drop;

const sy = -(p.y - drop) / wpu + vh / 2;

        const under = sy > hole.cy + hole.hy + 24;
        if (hole.cy + hole.hy < 0 || under) {
          tgHide = true;

          if (go > .25) dropRef.current = .999;
        }
        if (import.meta.env.DEV) window.__sinkdbg = { sy: Math.round(sy), cy: Math.round(hole.cy), hy: Math.round(hole.hy),
          bottom: Math.round(hole.cy + hole.hy), off: hole.cy + hole.hy < 0, under };

        setSink(go > .001 ? hole : null);
      }
      tg = { x, y, s, rx, ry, rz, o: tgHide ? 0 : 1, snap: tgHide, rigid };

    }

    if (mode === 'block') {
      rate = 22;

      const layoutBox = (el) => {
        const p = el.offsetParent;
        const pr = p ? p.getBoundingClientRect() : { left: 0, top: 0 };
        return {
          left: pr.left + el.offsetLeft - (p ? p.clientLeft : 0),
          top: pr.top + el.offsetTop - (p ? p.clientTop : 0),
          width: el.offsetWidth, height: el.offsetHeight,
        };
      };
      const r = layoutBox(block);

      const sG = fit(clamp(r.width * .62, 130, 260));

      const top = r.top - 10;

      const hitPt = toWorld(r.left + r.width * BLOCK_AT, top);
      const restPt = hitPt;
      const pk = perch();

      const POSE = (import.meta.env.DEV && window.__pose) || {};
      const RZ = POSE.rz ?? REST_BLOCK;
      const RX = POSE.rx ?? REST_RX;
      const RY = POSE.ry ?? REST_RY;
      const rest = seatMid(RX, RY, RZ, sG, restPt.x, restPt.y);
      let x = rest.x, y = rest.y, s = sG, rx = RX, ry = RY, rz = RZ;
      let struck = false;

      if (c < TRAVEL) {

        const u = Math.pow(c / TRAVEL, 1.5);
        const aim = seatMid(.2, .6, STRIKE, sG, hitPt.x, hitPt.y);
        const qx = (a, pc, b) => (1 - u) * (1 - u) * a + 2 * u * (1 - u) * pc + u * u * b;
        s = lerp(pk.s, sG, u);
        rx = lerp(.05, .2, u); ry = lerp(.24, .6, u);
        x = qx(pk.x, aim.x, aim.x);
        y = qx(pk.y, pk.y, aim.y);
        rz = lerpA(LEAN, STRIKE, Math.pow(u, .8)) - Math.sin(u * Math.PI) * .3;
      } else if (c < TRAVEL + REBOUND) {

        const u = (c - TRAVEL) / REBOUND;
        s = sG; rx = lerp(.2, RX, u); ry = lerp(.6, RY, u);
        rz = lerpA(STRIKE, RZ, easeInOut(u));

        const p = seatMid(rx, ry, rz, s, hitPt.x, hitPt.y);
        x = p.x; y = p.y + sG * REBOUND_LIFT * Math.sin(Math.PI * u);
      } else {
        x = rest.x + Math.sin(t * .5) * .004;
        y = rest.y + Math.sin(t * .75) * .003;
      }

      const kc = st.current.knocked ? t - st.current.knocked : -1;
      knockC = kc;
      if (knock.current) {
        const idle = kc < 0 || kc >= KNOCK;

        if (c >= TRAVEL + REBOUND && idle) { st.current.knocked = t; knock.current = null }
      }
      if (kc >= 0 && kc < KNOCK) {

        const SRX = .2, SRY = .6;
        const lift = sG * .52;
        let lw;
        if (kc < KNOCK * .45) {

          const u = (v => v * v * (3 - 2 * v))(kc / (KNOCK * .45));
          rz = lerpA(RZ, STRIKE, u); rx = lerp(RX, SRX, u); ry = lerp(RY, SRY, u); lw = u;
        } else if (kc < KNOCK * .62) {
          const u = Math.pow((kc - KNOCK * .45) / (KNOCK * .17), 1.7);
          rz = STRIKE; rx = SRX; ry = SRY; lw = 1 - u;
          struck = kc >= KNOCK * .57 && st.current.knockedHit !== st.current.knocked;
        } else {
          const u = easeInOut((kc - KNOCK * .62) / (KNOCK * .38));
          rz = lerpA(STRIKE, RZ, u); rx = lerp(SRX, RX, u); ry = lerp(SRY, RY, u); lw = 0;
        }

        const p = seatMid(rx, ry, rz, sG, restPt.x, restPt.y);

        s = sG; x = p.x; y = p.y + lift * lw;
      }

      tg = { x, y, s, rx, ry, rz, o: 1, rigid: true };

      const arrived = c >= TRAVEL && st.current.struck !== st.current.enter;
      if (arrived || struck) {
        if (arrived) st.current.struck = st.current.enter;
        if (struck) st.current.knockedHit = st.current.knocked;
        jolt(block, 'strike');
        jolt(document.getElementById('shockRing'), 'go');
      }
    }

    if (!tg) {
      const p = perch();
      tg = {
        x: p.x + Math.sin(t * .9) * .004, y: p.y + Math.sin(t * 1.35) * .004,
        s: p.s, rx: p.rx, ry: p.ry, rz: p.rz + Math.sin(t * 1.1) * .02, o: 1,
      };
      setSink(null);
    }

    if (!cur.current) cur.current = { ...tg, o: 0 };

    if (tg.snap) { cur.current.o = 0; st.current.fade = false }
    if (cut) st.current.fade = true;

    if (cut && throughRef.current) cur.current.o = 0;
    let hold = false;
    if (st.current.fade) {
      cur.current.o = Math.max(0, cur.current.o - dt / CUT_OUT);
      if (cur.current.o > .02) hold = true;
      else { Object.assign(cur.current, tg, { o: 0 }); st.current.fade = false }
    }
    if (!hold) {

      const kf = Math.min(1, dt * rate);

      const kp = tg.rigid ? 1 : kf;
      cur.current.x += (tg.x - cur.current.x) * kp;
      cur.current.y += (tg.y - cur.current.y) * kp;

      if (tg.rigid) {
        cur.current.rx = tg.rx; cur.current.ry = tg.ry; cur.current.rz = tg.rz;
      } else {
        ['rx', 'ry'].forEach((k) => { cur.current[k] += (tg[k] - cur.current[k]) * kf });

        let want = tg.rz;
        while (want - cur.current.rz > Math.PI) want -= Math.PI * 2;
        while (want - cur.current.rz < -Math.PI) want += Math.PI * 2;
        cur.current.rz += (want - cur.current.rz) * kf;
      }
      cur.current.s += (tg.s - cur.current.s) * Math.min(1, dt * 14);
      cur.current.o += (tg.o - cur.current.o) * Math.min(1, dt * 9);
    }
    group.current.visible = cur.current.o > .02;
    Object.values(mats).forEach((m) => { m.opacity = cur.current.o });
    group.current.position.set(cur.current.x, cur.current.y, 0);
    group.current.scale.setScalar(cur.current.s);
    group.current.rotation.set(cur.current.rx, cur.current.ry, cur.current.rz);

    if (import.meta.env.DEV) {
      window.__gavel = {
        mode, c, enter: st.current.enter, t, dbg, knock: +knockC.toFixed(2),

        tg: [tg.x, tg.y, tg.s, tg.rx, tg.ry, tg.rz, tg.o],
        op: +cur.current.o.toFixed(3),
        impact: st.current.cue == null ? null : +(st.current.cue + TIP + FALL).toFixed(2),
        rel: relNow == null || !isFinite(relNow) ? null : +relNow.toFixed(2),
        hole: holeLeft.current == null ? null : Math.round(holeLeft.current),
        mouth: holeRef.current ? [Math.round(holeRef.current.cx), Math.round(holeRef.current.cy), Math.round(holeRef.current.hx)] : null,
        o: cur.current.o, s: cur.current.s,

        rx: cur.current.rx, ry: cur.current.ry, crz: cur.current.rz, srz: tg.rz,
        px: cur.current.x / wpu + vw / 2, py: -cur.current.y / wpu + vh / 2,

        touch: (() => {
          const h = hullAt(cur.current.rx, cur.current.ry, cur.current.rz, cur.current.s, TOUCH_R);
          return [Math.round((h.cxR + cur.current.x) / wpu + vw / 2),
            Math.round(-(h.cyR + cur.current.y) / wpu + vh / 2)];
        })(),
        marks: (() => {
          _e.set(cur.current.rx, cur.current.ry, cur.current.rz); _m.makeRotationFromEuler(_e);
          return [[1.55, 0], [-1.55, 0], [0, -2.4]].map(([qx, qy]) => {
            _v.set(qx, qy, 0).applyMatrix4(_m).multiplyScalar(cur.current.s);
            return [Math.round((_v.x + cur.current.x) / wpu + vw / 2), Math.round(-(_v.y + cur.current.y) / wpu + vh / 2)];
          });
        })(),
        box: (() => {
          _e.set(cur.current.rx, cur.current.ry, cur.current.rz); _m.makeRotationFromEuler(_e);

          let l = 1e9, r = -1e9, t = -1e9, b = 1e9;
          for (const q of hull.current.pts) {
            _v.copy(q).applyMatrix4(_m).multiplyScalar(cur.current.s);
            l = Math.min(l, _v.x); r = Math.max(r, _v.x);
            t = Math.max(t, -_v.y); b = Math.min(b, -_v.y);
          }
          const ox = cur.current.x / wpu + vw / 2, oy = -cur.current.y / wpu + vh / 2;
          return [Math.round(l / wpu + ox), Math.round(b / wpu + oy), Math.round(r / wpu + ox), Math.round(t / wpu + oy)];
        })(),
        long: Math.round(cur.current.s * hull.current.ref / wpu),
        hullN: hull.current.pts.length,
        hullBad: hull.current.pts.filter((p) => !isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)).length,
        hullRef: hull.current.ref,
        crz: cur.current.rz, srz: tg.rz, rx: cur.current.rx, ry: cur.current.ry,
        pxR: cur.current.x / wpu + vw / 2, pyR: -cur.current.y / wpu + vh / 2,
      };
    }
  });

  const { wood, woodLt, brass, dark } = mats;
  return (
    <group ref={group}>
      <mesh material={wood} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[.6, .6, 1.5, 48]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={brass} rotation-z={Math.PI / 2} position={[s * .66, 0, 0]}>
            <cylinderGeometry args={[.63, .63, .16, 48]} />
          </mesh>
          <mesh material={dark} rotation-z={Math.PI / 2} position={[s * 1.13, 0, 0]}>
            <cylinderGeometry args={[.5, .52, .42, 40]} />
          </mesh>
          <mesh material={brass} rotation-y={Math.PI / 2} position={[s * 1.33, 0, 0]}>
            <torusGeometry args={[.5, .045, 14, 44]} />
          </mesh>
        </group>
      ))}
      <mesh material={brass} position={[0, -.72, 0]}>
        <cylinderGeometry args={[.26, .3, .2, 24]} />
      </mesh>
      <mesh material={woodLt} position={[0, -2.08, 0]}>
        <cylinderGeometry args={[.17, .23, 2.5, 32]} />
      </mesh>
      {[-2.9, -3.18].map((y) => (
        <mesh key={y} material={brass} rotation-x={Math.PI / 2} position={[0, y, 0]}>
          <torusGeometry args={[.185, .035, 12, 32]} />
        </mesh>
      ))}
      <mesh material={dark} position={[0, -3.5, 0]}>
        <sphereGeometry args={[.24, 26, 18]} />
      </mesh>
    </group>
  );
}

export default function GavelCanvas() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  if (!DISPLAY_GAVEL) return null;
  return (<>
    <div id="gavelStage" className="on" style={{ opacity: ready ? 1 : 0 }}>

      <Canvas flat camera={{ fov: 28, near: .1, far: 200, position: [0, 0, 40] }}
        dpr={Math.min(3, ((typeof window !== 'undefined' && window.devicePixelRatio) || 1) * 1.5)}
        performance={{ min: 1 }}
        gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={.95} />
        <directionalLight color={0xFFEFCF} intensity={2.1} position={[6, 14, 18]} />
        <Gavel />
      </Canvas>
    </div>

    <div id="gavelTearRim" aria-hidden="true">
      <svg viewBox="0 0 120 46" preserveAspectRatio="none">
        <defs>
          <mask id="gmRimOnly" maskUnits="userSpaceOnUse" x="-6" y="-6" width="132" height="60">
            <rect x="-6" y="-6" width="132" height="60" fill="#fff" />
            <path d={TEAR_OUTLINE} fill="#000" />
          </mask>
        </defs>
        <g mask="url(#gmRimOnly)">
          <path d={TEAR_OUTLINE} transform="translate(0 2.4)" fill="rgba(38,28,8,.28)" />
          <path d={TEAR_OUTLINE} transform="translate(1 2.6)" fill="#D3C6A2" />
          <path d="M50 42 57 51 64 43Z" fill="#EFE7D2" stroke="rgba(27,36,50,.5)" strokeWidth=".5" />
        </g>
      </svg>
    </div>
  </>);
}
