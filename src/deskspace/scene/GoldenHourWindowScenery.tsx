import { memo, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import { getRgbGlowTexture } from "./proceduralTextures";

const WINDOW_VERT_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalView;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vec3 worldView = cameraPosition - worldPos.xyz;
    // Transform view vector into window-local space via orthonormal basis (WebGL1 & WebGL2 safe)
    vLocalView = normalize(vec3(
      dot(worldView, modelMatrix[0].xyz),
      dot(worldView, modelMatrix[1].xyz),
      dot(worldView, modelMatrix[2].xyz)
    ));
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WINDOW_FRAG_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBrightness;
  uniform float uToon;
  varying vec2 vUv;
  varying vec3 vLocalView;

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec2 p) {
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    float v = 0.54 * noise2d(p);
    p = rot * p * 2.04 + vec2(13.7, 29.3);
    v += 0.30 * noise2d(p);
    p = rot * p * 2.02 + vec2(7.1, 19.5);
    v += 0.16 * noise2d(p);
    return v;
  }

  // Evaluate a procedural skyline tier with stepped setbacks, antennas, and lit windows
  vec4 sampleCityLayer(
    vec2 uv,
    float scaleX,
    float seed,
    float baseH,
    float varH,
    vec3 darkCol,
    vec3 rimCol,
    vec2 sunPos,
    float windowDensity,
    float time
  ) {
    float xCell = floor(uv.x * scaleX);
    float xLocal = fract(uv.x * scaleX);

    float r0 = hash11(xCell + seed * 17.3);
    float r1 = hash11(xCell + seed * 43.1 + 5.7);
    float r2 = hash11(xCell + seed * 89.7 + 11.2);

    // Slight gap variation between buildings
    float gapL = 0.04 + r2 * 0.07;
    float gapR = 0.96 - (1.0 - r2) * 0.06;
    float inSpan = step(gapL, xLocal) * step(xLocal, gapR);

    // Building height with occasional stepped upper setback
    float h = baseH + pow(max(0.0001, r0), 1.25) * varH;
    float hasSetback = step(0.55, r1);
    float inCore = step(gapL + 0.16, xLocal) * step(xLocal, gapR - 0.16);
    h += hasSetback * inCore * (0.025 + r2 * 0.045);

    // Occasional rooftop water tank / penthouse box
    float inPent = step(0.42, xLocal) * step(xLocal, 0.62);
    h += step(0.72, r2) * inPent * 0.022;

    float aaY = 0.0028;
    float bodyMask = inSpan * (1.0 - smoothstep(h - aaY, h + aaY, uv.y));

    if (bodyMask < 0.001) {
      return vec4(0.0);
    }

    // Subtle vertical facade gradient + sunset edge rim light facing the sun
    float hFrac = clamp(uv.y / max(0.01, h), 0.0, 1.0);
    vec3 col = mix(darkCol * 0.72, darkCol, hFrac);

    // Rim lighting on the building side facing the sun
    float sunSide = sign(sunPos.x - uv.x);
    float edgeDist = sunSide < 0.0 ? abs(xLocal - gapL) : abs(gapR - xLocal);
    float sunProximity = exp(-abs(uv.x - sunPos.x) * 2.2);
    float rim = exp(-edgeDist * 18.0) * (0.28 + 0.72 * hFrac) * (0.35 + 0.65 * sunProximity);
    col += rimCol * rim * 0.42;

    // Subtle warm roof ridge highlight
    float roofRim = smoothstep(h - 0.012, h, uv.y) * (0.25 + 0.75 * sunProximity);
    col += rimCol * roofRim * 0.3;

    // Lit apartment windows grid inside building interior
    float innerX = (xLocal - gapL) / max(0.05, gapR - gapL);
    if (innerX > 0.12 && innerX < 0.88 && uv.y > 0.06 && uv.y < h - 0.022) {
      vec2 winGrid = vec2(innerX * (3.0 + floor(r1 * 2.0)), uv.y * 44.0);
      vec2 wId = floor(winGrid);
      vec2 wF = fract(winGrid);
      float wRand = hash12(wId + vec2(xCell * 7.3, seed * 19.1));
      float wShape =
        step(0.24, wF.x) * step(wF.x, 0.76) *
        step(0.26, wF.y) * step(wF.y, 0.74);

      if (wRand > (1.0 - windowDensity) && wShape > 0.5) {
        float warmOrCool = hash12(wId * 3.1 + seed);
        vec3 winCol = mix(
          vec3(1.0, 0.78, 0.44),
          vec3(1.0, 0.91, 0.72),
          smoothstep(0.15, 0.85, warmOrCool)
        );
        // Occasional soft cool screen/TV glow in a distant apartment
        if (warmOrCool > 0.91) {
          winCol = vec3(0.62, 0.86, 1.0);
        }
        float twinkle = 0.78 + 0.22 * sin(time * (0.9 + wRand * 1.4) + wRand * 41.0);
        float glowStrength = (0.65 + 0.35 * fract(wRand * 17.0)) * twinkle;
        col = mix(col, winCol * (1.05 * glowStrength), 0.92);
      }
    }

    return vec4(col, bodyMask);
  }

  void main() {
    vec2 uv = vUv;
    // Smooth clamped parallax offset from view ray through window glass
    vec2 par = clamp(vLocalView.xy / max(0.35, abs(vLocalView.z)), vec2(-0.85), vec2(0.85));

    // Sun position in sky UV space (with gentle deep-sky parallax)
    vec2 skyUv = uv - par * 0.022;
    vec2 sunPos = vec2(0.38, 0.43);

    // 1. Rich Atmospheric Twilight-to-Golden-Hour Sky Gradient
    vec3 zenithCol = vec3(0.075, 0.095, 0.21);
    vec3 upperMidCol = vec3(0.27, 0.16, 0.34);
    vec3 lowerMidCol = vec3(0.76, 0.34, 0.33);
    vec3 horizonCol = vec3(1.0, 0.67, 0.35);

    vec3 sky = mix(horizonCol, lowerMidCol, smoothstep(0.22, 0.54, skyUv.y));
    sky = mix(sky, upperMidCol, smoothstep(0.48, 0.78, skyUv.y));
    sky = mix(sky, zenithCol, smoothstep(0.72, 1.02, skyUv.y));

    // Aspect-corrected vector from sun
    vec2 dSun = vec2((skyUv.x - sunPos.x) * 1.11, skyUv.y - sunPos.y);
    float sunDist = length(dSun);

    // Mie solar scattering glow + crisp warm solar disc
    float wideGlow = exp(-sunDist * 2.5) * 0.55;
    float tightGlow = exp(-sunDist * 9.5) * 0.65;
    float sunDisc = 1.0 - smoothstep(0.055, 0.068, sunDist);
    sky += vec3(1.0, 0.56, 0.24) * wideGlow;
    sky += vec3(1.0, 0.84, 0.56) * tightGlow;
    sky = mix(sky, vec3(1.0, 0.97, 0.86), sunDisc * 0.95);

    // 2. Crisp Twinkling Twilight Stars in Upper Sky
    float starMask = smoothstep(0.56, 0.92, skyUv.y);
    if (starMask > 0.01) {
      vec2 starGrid = skyUv * vec2(26.0, 22.0);
      vec2 sId = floor(starGrid);
      vec2 sF = fract(starGrid) - 0.5;
      float sr = hash12(sId + 19.7);
      if (sr > 0.78) {
        vec2 jitter = (vec2(hash12(sId + 3.1), hash12(sId + 8.9)) - 0.5) * 0.58;
        vec2 sd = sF - jitter;
        float d2 = dot(sd, sd);
        float twinkle = 0.58 + 0.42 * sin(uTime * (1.3 + sr * 1.6) + sr * 43.0);
        float core = smoothstep(0.016, 0.0005, d2);
        float flare = (sr > 0.93)
          ? exp(-abs(sd.x) * 24.0 - abs(sd.y) * 5.5) + exp(-abs(sd.y) * 24.0 - abs(sd.x) * 5.5)
          : 0.0;
        vec3 starCol = mix(vec3(0.84, 0.9, 1.0), vec3(1.0, 0.92, 0.78), fract(sr * 11.3));
        sky += starCol * (core + flare * 0.35) * twinkle * starMask * 0.88;
      }
    }

    // 3. Volumetric Painterly FBM Clouds (2 depth tiers, sun-lit from below)
    vec2 cloudUvFar = uv - par * 0.04;
    float cBandFar = smoothstep(0.42, 0.62, cloudUvFar.y) * (1.0 - smoothstep(0.82, 0.99, cloudUvFar.y));
    vec2 cPosFar = vec2(cloudUvFar.x * 3.1 + uTime * 0.012, cloudUvFar.y * 5.2);
    float cWarpFar = fbm3(cPosFar + vec2(3.1, 1.7));
    float cDensFar = fbm3(cPosFar + vec2(cWarpFar * 0.7, -cWarpFar * 0.35));
    float cloudFar = smoothstep(0.49, 0.76, cDensFar) * cBandFar;

    // Sample slightly toward the sun to compute warm golden under-lighting
    vec2 toSun = sunPos - cloudUvFar;
    vec2 toSunDir = toSun / max(0.001, length(toSun));
    float cDensLit = fbm3(cPosFar + vec2(cWarpFar * 0.7, -cWarpFar * 0.35) + toSunDir * 0.14);
    float rimLightFar = clamp((cDensFar - cDensLit) * 2.4 + 0.45, 0.0, 1.0);
    vec3 cloudShadowCol = vec3(0.24, 0.15, 0.29);
    vec3 cloudLitCol = mix(vec3(0.98, 0.56, 0.38), vec3(1.0, 0.84, 0.56), exp(-sunDist * 1.9));
    vec3 cloudColFar = mix(cloudShadowCol, cloudLitCol, rimLightFar * (0.45 + 0.55 * exp(-sunDist * 1.4)));
    sky = mix(sky, cloudColFar, cloudFar * 0.62);

    // Closer softer wispy clouds
    vec2 cloudUvNear = uv - par * 0.062;
    float cBandNear = smoothstep(0.50, 0.70, cloudUvNear.y) * (1.0 - smoothstep(0.88, 1.0, cloudUvNear.y));
    vec2 cPosNear = vec2(cloudUvNear.x * 2.4 + uTime * 0.02 + 9.4, cloudUvNear.y * 6.4);
    float cDensNear = fbm3(cPosNear);
    float cloudNear = smoothstep(0.55, 0.80, cDensNear) * cBandNear;
    vec3 cloudColNear = mix(vec3(0.32, 0.18, 0.32), vec3(1.0, 0.72, 0.46), exp(-sunDist * 1.6));
    sky = mix(sky, cloudColNear, cloudNear * 0.46);

    vec3 col = sky;

    // 4. Distant Atmospheric Mountain / Hill Ridge (Parallax Depth 1)
    vec2 hillUv = uv - par * 0.048;
    float hillRidge =
      0.34
      + sin(hillUv.x * 4.4 + 0.4) * 0.036
      + sin(hillUv.x * 9.8 - 1.1) * 0.014
      + (fbm3(vec2(hillUv.x * 6.0, 1.2)) - 0.5) * 0.032;
    float hillMask = 1.0 - smoothstep(hillRidge - 0.004, hillRidge + 0.004, hillUv.y);
    vec3 hillCol = mix(vec3(0.28, 0.17, 0.30), vec3(0.52, 0.31, 0.36), exp(-abs(hillUv.x - sunPos.x) * 2.1));
    // Soft warm atmospheric haze over distant hills
    hillCol = mix(hillCol, vec3(0.88, 0.52, 0.38), smoothstep(0.14, 0.38, hillUv.y) * 0.28);
    col = mix(col, hillCol, hillMask);

    // 5. Far Hazy City Skyline Tier (Parallax Depth 2)
    vec2 farCityUv = uv - par * 0.068;
    vec4 farCity = sampleCityLayer(
      farCityUv,
      13.0,
      1.0,
      0.24,
      0.21,
      vec3(0.20, 0.13, 0.25),
      vec3(0.95, 0.58, 0.38),
      sunPos,
      0.16,
      uTime
    );
    // Atmospheric sunset mist over far city base
    float farMist = exp(-max(0.0, farCityUv.y - 0.14) * 5.0) * 0.34;
    vec3 farCityCol = mix(farCity.rgb, vec3(0.92, 0.54, 0.36), farMist);
    col = mix(col, farCityCol, farCity.a * 0.92);

    // 6. Mid-Ground Crisp Twilight Skyline Tier (Parallax Depth 3)
    vec2 nearCityUv = uv - par * 0.098;
    vec4 nearCity = sampleCityLayer(
      nearCityUv,
      8.5,
      3.7,
      0.16,
      0.29,
      vec3(0.11, 0.085, 0.165),
      vec3(1.0, 0.66, 0.38),
      sunPos,
      0.28,
      uTime
    );
    col = mix(col, nearCity.rgb, nearCity.a);

    // Radio tower spire + slow pulsing red aviation beacon on right-side tower
    vec2 mastBase = vec2(0.705, 0.445);
    float mastTopY = 0.635;
    float mastXDist = abs(nearCityUv.x - mastBase.x);
    float inMastY = step(mastBase.y, nearCityUv.y) * step(nearCityUv.y, mastTopY);
    float mastMask = (1.0 - smoothstep(0.0022, 0.0044, mastXDist)) * inMastY;
    col = mix(col, vec3(0.12, 0.09, 0.16), mastMask * 0.95);

    vec2 beaconPos = vec2(mastBase.x, mastTopY + 0.004);
    float bDist = length(vec2((nearCityUv.x - beaconPos.x) * 1.11, nearCityUv.y - beaconPos.y));
    float bPulse = pow(max(0.0001, 0.5 + 0.5 * sin(uTime * 2.3)), 2.4);
    float bCore = 1.0 - smoothstep(0.004, 0.009, bDist);
    float bHalo = exp(-bDist * 26.0) * (0.22 + 0.78 * bPulse);
    col += vec3(1.0, 0.22, 0.22) * (bCore * (0.45 + 0.55 * bPulse) + bHalo * 0.72);

    // Subtle warm golden mist rising from street level behind the foreground roof
    float streetGlow = exp(-max(0.0, nearCityUv.y - 0.08) * 9.0) * 0.22;
    col += vec3(0.95, 0.52, 0.26) * streetGlow;

    // 7. Foreground Pitched Rooftop & Chimney Silhouette (Parallax Depth 4)
    vec2 roofUv = uv - par * 0.135;
    // Left gable roof peak around x=0.22, right pitched roof around x=0.80
    float leftGable = 0.215 - abs(roofUv.x - 0.22) * 0.56;
    float rightRoof = 0.175 - abs(roofUv.x - 0.80) * 0.42;
    float roofH = max(0.08, max(leftGable, rightRoof));
    // Cozy brick chimney on left roof slope
    float inChimney = step(0.08, roofUv.x) * step(roofUv.x, 0.135);
    float chimneyH = 0.225;
    float fgH = max(roofH, inChimney * chimneyH);
    float fgMask = 1.0 - smoothstep(fgH - 0.003, fgH + 0.003, roofUv.y);
    float fgRim = smoothstep(fgH - 0.011, fgH, roofUv.y) * fgMask * (0.35 + 0.65 * exp(-abs(roofUv.x - sunPos.x) * 1.8));
    vec3 fgCol = vec3(0.055, 0.042, 0.078) + vec3(0.92, 0.52, 0.28) * fgRim * 0.35;
    col = mix(col, fgCol, fgMask);

    // 8. Subtle Window Glass Diagonal Sheen & Recessed Frame Shadow Vignette
    float sheenCoord = (uv.x * 0.85 + uv.y * 0.55);
    float glassSheen =
      exp(-pow((sheenCoord - 0.58) * 9.0, 2.0)) * 0.055 +
      exp(-pow((sheenCoord - 0.76) * 16.0, 2.0)) * 0.032;
    col += vec3(1.0, 0.90, 0.76) * glassSheen;

    // Soft ambient occlusion near the 4 inner timber frame edges
    vec2 edgeDist = min(uv, 1.0 - uv);
    float frameAo = smoothstep(0.0, 0.085, min(edgeDist.x, edgeDist.y));
    col *= mix(0.68, 1.0, frameAo);

    // Filmic highlight roll-off + gentle toon contrast lift + dither (zero banding)
    col *= uBrightness * mix(1.0, 1.06, uToon);
    col = col / (1.0 + col * 0.16);
    float dither = (hash12(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
    col = max(vec3(0.0), col + dither);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const SUNBEAM_VERT_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewWorld;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewWorld = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SUNBEAM_FRAG_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSeed;
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vViewWorld;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // Soft horizontal bell curve + smooth vertical dissipation from window down to floor
    float xFade = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
    xFade = pow(max(0.0001, xFade), 1.75);
    float yTop = smoothstep(1.0, 0.86, vUv.y);
    float yBot = smoothstep(0.0, 0.62, vUv.y);

    // Organic animated volumetric light-shaft streaks
    float streak1 = noise2d(vec2(vUv.x * 7.5 + uSeed, vUv.y * 1.4 - uTime * 0.07));
    float streak2 = noise2d(vec2(vUv.x * 13.0 - uSeed * 1.7, vUv.y * 2.2 - uTime * 0.11));
    float streaks = 0.62 + 0.38 * (streak1 * 0.65 + streak2 * 0.35);

    // Soft grazing-angle fade so beam planes never look like hard flat cards from the side
    float ndv = abs(dot(normalize(vNormalWorld), normalize(vViewWorld)));
    float angleFade = smoothstep(0.08, 0.52, ndv);

    float breathe = 0.88 + 0.12 * sin(uTime * 0.55 + uSeed * 2.1);
    float alpha = xFade * yTop * yBot * streaks * angleFade * breathe * uOpacity;
    vec3 col = mix(vec3(1.0, 0.74, 0.42), vec3(1.0, 0.90, 0.68), vUv.y * 0.75);
    gl_FragColor = vec4(col, alpha);
  }
`;

export const GoldenHourWindowScenery = memo(function GoldenHourWindowScenery({
  wallBackZ,
  wallLeftX,
  isBlueprint,
  isToon,
  isLowEnd,
  reducedMotion,
}: {
  wallBackZ: number;
  wallLeftX: number;
  isBlueprint: boolean;
  isToon: boolean;
  isLowEnd: boolean;
  reducedMotion: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const glowTex = useMemo(() => getRgbGlowTexture(), []);

  const windowUniforms = useMemo(
    () => ({
      uTime: { value: 4.2 },
      uBrightness: { value: 1.08 },
      uToon: { value: isToon ? 1.0 : 0.0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const beamUniformsList = useMemo(
    () =>
      [0.4, 2.3, 4.7].map((seed) => ({
        uTime: { value: 0 },
        uOpacity: { value: isToon ? 0.095 : 0.145 },
        uSeed: { value: seed },
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const { fairyWireGeo, fairyBulbPositions } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, 0.462, 0.088),
      new THREE.Vector3(-0.28, 0.368, 0.095),
      new THREE.Vector3(0, 0.452, 0.088),
      new THREE.Vector3(0.28, 0.368, 0.095),
      new THREE.Vector3(0.56, 0.462, 0.088),
    ]);
    const geo = new THREE.TubeGeometry(curve, 36, 0.0022, 6, false);
    const pts: Array<[number, number, number]> = [];
    const bulbCount = 9;
    for (let i = 0; i < bulbCount; i++) {
      const u = 0.07 + (i / (bulbCount - 1)) * 0.86;
      const p = curve.getPoint(u);
      pts.push([p.x, p.y - 0.01, p.z + 0.004]);
    }
    return { fairyWireGeo: geo, fairyBulbPositions: pts };
  }, []);

  const beamDustGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = 22;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = (i * 0.6180339) % 1;
      const v = (i * 0.381966 + 0.17) % 1;
      const w = (i * 0.754877 + 0.41) % 1;
      positions[i * 3] = -0.96 + u * 0.68 + (v - 0.5) * 0.22;
      positions[i * 3 + 1] = 1.48 - u * 0.96 + (w - 0.5) * 0.18;
      positions[i * 3 + 2] = wallBackZ + 0.14 + u * 0.72 + (v - 0.5) * 0.2;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [wallBackZ]);

  useEffect(() => {
    return () => {
      fairyWireGeo.dispose();
      beamDustGeo.dispose();
    };
  }, [fairyWireGeo, beamDustGeo]);

  const windowMatRef = useRef<THREE.ShaderMaterial>(null);
  const beamMatRefs = useRef<Array<THREE.ShaderMaterial | null>>([]);
  const leftCurtainRef = useRef<THREE.Group>(null);
  const rightCurtainRef = useRef<THREE.Group>(null);
  const fairyHaloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const beamDustRef = useRef<THREE.Points>(null);

  useEffect(() => {
    if (windowMatRef.current) {
      windowMatRef.current.uniforms.uToon!.value = isToon ? 1.0 : 0.0;
    }
    const op = isToon ? 0.095 : 0.145;
    for (const mat of beamMatRefs.current) {
      if (mat) mat.uniforms.uOpacity!.value = op;
    }
    invalidate();
  }, [isToon, invalidate]);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime;

    if (!isBlueprint) {
      if (windowMatRef.current) {
        windowMatRef.current.uniforms.uTime!.value = 4.2 + t;
      }
      for (let i = 0; i < beamMatRefs.current.length; i++) {
        const mat = beamMatRefs.current[i];
        if (mat) mat.uniforms.uTime!.value = t;
      }
      for (let i = 0; i < fairyBulbPositions.length; i++) {
        const mat = fairyHaloMatRefs.current[i];
        if (mat) {
          mat.opacity = 0.38 + 0.24 * Math.sin(t * 2.1 + i * 1.35);
        }
      }
      if (beamDustRef.current) {
        beamDustRef.current.position.y = Math.sin(t * 0.48) * 0.028;
        beamDustRef.current.position.x = Math.cos(t * 0.32) * 0.018;
      }
    }

    if (leftCurtainRef.current) {
      leftCurtainRef.current.rotation.z = Math.sin(t * 0.85) * 0.022;
      leftCurtainRef.current.rotation.x = Math.sin(t * 0.62 + 0.6) * 0.018;
    }
    if (rightCurtainRef.current) {
      rightCurtainRef.current.rotation.z = Math.cos(t * 0.78 + 0.9) * 0.022;
      rightCurtainRef.current.rotation.x = Math.sin(t * 0.58 + 1.4) * 0.016;
    }
  });

  return (
    <group>
      {/* Recessed Shadow-Box Window on Back Wall */}
      <group position={[-0.98, 1.44, wallBackZ + 0.008]}>
        {/* 4-sided hollow dark timber outer frame */}
        <mesh position={[0, 0.4, 0.032]} castShadow>
          <boxGeometry args={[0.94, 0.06, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.4, 0.032]} castShadow>
          <boxGeometry args={[0.94, 0.06, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>
        <mesh position={[-0.44, 0, 0.032]} castShadow>
          <boxGeometry args={[0.06, 0.74, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>
        <mesh position={[0.44, 0, 0.032]} castShadow>
          <boxGeometry args={[0.06, 0.74, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>

        {isBlueprint ? (
          <group>
            <mesh position={[0, 0, 0.032]} userData={{ skipToon: true, skipOutline: true }}>
              <planeGeometry args={[0.82, 0.74]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} depthWrite={false} />
            </mesh>
            {[-0.18, 0.14].map((hx, idx) => (
              <mesh
                key={idx}
                position={[hx, 0.04, 0.036]}
                rotation={[0, 0, Math.PI / 4]}
                userData={{ skipToon: true, skipOutline: true }}
              >
                <planeGeometry args={[0.006, 0.24]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={0.38} depthWrite={false} />
              </mesh>
            ))}
          </group>
        ) : (
          /* Full GLSL View-Parallax Sunset Skyline & Volumetric Clouds Shader */
          <mesh position={[0, 0, 0.016]} userData={{ skipToon: true, skipOutline: true }}>
            <planeGeometry args={[0.82, 0.74]} />
            <shaderMaterial
              ref={windowMatRef}
              vertexShader={WINDOW_VERT_SHADER}
              fragmentShader={WINDOW_FRAG_SHADER}
              uniforms={windowUniforms}
              toneMapped={false}
            />
          </mesh>
        )}

        {/* Window muntin mullions */}
        <mesh position={[0, 0, 0.048]} castShadow>
          <boxGeometry args={[0.026, 0.74, 0.018]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0, 0.048]} castShadow>
          <boxGeometry args={[0.82, 0.026, 0.018]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.65} />
        </mesh>

        {/* Gently billowing pleated linen curtains pivoted from the top rod */}
        <group ref={leftCurtainRef} position={[-0.47, 0.45, 0.068]}>
          <mesh position={[-0.055, -0.58, 0.004]} castShadow>
            <boxGeometry args={[0.075, 1.16, 0.038]} />
            <meshStandardMaterial color="#b8896e" roughness={0.92} />
          </mesh>
          <mesh position={[0.005, -0.58, -0.004]} castShadow>
            <boxGeometry args={[0.072, 1.15, 0.034]} />
            <meshStandardMaterial color="#a97b60" roughness={0.94} />
          </mesh>
          <mesh position={[0.06, -0.58, 0.008]} castShadow>
            <boxGeometry args={[0.068, 1.16, 0.036]} />
            <meshStandardMaterial color="#c39579" roughness={0.92} />
          </mesh>
        </group>
        <group ref={rightCurtainRef} position={[0.47, 0.45, 0.068]}>
          <mesh position={[-0.06, -0.58, 0.008]} castShadow>
            <boxGeometry args={[0.068, 1.16, 0.036]} />
            <meshStandardMaterial color="#c39579" roughness={0.92} />
          </mesh>
          <mesh position={[-0.005, -0.58, -0.004]} castShadow>
            <boxGeometry args={[0.072, 1.15, 0.034]} />
            <meshStandardMaterial color="#a97b60" roughness={0.94} />
          </mesh>
          <mesh position={[0.055, -0.58, 0.004]} castShadow>
            <boxGeometry args={[0.075, 1.16, 0.038]} />
            <meshStandardMaterial color="#b8896e" roughness={0.92} />
          </mesh>
        </group>

        {/* Wooden curtain rod with spherical finials */}
        <mesh position={[0, 0.47, 0.072]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.013, 0.013, 1.28, 10]} />
          <meshStandardMaterial color="#4a3325" roughness={0.55} />
        </mesh>
        {[-0.65, 0.65].map((fx, idx) => (
          <mesh key={idx} position={[fx, 0.47, 0.072]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial color="#5a3f2f" roughness={0.5} />
          </mesh>
        ))}

        {/* Warm fairy-light double swag along the curtain rod */}
        {!isBlueprint && (
          <group>
            <mesh geometry={fairyWireGeo} userData={{ skipToon: true, skipOutline: true }}>
              <meshBasicMaterial color="#2d221c" />
            </mesh>
            {fairyBulbPositions.map((pos, idx) => (
              <group key={idx} position={pos}>
                <mesh userData={{ skipToon: true, skipOutline: true }}>
                  <sphereGeometry args={[0.0085, 8, 8]} />
                  <meshBasicMaterial color="#ffe4a8" />
                </mesh>
                <mesh position={[0, 0, 0.003]} userData={{ skipToon: true, skipOutline: true }}>
                  <planeGeometry args={[0.055, 0.055]} />
                  <meshBasicMaterial
                    ref={(mat) => {
                      fairyHaloMatRefs.current[idx] = mat;
                    }}
                    map={glowTex}
                    color="#ffae42"
                    transparent
                    opacity={0.52}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {/* Timber sill & tiny potted succulent */}
        <mesh position={[0, -0.43, 0.068]} castShadow>
          <boxGeometry args={[0.98, 0.032, 0.11]} />
          <meshStandardMaterial color="#4e3729" roughness={0.65} />
        </mesh>
        <mesh position={[0.22, -0.38, 0.076]} castShadow>
          <cylinderGeometry args={[0.035, 0.026, 0.07, 10]} />
          <meshStandardMaterial color="#d4845a" roughness={0.7} />
        </mesh>
        <mesh position={[0.22, -0.32, 0.076]}>
          <coneGeometry args={[0.038, 0.07, 6]} />
          <meshStandardMaterial color="#42b883" roughness={0.68} />
        </mesh>
      </group>

      {/* Volumetric GLSL Golden Sunbeams + Warm Beam Dust Motes + Floor Sunlight Spill */}
      {!isBlueprint && (
        <group>
          {[
            { pos: [-0.82, 0.94, wallBackZ + 0.44] as [number, number, number], rot: [-0.46, 0.22, 0.28] as [number, number, number], size: [0.62, 1.5] as [number, number] },
            { pos: [-0.58, 0.88, wallBackZ + 0.56] as [number, number, number], rot: [-0.48, 0.12, 0.34] as [number, number, number], size: [0.52, 1.58] as [number, number] },
            { pos: [-0.94, 0.84, wallBackZ + 0.42] as [number, number, number], rot: [-0.42, 0.48, 0.2] as [number, number, number], size: [0.48, 1.4] as [number, number] },
          ].map((beam, idx) => (
            <mesh
              key={idx}
              position={beam.pos}
              rotation={beam.rot}
              userData={{ skipToon: true, skipOutline: true }}
            >
              <planeGeometry args={beam.size} />
              <shaderMaterial
                ref={(mat) => {
                  beamMatRefs.current[idx] = mat;
                }}
                vertexShader={SUNBEAM_VERT_SHADER}
                fragmentShader={SUNBEAM_FRAG_SHADER}
                uniforms={beamUniformsList[idx]}
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                side={THREE.DoubleSide}
                toneMapped={false}
              />
            </mesh>
          ))}
          {!isLowEnd && (
            <points ref={beamDustRef} geometry={beamDustGeo}>
              <pointsMaterial
                color="#ffe0a8"
                size={0.013}
                transparent
                opacity={0.42}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </points>
          )}
          <mesh
            position={[-0.86, 0.008, wallBackZ + 0.62]}
            rotation={[-Math.PI / 2, 0, -0.18]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <planeGeometry args={[0.96, 0.72]} />
            <meshBasicMaterial
              map={glowTex}
              color="#ffd08f"
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Bedside table + upgraded warm glowing fabric lampshade in low-left corner */}
      <group position={[wallLeftX + 0.24, 0, wallBackZ + 0.44]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.4, 0.44, 0.34]} />
          <meshStandardMaterial color="#4a3428" roughness={0.72} metalness={0.08} />
        </mesh>
        <mesh position={[0, 0.445, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.03, 0.36]} />
          <meshStandardMaterial color="#5a3f31" roughness={0.65} metalness={0.08} />
        </mesh>
        {/* Ceramic lamp base */}
        <mesh position={[0, 0.5, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.044, 0.085, 14]} />
          <meshStandardMaterial color="#d8c7ad" roughness={0.55} />
        </mesh>
        {/* Brass stem */}
        <mesh position={[0, 0.565, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.05, 8]} />
          <meshStandardMaterial color="#c9a467" roughness={0.35} metalness={0.75} />
        </mesh>
        {/* Tapered warm glowing fabric lampshade */}
        <mesh position={[0, 0.63, 0]} castShadow userData={{ skipToon: true }}>
          <cylinderGeometry args={[0.054, 0.092, 0.125, 18, 1, true]} />
          <meshStandardMaterial
            color={isBlueprint ? "#38bdf8" : "#ffe9c7"}
            emissive={isBlueprint ? "#0284c7" : "#ffa84c"}
            emissiveIntensity={isBlueprint ? 0.15 : 0.92}
            roughness={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
        {!isBlueprint && (
          <mesh position={[0, 0.62, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshBasicMaterial color="#fff4d2" />
          </mesh>
        )}
        {!isLowEnd && !isBlueprint && (
          <pointLight position={[0, 0.64, 0]} intensity={0.95} distance={2.9} color="#ffcb85" />
        )}
      </group>
    </group>
  );
});

interface VineStrandData {
  stemGeo: THREE.TubeGeometry;
  leaves: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    scale: [number, number, number];
    color: string;
  }>;
}

function buildVineStrand(
  points: ReadonlyArray<[number, number, number]>,
  leafCount: number,
  seed: number,
): VineStrandData {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const stemGeo = new THREE.TubeGeometry(curve, 18, 0.0024, 5, false);
  const leaves: VineStrandData["leaves"] = [];
  const greens = ["#2d6a4f", "#3a815f", "#4c9a72"];
  for (let i = 0; i < leafCount; i++) {
    const u = 0.14 + (i / Math.max(1, leafCount - 1)) * 0.84;
    const pt = curve.getPoint(u);
    const side = i % 2 === 0 ? 1 : -1;
    const size = 0.014 + (1 - u * 0.35) * 0.008;
    leaves.push({
      pos: [pt.x + side * 0.009, pt.y - 0.004, pt.z + 0.006],
      rot: [0.35 + (i % 3) * 0.12, side * (0.45 + seed * 0.15), side * 0.55],
      scale: [size, size * 1.45, size * 0.32],
      color: greens[(i + seed) % greens.length]!,
    });
  }
  return { stemGeo, leaves };
}

export const FloatingShelfTrailingVine = memo(function FloatingShelfTrailingVine({
  reducedMotion,
}: {
  reducedMotion: boolean;
}) {
  const strandARef = useRef<THREE.Group>(null);
  const strandBRef = useRef<THREE.Group>(null);
  const strandCRef = useRef<THREE.Group>(null);

  const strands = useMemo(
    () => [
      buildVineStrand(
        [
          [-0.012, 0.068, 0.014],
          [-0.024, 0.042, 0.044],
          [-0.036, -0.04, 0.052],
          [-0.046, -0.14, 0.054],
          [-0.04, -0.22, 0.052],
        ],
        7,
        0,
      ),
      buildVineStrand(
        [
          [0.004, 0.068, 0.018],
          [0.01, 0.036, 0.05],
          [0.014, -0.06, 0.058],
          [0.006, -0.18, 0.06],
          [0.016, -0.29, 0.056],
        ],
        9,
        1,
      ),
      buildVineStrand(
        [
          [0.02, 0.066, 0.014],
          [0.034, 0.038, 0.044],
          [0.044, -0.04, 0.048],
          [0.04, -0.14, 0.046],
        ],
        5,
        2,
      ),
    ],
    [],
  );

  useEffect(() => {
    return () => {
      for (const s of strands) s.stemGeo.dispose();
    };
  }, [strands]);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime;
    if (strandARef.current) strandARef.current.rotation.z = Math.sin(t * 1.05) * 0.035;
    if (strandBRef.current) strandBRef.current.rotation.z = Math.sin(t * 0.92 + 1.1) * 0.042;
    if (strandCRef.current) strandCRef.current.rotation.z = Math.cos(t * 1.18 + 0.5) * 0.032;
  });

  const refs = [strandARef, strandBRef, strandCRef];

  return (
    <group position={[-0.41, 0.014, 0.055]}>
      {/* Small terracotta pot */}
      <mesh position={[0, 0.036, 0]} castShadow>
        <cylinderGeometry args={[0.038, 0.028, 0.072, 12]} />
        <meshStandardMaterial color="#c97b52" roughness={0.72} />
      </mesh>
      {/* Soil mound + foliage cluster in pot */}
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.034, 0.034, 0.006, 12]} />
        <meshStandardMaterial color="#3b281e" roughness={0.95} />
      </mesh>
      {[
        [-0.014, 0.076, 0.008],
        [0.012, 0.078, 0.006],
        [0, 0.082, -0.008],
      ].map((pos, idx) => (
        <mesh key={idx} position={pos as [number, number, number]} scale={[1.1, 0.72, 1.0]}>
          <sphereGeometry args={[0.019, 8, 8]} />
          <meshStandardMaterial color={idx === 1 ? "#3a815f" : "#2d6a4f"} roughness={0.78} />
        </mesh>
      ))}

      {/* 3 cascading vine strands with real curved stems + attached botanical leaves */}
      {strands.map((strand, sIdx) => (
        <group key={sIdx} ref={refs[sIdx]}>
          <mesh geometry={strand.stemGeo}>
            <meshStandardMaterial color="#25543e" roughness={0.82} />
          </mesh>
          {strand.leaves.map((leaf, lIdx) => (
            <mesh
              key={lIdx}
              position={leaf.pos}
              rotation={leaf.rot}
              scale={leaf.scale}
              castShadow
            >
              <sphereGeometry args={[1, 8, 6]} />
              <meshStandardMaterial color={leaf.color} roughness={0.74} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
});
