// The CTAO-North site, used by the array page and by the tour. Fields are explained in array-scene.js.
// Layout: prod6 La Palma positions (Easting = -y, Northing = x), z above 2156 m. See CTAO_North_summary.md.
const MAGIC_NOTE = { context: true, contextNote: 'MAGIC, not CTAO' };
const NORTH = {
  latitude: 28.76,
  refAlt: 2156,
  layout: [
    { name: 'LSTN-01', kind: 'LST', id: 1, E: 52.35, N: -70.91, z: 45.0 },
    { name: 'LSTN-02', kind: 'LST', id: 2, E: -65.92, N: -35.28, z: 32.5 },
    { name: 'LSTN-03', kind: 'LST', id: 3, E: -50.21, N: 75.31, z: 28.2 },
    { name: 'LSTN-04', kind: 'LST', id: 4, E: 63.78, N: 30.88, z: 32.8 },
    { name: 'MSTN-01', kind: 'MST', id: 5, E: -5.43, N: -211.62, z: 48.5 },
    { name: 'MSTN-02', kind: 'MST', id: 6, E: -168.86, N: -153.29, z: 28.7 },
    { name: 'MSTN-03', kind: 'MST', id: 7, E: -208.54, N: 26.86, z: 11.4 },
    { name: 'MSTN-04', kind: 'MST', id: 8, E: -72.85, N: 175.66, z: 9.5 },
    { name: 'MSTN-05', kind: 'MST', id: 9, E: 194.84, N: 131.67, z: 31.0 },
    { name: 'MSTN-06', kind: 'MST', id: 10, E: 194.98, N: -83.94, z: 45.0 },
    { name: 'MSTN-07', kind: 'MST', id: 11, E: 167.68, N: -215.81, z: 65.0 },
    { name: 'MSTN-10', kind: 'MST', id: 14, E: 352.85, N: 20.20, z: 62.0 },
    { name: 'MSTN-15', kind: 'MST', id: 19, E: 0.71, N: 4.64, z: 29.5 },
    Object.assign({ name: 'MAGIC-I', kind: 'MAGIC', id: 31, E: 192.01, N: -23.51, z: 43.25 }, MAGIC_NOTE),
    Object.assign({ name: 'MAGIC-II', kind: 'MAGIC', id: 32, E: 144.07, N: -94.03, z: 44.4 }, MAGIC_NOTE),
  ],
  center: [40, -10],
  residualFade: [450, 900],
  innerSize: 1500, innerSeg: 375,
  regional(E, N) {
    let h = 0;
    const along = (N - E) * 0.7071;                     // + towards the north-west, down to the sea
    if (along > 450) h -= 0.32 * (along - 450) + 0.00008 * (along - 450) ** 2;
    h += 230 * smoothstep(-450, -1500, along);          // rising towards the caldera rim (illustrative)
    h -= 1400 * smoothstep(-2100, -2700, along);        // and the caldera beyond it
    return h;
  },
  noise: [1.2, 60, 12, 350, 90, 1500],
  palette: { rock: 0x8a6f50, scrub: 0x5f6638, dark: 0x4a3e34 },
  vegetation: { count: 8000, shrubFraction: 0.82, shrubColors: [0x2f3818, 0x3a421c, 0x454a20, 0x4f4c26, 0x283014], rockColors: [0x6b5c4e, 0x7d6d5c, 0x56493e] },
  clouds: { y: -950 },
  accessRoad: [760, 60],
  maxDistance: 6000, fog: [2500, 26000], shadowExtent: 480,
  impactRadius: 350, energy: [0.015, 100],
  viewDist: 430,
  targets: [
    { name: 'Crab Nebula', ra: 83.633, dec: 22.014, side: 1, text: 'What is left of a star that people saw explode in the year 1054. It shines so steadily that gamma-ray telescopes use it to check their instruments.' },
    { name: 'Markarian 421', ra: 166.114, dec: 38.209, side: 1, text: 'A galaxy 400 million light-years away. Its black hole fires a jet of particles straight at us.' },
    { name: 'Messier 87', ra: 187.706, dec: 12.391, side: 1, text: 'The giant galaxy whose black hole was the first ever photographed, in 2019. It flares in gamma rays too.' },
    { name: 'Cygnus X-3', ra: 308.107, dec: 40.958, side: 1, text: 'A massive star and a small dead one circling each other every 4.8 hours, in the Milky Way.' },
    { name: 'Galactic Centre', ra: 266.417, dec: -29.008, side: 1, text: 'The heart of the Milky Way. From La Palma it never climbs above 32°; CTAO-South sees it overhead.' },
  ],
  terrainText: 'Illustrative terrain: interpolated through the telescope ground heights, with a slope down towards the sea to the north-west and the caldera rim to the south-east.',
};
