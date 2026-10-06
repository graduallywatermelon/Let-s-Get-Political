import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { TEAR_OUTLINE } from '../hero/tearOutline';

export const DISPLAY_GAVEL = true;

const TEAR_MASK = 'url("data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 46" preserveAspectRatio="none">' +
  '<path d="' + TEAR_OUTLINE + '" fill="#fff"/></svg>') + '")';

const HOLD = 0.75;
const TIP = 0.4;
const FALL = 1.35;
const BOUNCE = 0.7;
const SETTLE = 1.1;
const IMPACT = HOLD + TIP + FALL;
const SETTLED = IMPACT + BOUNCE + SETTLE;
const TRAVEL = 1.25;
const RISE = 0.5;
const ROLL = 0.85;
const KNOCK = 0.95;
const CUT_OUT = .14;

const LEAN = Math.PI - .42;
const LIE_FLAT = 2.45;
const STRIKE = Math.PI / 2 + 0.1;

const TIP_TURN = .94;
const TOPPLE = LEAN - TIP_TURN;
const SWEEP = (STRIKE - TOPPLE) - Math.PI * 2;
const REST_BLOCK = Math.PI - 0.3;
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
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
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
  const knock = useRef(null);
  const maskY = useRef('');
  const kShown = useRef(-1);
  const holeLeft = useRef(null);
  const holeRef = useRef(null);
  const { camera, size } = useThree();

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
    const pts = [];
    g.traverse((m) => {
      if (!m.isMesh || !m.geometry) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox;
      m.updateWorldMatrix(true, false);
      const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      for (let i = 0; i < 8; i++) {
        pts.push(new THREE.Vector3(
          i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z,
        ).applyMatrix4(mat));
      }
    });
    let min = 1e9, max = -1e9;
    pts.forEach((p) => { min = Math.min(min, p.y); max = Math.max(max, p.y) });
    hull.current = { pts, ref: Math.max(1, max - min) };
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
        `linear-gradient(#000 0 ${f1(hole.cy - hole.hy)}px, rgba(0,0,0,0) ${f1(hole.cy - hole.hy)}px)`,
        TEAR_MASK,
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
    const setK = (k) => {
      if (!crater || Math.abs(k - kShown.current) < .004) return;
      kShown.current = k;
      crater.style.setProperty('--k', k.toFixed(3));
    };

    const heroR = hero && hero.getBoundingClientRect();
    const zoneR = zone && zone.getBoundingClientRect();
    const inHero = !!(heroR && crater) && heroR.bottom > vh * .35;
    const atBlock = !!(zoneR && block) && zoneR.top < vh * .88 && zoneR.bottom > vh * .08;
    const mode = inHero ? 'crater' : atBlock ? 'block' : 'perch';

    let cut = false;
    if (st.current.mode !== mode) {
      if (st.current.mode === 'crater' && !intro.current && t - st.current.enter > HOLD) intro.current = true;
      st.current = { mode, enter: t, struck: null, knocked: false, knockedHit: null };
      if (mode === 'crater') {
        st.current.anchorNow = true;
        document.body.classList.add('gavel-hold');
        if (intro.current) {
          st.current.enter = t - SETTLED;
          st.current.struck = st.current.enter;
        }
      }
      cut = true;
      knock.current = null;
      if (mode !== 'crater') { holeRef.current = null; setSink(null); }
    }
    const c = t - st.current.enter;

    const hullAt = (rx, ry, rz) => {
      _e.set(rx, ry, rz); _m.makeRotationFromEuler(_e);
      let min = 1e9, max = -1e9, cx = 0;
      for (const p of hull.current.pts) {
        _v.copy(p).applyMatrix4(_m);
        if (_v.y < min) { min = _v.y; cx = _v.x }
        if (_v.y > max) max = _v.y;
      }
      return { min, max, cx, h: max - min };
    };
    const fit = (px) => (px * (import.meta.env.DEV && window.__gavelScale || 1) * wpu) / hull.current.ref;
    const seat = (rx, ry, rz, s, ax, ay) => {
      const h = hullAt(rx, ry, rz);
      return { x: ax - h.cx * s, y: ay - h.min * s, span: h.h * s };
    };

    const perch = () => {
      const r = pGlyph.getBoundingClientRect();
      const s = fit(clamp(r.height * .95, 22, 30));
      const p = toWorld(r.right - r.width * .16, r.top + r.height * .42);
      return { ...seat(.05, .24, LEAN, s, p.x, p.y), s, rz: LEAN, rx: .05, ry: .24 };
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
    let knockC = -1;

    if (st.current.anchorNow) { st.current.anchorNow = false; anchorHole(!intro.current); }
    if (mode === 'crater' && clamp((window.scrollY - vh * .03) / (vh * .5)) < .08) anchorHole(true);

    if (mode === 'crater') {
      const cR = crater.getBoundingClientRect();
      const sG = fit(clamp(crater.offsetWidth * .68, 92, 208));
      const kV = Math.max(.001, kShown.current);
      const hole = holeRef.current = {
        cx: cR.left + cR.width / 2, cy: cR.top + cR.height / 2,
        hx: crater.offsetWidth * kV / 2, hy: crater.offsetHeight * kV / 2,
      };
      const ink = toWorld(hole.cx, hole.cy - hole.hy * .1);
      const tearRim = crater.offsetWidth * .78 / 2;
      const lip = toWorld(hole.cx + tearRim * .62, hole.cy - hole.hy * .1);
      const pk = perch();
      const u = clamp((window.scrollY - vh * .03) / (vh * .5));

      setK(c < IMPACT ? 0 : (.78 + .57 * easeOut(clamp(u / .45))) * easeOut(clamp((c - IMPACT) / .26)));
      let x, y, s, rx = .05, ry = .24, rz;

      if (c < HOLD) {
        ({ x, y } = pk); s = pk.s; rz = LEAN + Math.sin(t * 1.1) * .012;
      } else if (c < HOLD + TIP) {
        const q = (c - HOLD) / TIP; const k = q * q;
        s = pk.s; rz = LEAN - TIP_TURN * k;
        const p = seat(.05, .24, rz, s, pk.x + .05 * k, pk.y);
        x = p.x; y = p.y;
      } else if (c < IMPACT) {
        const q = (c - HOLD - TIP) / FALL;
        const aim = seat(.05, .24, STRIKE, sG, ink.x, ink.y);
        s = lerp(pk.s, sG, clamp(q / .3));
        x = lerp(pk.x, aim.x, q);
        y = lerp(pk.y, aim.y, q * q);
        rz = TOPPLE + SWEEP * q;
        rx = .05; ry = .24;
      } else if (c < IMPACT + BOUNCE) {
        const bu = (c - IMPACT) / BOUNCE;
        const st2 = seat(.05, .24, STRIKE, sG, ink.x, ink.y);
        s = sG; x = st2.x; rx = .05; ry = .24;
        rz = STRIKE + Math.sin(Math.PI * bu) * .16;
        y = st2.y + sG * .8 * Math.sin(Math.PI * bu);
      } else if (c < IMPACT + BOUNCE + SETTLE) {
        const su = (c - IMPACT - BOUNCE) / SETTLE; const k = easeInOut(su);
        s = sG; rz = lerpA(STRIKE, LIE_FLAT, k);
        rx = lerp(.05, 1.02, k); ry = lerp(.24, .34, k);
        const p = seat(rx, ry, rz, s, lerp(ink.x, lip.x, k), lerp(ink.y, lip.y, k));
        x = p.x; y = p.y + s * Math.sin(k * Math.PI) * .16;
      } else {
        const d = clamp((u - .42) / .5);
        const k = easeInOut(d);
        s = sG;
        rz = lerpA(LIE_FLAT, DIVE, k); rx = lerp(1.02, .34, k); ry = lerp(.34, .22, k);
        const p = seat(rx, ry, rz, s, lerp(lip.x, ink.x, easeOut(clamp(d / .55))), lip.y);
        const go = Math.pow(clamp((d - .05) / .95), 1.6);
        const drop = (k * hole.hy * .9 + go * (p.span / wpu + hole.hy * 1.8 + 20)) * wpu;
        dbg = { u: +u.toFixed(2), d: +d.toFixed(2), dropPx: Math.round(drop / wpu) };
        x = p.x; y = p.y - drop;
        setSink(go > 0 ? hole : null);
      }
      tg = { x, y, s, rx, ry, rz, o: 1 };

      if (c >= IMPACT && st.current.struck !== st.current.enter) {
        st.current.struck = st.current.enter;
        intro.current = true;
        anchorHole();
        jolt(cyc, 'struck');
        jolt(crater, 'punch');
        document.body.classList.add('wordlit');
      }
    }

    if (mode === 'block') {
      const r = block.getBoundingClientRect();
      const sG = fit(clamp(r.width * .62, 130, 260));
      const top = r.top - 3;
      const hitPt = toWorld(r.left + r.width * BLOCK_AT, top);
      const restPt = hitPt;
      const pk = perch();
      const rest = seat(.2, .6, REST_BLOCK, sG, restPt.x, restPt.y);
      let x = rest.x, y = rest.y, s = sG, rx = .2, ry = .6, rz = REST_BLOCK;
      let struck = false;

      if (c < TRAVEL) {
        const u = Math.pow(c / TRAVEL, 1.5);
        const aim = seat(.2, .6, STRIKE, sG, hitPt.x, hitPt.y);
        const qx = (a, pc, b) => (1 - u) * (1 - u) * a + 2 * u * (1 - u) * pc + u * u * b;
        s = lerp(pk.s, sG, u);
        rx = lerp(.05, .2, u); ry = lerp(.24, .6, u);
        x = qx(pk.x, aim.x, aim.x);
        y = qx(pk.y, pk.y, aim.y);
        rz = lerpA(LEAN, STRIKE, Math.pow(u, .8)) - Math.sin(u * Math.PI) * .3;
      } else if (c < TRAVEL + RISE) {
        const u = (c - TRAVEL) / RISE;
        const aim = seat(.2, .6, STRIKE, sG, hitPt.x, hitPt.y);
        x = aim.x; s = sG; rx = .2; ry = .6;
        rz = STRIKE + Math.sin(u * Math.PI) * .14;
        y = aim.y + sG * .75 * Math.sin(Math.PI * u);
      } else if (c < TRAVEL + RISE + ROLL) {
        const u = easeInOut((c - TRAVEL - RISE) / ROLL);
        const aim = seat(.2, .6, STRIKE, sG, hitPt.x, hitPt.y);
        s = sG; rx = .2; ry = .6; rz = lerpA(STRIKE, REST_BLOCK, u);
        const p = seat(rx, ry, rz, s, lerp(aim.x, rest.x, u), lerp(aim.y, rest.y, u));
        x = p.x; y = p.y + s * Math.sin(u * Math.PI) * .1;
      } else {
        x = rest.x + Math.sin(t * .5) * .004;
        y = rest.y + Math.sin(t * .75) * .003;
      }

      const kc = st.current.knocked ? t - st.current.knocked : -1;
      knockC = kc;
      if (knock.current) {
        const idle = kc < 0 || kc >= KNOCK;
        if (c >= TRAVEL + RISE + ROLL && idle) { st.current.knocked = t; knock.current = null }
      }
      if (kc >= 0 && kc < KNOCK) {
        const aim = seat(.2, .6, STRIKE, sG, restPt.x, restPt.y);
        s = sG; x = aim.x; rx = .2; ry = .6;
        const lift = sG * 1.1;
        if (kc < KNOCK * .45) {
          const u = easeOut(kc / (KNOCK * .45));
          rz = lerpA(REST_BLOCK, STRIKE, u);
          y = lerp(rest.y, aim.y, u) + lift * u;
        } else if (kc < KNOCK * .62) {
          const u = Math.pow((kc - KNOCK * .45) / (KNOCK * .17), 1.7);
          rz = STRIKE;
          y = lerp(rest.y + lift, aim.y, u);
          struck = kc >= KNOCK * .57 && st.current.knockedHit !== st.current.knocked;
        } else {
          const u = easeInOut((kc - KNOCK * .62) / (KNOCK * .38));
          rz = lerpA(STRIKE, REST_BLOCK, u);
          y = lerp(aim.y, rest.y, u);
        }
      }

      tg = { x, y, s, rx, ry, rz, o: 1 };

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
    if (cut) st.current.fade = true;
    let hold = false;
    if (st.current.fade) {
      cur.current.o = Math.max(0, cur.current.o - dt / CUT_OUT);
      if (cur.current.o > .02) hold = true;
      else { Object.assign(cur.current, tg, { o: 0 }); st.current.fade = false }
    }
    if (!hold) {
      const rate = mode === 'crater' ? (c < HOLD + TIP ? 7 : c < SETTLED ? 30 : 11) : mode === 'block' ? 22 : 8;
      const kf = Math.min(1, dt * rate);
      ['x', 'y', 'rx', 'ry', 'rz'].forEach((k) => { cur.current[k] += (tg[k] - cur.current[k]) * kf });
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
        impact: IMPACT,
        hole: holeLeft.current == null ? null : Math.round(holeLeft.current),
        mouth: holeRef.current ? [Math.round(holeRef.current.cx), Math.round(holeRef.current.cy), Math.round(holeRef.current.hx)] : null,
        o: cur.current.o, s: cur.current.s,
        px: Math.round(cur.current.x / wpu + vw / 2), py: Math.round(-cur.current.y / wpu + vh / 2),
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
    const now = () => document.body.classList.add('wordlit');
    if (window.scrollY > window.innerHeight * .3) now();
    const id = requestAnimationFrame(() => setReady(true));
    const lit = setTimeout(now, 3200);
    return () => { cancelAnimationFrame(id); clearTimeout(lit) };
  }, []);
  if (!DISPLAY_GAVEL) return null;
  return (<>
    <div id="gavelStage" className="on" style={{ opacity: ready ? 1 : 0 }}>
      <Canvas flat camera={{ fov: 28, near: .1, far: 200, position: [0, 0, 40] }} dpr={[1, Math.min(devicePixelRatio, 1.8)]} gl={{ antialias: true, alpha: true }}>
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
