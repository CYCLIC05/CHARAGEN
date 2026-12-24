'use strict';

function createAlpineSet(shotId) {
  const elements = [];
  const add = (name, type, position, scale, color, rotation) => {
    elements.push({ id: `${shotId}-${name}`, type, position, scale, color, rotation });
  };

  for (const [index, mountain] of [
    { x: -9, z: -16, height: 11, color: '#586e8b' },
    { x: -1, z: -20, height: 15, color: '#687e9a' },
    { x: 8, z: -17, height: 12, color: '#5d7390' },
  ].entries()) {
    add(`mountain-${index}`, 'cone', [mountain.x, mountain.height * 0.42, mountain.z],
      [6.8, mountain.height, 5.2], mountain.color);
    add(`snow-cap-${index}`, 'cone', [mountain.x, mountain.height * 0.83, mountain.z - 0.08],
      [3.6, mountain.height * 0.37, 2.8], '#eef4f7');
    add(`ridge-${index}`, 'sphere', [mountain.x - 2.1, mountain.height * 0.55, mountain.z + 1.2],
      [3.4, 1.15, 2.1], '#d9e3ec');
  }

  const trees = [
    [-9, -8, 3.1], [-7, -11, 3.6], [-10, -14, 4.1], [-6, -17, 3.4],
    [9, -7, 3.3], [7, -10, 4], [10, -13, 3.5], [6, -16, 4.2],
    [-4.6, -9, 2.8], [4.8, -9, 3.1], [-5.2, -13, 3.6], [5.1, -14, 3.3],
    [-3.4, -5.5, 2.9], [3.8, -6.5, 3.2], [-3.8, -9.5, 3.4], [4.2, -10.5, 3.6],
  ];
  trees.forEach(([x, z, height], index) => {
    add(`fir-trunk-${index}`, 'cylinder', [x, 0.5, z], [0.14, 1, 0.14], '#624b3b');
    for (let tier = 0; tier < 3; tier++) {
      const tierY = 0.9 + tier * height * 0.24;
      const width = height * (0.55 - tier * 0.11);
      add(`fir-${index}-${tier}`, 'cone', [x, tierY, z], [width, height * 0.42, width],
        tier === 0 ? '#24484a' : '#2f6260');
      add(`fir-snow-${index}-${tier}`, 'cone', [x, tierY + height * 0.055, z + 0.025],
        [width * 0.77, height * 0.28, width * 0.77], '#e5edf1');
    }
  });

  add('ridge-trail-upper', 'box', [0, 0, -9], [5.6, 0.08, 12], '#d6e0e9', [0.03, 0, -0.04]);
  add('ridge-trail-lower', 'box', [0.8, -0.225, -1.5], [5.1, 0.07, 6], '#e8eef2', [0.03, 0, 0.12]);

  add('lift-tower-left', 'box', [-5.7, 4.2, -14], [0.28, 8.4, 0.35], '#39444c');
  add('lift-tower-right', 'box', [4.2, 4.5, -17], [0.3, 9, 0.36], '#39444c');
  add('lift-crossbar-left', 'box', [-5.7, 8.45, -14], [2.1, 0.16, 0.24], '#39444c');
  add('lift-crossbar-right', 'box', [4.2, 9, -17], [2.1, 0.16, 0.24], '#39444c');
  add('lift-cable', 'cylinder', [-0.75, 8.65, -15.5], [0.035, 5.2, 0.035], '#293941', [0, 0, Math.PI / 2]);
  add('gondola-shell', 'box', [1.25, 6.3, -15], [1.45, 1.4, 1.12], '#cf5b46');
  add('gondola-window-front', 'box', [1.25, 6.42, -14.14], [1.08, 0.72, 0.035], '#b8d5dc');
  add('gondola-roof', 'box', [1.25, 7.04, -15], [1.56, 0.15, 1.2], '#e4d7bd');
  add('gondola-hanger', 'cylinder', [1.25, 7.72, -15], [0.045, 1.2, 0.045], '#313f47');

  add('lodge-body', 'box', [6.5, 1.85, -12.4], [5.1, 3.5, 1.1], '#73503b');
  add('lodge-ground-floor', 'box', [6.5, 0.52, -11.78], [5.3, 0.22, 1.18], '#4c382d');
  add('lodge-roof-left', 'box', [5.3, 3.9, -12.35], [3, 0.3, 1.55], '#354952', [0, 0, -0.48]);
  add('lodge-roof-right', 'box', [7.7, 3.9, -12.35], [3, 0.3, 1.55], '#354952', [0, 0, 0.48]);
  add('lodge-eave', 'box', [6.5, 3.25, -11.5], [5.7, 0.16, 0.22], '#dfcba5');
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 4; column++) {
      const x = 4.7 + column * 1.18;
      const y = 1.45 + row * 1.18;
      add(`lodge-frame-${row}-${column}`, 'box', [x, y, -11.56], [0.84, 0.88, 0.055], '#d5b78e');
      add(`lodge-window-${row}-${column}`, 'box', [x, y, -11.48], [0.72, 0.76, 0.08],
        row === 0 ? '#f6c978' : '#a9c5cd');
    }
  }
  add('lodge-door', 'box', [6.5, 0.92, -11.48], [0.76, 1.42, 0.1], '#3c3834');
  add('lodge-sign', 'box', [6.5, 2.92, -11.47], [2.35, 0.38, 0.12], '#e1c995');
  for (const x of [3.45, 4.05, 8.95, 9.55]) {
    add(`lodge-post-${x}`, 'box', [x, 1.7, -11.58], [0.1, 3.2, 0.1], '#4c392d');
  }
  add('lodge-balcony-rail', 'box', [6.5, 2.5, -11.44], [5.4, 0.12, 0.12], '#d7c09a');

  add('clock-tower-base', 'box', [-4.2, 1.75, -10.8], [2.1, 3.5, 1.15], '#8a6045');
  add('clock-tower-upper', 'box', [-4.2, 3.85, -10.8], [1.5, 1.1, 0.95], '#594338');
  add('clock-tower-roof', 'cone', [-4.2, 4.95, -10.8], [1.25, 1.3, 1.2], '#38484d');
  add('clock-face', 'sphere', [-4.2, 3.9, -10.05], [0.56, 0.56, 0.08], '#f4e4c4');
  add('clock-hand-hour', 'box', [-4.2, 4.02, -9.93], [0.06, 0.28, 0.035], '#343438');
  add('clock-hand-minute', 'box', [-4.05, 3.92, -9.93], [0.27, 0.05, 0.035], '#343438');

  for (const [index, x] of [-7.2, -2.2, 2.8, 10.1].entries()) {
    const z = -2.4 - (index % 2);
    const snowY = -0.225 - (z + 1.5) * 0.03;
    add(`trail-marker-${index}`, 'cylinder', [x, snowY + 0.72, z], [0.045, 1.44, 0.045], '#43545e');
    add(`trail-flag-${index}`, 'box', [x + 0.2, snowY + 1.2, z], [0.42, 0.28, 0.035],
      index % 2 ? '#f2a64e' : '#4d91a5', [0, 0, -0.08]);
  }

  const signSnowY = -0.225 - (-2.8 + 1.5) * 0.03;
  add('trailhead-sign-post-left', 'box', [2.65, signSnowY + 0.83, -2.8], [0.14, 1.66, 0.14], '#604b38');
  add('trailhead-sign-post-right', 'box', [4.15, signSnowY + 0.83, -2.8], [0.14, 1.66, 0.14], '#604b38');
  add('trailhead-sign-board', 'box', [3.4, signSnowY + 1.57, -2.8], [1.72, 0.72, 0.18], '#355359');
  add('trailhead-sign-inlay', 'box', [3.4, signSnowY + 1.57, -2.68], [1.43, 0.44, 0.05], '#d2be98');

  add('snowbank-left', 'sphere', [-9, 0.2, -2], [3.5, 0.65, 2], '#eef3f6');
  add('snowbank-right', 'sphere', [10, 0.18, -3], [3.2, 0.55, 2.2], '#e3ebf0');
  return elements;
}

module.exports = { createAlpineSet };
