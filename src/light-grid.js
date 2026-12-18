// Shared by tools/bake_light.js and the page. One unit of light = the open sky on a horizontal surface in the afternoon.
export const GRID = { x: -125, y: 5, z: -90, nx: 250, ny: 40, nz: 170, dy: 1.3 };
export const TOP = 2; // brightest mean radiance that the files can hold
export const LAMP_REACH = 15;
export const lampPower = (lamp, mood) => lamp.power * mood.lamps * (lamp.kind === 'shop' ? mood.shops : 1);

// 25 January 1989, 15:50: azimuth 233.5 degrees, elevation 27.7, as the shadows on the aerial photograph suggest.
const az = 233.5 * Math.PI / 180, el = 27.7 * Math.PI / 180, e = Math.sin(az) * Math.cos(el), n = Math.cos(az) * Math.cos(el);
export const SUN = [e * 0.88916 + n * 0.45760, Math.sin(el), e * 0.45760 - n * 0.88916];

export const MOODS = {
  day: { sun: [9.7, 8.4, 6.8], sky: [0.84, 0.96, 1.16], lamps: 1.8, shops: 1, street: false, windows: [0, 0, 0] },
  night: { sun: [0, 0, 0], sky: [0.0100, 0.0080, 0.0080], lamps: 1.15, shops: 9, street: true, windows: [0.0152, 0.0143, 0.0152] },
};
