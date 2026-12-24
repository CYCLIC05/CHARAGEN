'use strict';

const ENVIRONMENT_GUIDANCE = Object.freeze([
  'city-street: brick city block, marked crossing, traffic cones, and yellow taxi; use daylight, night, snow, or rain lighting.',
  'storefront: two-story teal crash-counter shop, illuminated days-since-crash sign, iron balcony, and striped awning.',
  'taxi-interior: compact front cabin with dashboard, windshield, steering wheel, and two seats.',
  'command-center: dark control room with a large wall map display, console banks, chairs, and status panels.',
  'spacecraft-restroom: dark tiled spacecraft bathroom with a circular porthole, toilet, sink, and cabin door.',
  'spacecraft-cockpit: forward cockpit glazing, pilot seats, and instrument consoles.',
  'wwi-no-mans-land: cratered battlefield and a towering observation-tree stump; use sunset or moonlight.',
  "wwi-trench: front-line timber revetment, sandbags, and a sunrise view toward no-man's-land.",
].join('\n'));

const ENVIRONMENT_KINDS = Object.freeze([
  'city-street', 'storefront', 'taxi-interior',
  'command-center', 'spacecraft-restroom', 'spacecraft-cockpit',
  'wwi-no-mans-land', 'wwi-trench', 'empty',
]);

const DEFAULT_LIGHTING = Object.freeze({
  'city-street': 'daylight',
  storefront: 'daylight',
  'taxi-interior': 'daylight',
  'command-center': 'sci-fi-blue',
  'spacecraft-restroom': 'sci-fi-blue',
  'spacecraft-cockpit': 'sci-fi-blue',
  'wwi-no-mans-land': 'sunrise',
  'wwi-trench': 'sunrise',
  empty: 'daylight',
});

const LIGHTING = Object.freeze({
  daylight: { background: '#9abdc5', key: '#fff0d4', keyIntensity: 2.2, hemisphere: '#ffffff', ground: '#7c796f', hemisphereIntensity: 1.8 },
  night: { background: '#29384a', key: '#b5caff', keyIntensity: 1.0, hemisphere: '#9aaed2', ground: '#283343', hemisphereIntensity: 1.1 },
  snow: { background: '#d3e2e8', key: '#f1f8ff', keyIntensity: 1.9, hemisphere: '#e5f3ff', ground: '#9eb6c5', hemisphereIntensity: 1.7 },
  rain: { background: '#63747c', key: '#c4d5dc', keyIntensity: 1.25, hemisphere: '#aabac0', ground: '#3d494f', hemisphereIntensity: 1.3 },
  sunset: { background: '#d68a6e', key: '#ffac72', keyIntensity: 2.0, hemisphere: '#f5b69a', ground: '#674d4a', hemisphereIntensity: 1.35 },
  moonlight: { background: '#34445c', key: '#b6c8f2', keyIntensity: 1.0, hemisphere: '#a0b0ce', ground: '#323d50', hemisphereIntensity: 1.15 },
  sunrise: { background: '#d9a080', key: '#ffd0a0', keyIntensity: 1.8, hemisphere: '#f1c1a0', ground: '#67544d', hemisphereIntensity: 1.25 },
  'sci-fi-blue': { background: '#1f4055', key: '#91d1ff', keyIntensity: 1.7, hemisphere: '#9ac6db', ground: '#223847', hemisphereIntensity: 1.45 },
});

function buildProvidedEnvironment(kind, shotId, requestedLighting) {
  const lighting = requestedLighting || DEFAULT_LIGHTING[kind] || 'daylight';
  const elements = [];
  const add = (id, type, position, scale, color, rotation, texture) => {
    const element = { id: `${shotId}-${id}`, type, position, scale, color };
    if (rotation) element.rotation = rotation;
    if (texture) element.texture = texture;
    elements.push(element);
    return element;
  };
  const box = (id, position, scale, color, texture) => add(id, 'box', position, scale, color, undefined, texture);
  const cylinder = (id, position, scale, color, rotation) => add(id, 'cylinder', position, scale, color, rotation);

  switch (kind) {
    case 'city-street':
      box('shop-wall', [0, 2.4, -4.4], [8, 5.2, 0.3], '#9b5b43', 'brick');
      box('shop-awning', [0, 3.65, -4.1], [4.1, 0.5, 0.24], '#d4bd9a');
      for (let i = 0; i < 7; i++) box(`awning-stripe-${i}`, [-1.76 + i * 0.59, 3.65, -3.94], [0.28, 0.52, 0.04], i % 2 ? '#f0d7b8' : '#c65c49');
      box('store-window-left', [-1.45, 2.15, -4.05], [1.35, 1.65, 0.12], '#8eb8be');
      box('store-window-right', [1.45, 2.15, -4.05], [1.35, 1.65, 0.12], '#9abdc0');
      box('store-door', [0, 1.7, -4.02], [0.72, 2.2, 0.14], '#53463e');
      const roadColor = lighting === 'rain' ? '#3d4c52' : lighting === 'snow' ? '#d9e1e4' : lighting === 'night' ? '#303a47' : '#55585a';
      box('road', [0, -0.31, 1.6], [12, 0.12, 5.2], roadColor);
      for (let i = 0; i < 7; i++) box(`crosswalk-${i}`, [-3.6 + i * 1.2, -0.2, 2.8], [0.5, 0.035, 1.15], '#e5e3d9');
      box('taxi-body', [2.6, 0.46, 1.05], [2.4, 0.55, 1.12], '#e8b82f');
      box('taxi-roof', [2.6, 0.91, 1.04], [1.15, 0.43, 0.96], '#e9c33e');
      box('taxi-window-front', [3.22, 0.93, 1.03], [0.42, 0.27, 0.82], '#81aeb8');
      box('taxi-window-back', [1.98, 0.93, 1.03], [0.38, 0.27, 0.82], '#81aeb8');
      for (const x of [1.7, 3.43]) add(`taxi-wheel-${x}`, 'cylinder', [x, 0.21, 1.48], [0.2, 0.2, 0.14], '#282b2e', [Math.PI / 2, 0, 0]);
      box('taxi-headlight', [3.8, 0.55, 1.08], [0.13, 0.17, 0.7], '#fff0b2');
      box('sidewalk', [0, -0.15, -1.6], [8, 0.18, 2.2], '#aaa59b');
      for (let i = 0; i < 3; i++) add(`traffic-cone-${i}`, 'cone', [-2.1 + i * 1.6, -0.02, 2.15], [0.34, 0.38, 0.34], i % 2 ? '#f0783f' : '#f28a48');
      cylinder('streetlamp-post', [-3.1, 1.7, -2.6], [0.06, 2.0, 0.06], '#3f4b4c');
      box('streetlamp-head', [-3.1, 2.76, -2.6], [0.36, 0.16, 0.22], '#f3d28a');
      if (lighting === 'snow') {
        box('snow-on-awning', [0, 3.93, -4.08], [4.35, 0.08, 0.3], '#f5f7f5');
        box('snow-on-taxi-roof', [2.6, 1.2, 1.04], [1.2, 0.06, 0.92], '#f5f7f5');
      }
      break;
    case 'storefront':
      box('store-wall', [0, 2.5, -4.2], [8.2, 5.6, 0.35], '#21827b');
      const storeSign = box('store-sign', [0, 4.45, -3.96], [3.7, 0.55, 0.14], '#157452');
      storeSign.text = 'DAYS SINCE LAST CRASH';
      storeSign.labelOffset = [0, 0, 0.13];
      storeSign.labelScale = [4.7, 0.48];
      box('crash-counter-display', [0, 3.92, -3.93], [1.35, 0.4, 0.12], '#272d2c');
      const counterLabel = elements.find(element => element.id === `${shotId}-crash-counter-display`);
      counterLabel.text = '00';
      counterLabel.labelOffset = [0, 0, 0.12];
      counterLabel.labelScale = [1.3, 0.36];
      for (const x of [-0.29, 0.29]) {
        box(`counter-zero-top-${x}`, [x, 4.06, -3.83], [0.14, 0.035, 0.025], '#f4efda');
        box(`counter-zero-bottom-${x}`, [x, 3.78, -3.83], [0.14, 0.035, 0.025], '#f4efda');
        box(`counter-zero-left-${x}`, [x - 0.07, 3.92, -3.83], [0.025, 0.27, 0.025], '#f4efda');
        box(`counter-zero-right-${x}`, [x + 0.07, 3.92, -3.83], [0.025, 0.27, 0.025], '#f4efda');
      }
      box('balcony-front-rail', [0, 3.32, -3.52], [5.4, 0.07, 0.07], '#333c3b');
      for (let i = 0; i < 9; i++) box(`balcony-spindle-${i}`, [-2.4 + i * 0.6, 3.52, -3.52], [0.045, 0.42, 0.045], '#333c3b');
      box('awning', [0, 3.67, -3.92], [4.5, 0.36, 0.38], '#c95848');
      for (let i = 0; i < 8; i++) box(`awning-panel-${i}`, [-1.95 + i * 0.56, 3.67, -3.7], [0.25, 0.4, 0.08], i % 2 ? '#eed9b7' : '#c95848');
      for (const [label, x] of [['left', -1.45], ['right', 1.45]]) {
        box(`window-${label}`, [x, 2.35, -3.91], [1.42, 1.55, 0.12], '#a3c6c6');
        box(`window-frame-${label}`, [x, 2.35, -3.78], [1.56, 1.72, 0.1], '#dec89f');
      }
      box('front-door', [0, 1.7, -3.88], [0.72, 2.05, 0.15], '#76513f');
      box('step', [0, 0.14, -3.25], [2.2, 0.2, 0.66], '#b6a48b', 'stone');
      box('display-crate-left', [-2.65, 0.3, -2.7], [0.72, 0.55, 0.65], '#9b704d', 'wood');
      box('display-crate-right', [2.65, 0.3, -2.7], [0.72, 0.55, 0.65], '#9b704d', 'wood');
      break;
    case 'taxi-interior':
      box('rear-cabin', [0, 2.0, -3.4], [7, 4.2, 0.3], '#35464c');
      box('windshield', [0, 2.8, -3.0], [5.4, 1.5, 0.12], '#83aeba');
      box('windshield-frame-top', [0, 3.62, -2.9], [5.9, 0.16, 0.18], '#d0b845');
      box('windshield-frame-left', [-2.8, 2.8, -2.9], [0.16, 1.65, 0.18], '#d0b845');
      box('windshield-frame-right', [2.8, 2.8, -2.9], [0.16, 1.65, 0.18], '#d0b845');
      box('dashboard', [0, 1.25, -2.15], [6.8, 0.68, 0.8], '#34383a');
      box('dashboard-panel', [0.35, 1.55, -1.72], [2.1, 0.38, 0.12], '#718d8d');
      box('center-console', [0.75, 0.86, -1.45], [1.25, 0.55, 1.1], '#555654');
      cylinder('steering-column', [-1.6, 1.66, -1.72], [0.12, 0.12, 0.56], '#32383b', [0.4, 0, 0]);
      add('steering-wheel', 'cylinder', [-1.6, 1.74, -1.46], [0.36, 0.08, 0.36], '#292d30', [Math.PI / 2, 0, 0]);
      box('driver-seat-back', [-1.55, 1.42, 0.25], [1.15, 1.55, 0.5], '#57463c');
      box('passenger-seat-back', [1.25, 1.42, 0.25], [1.15, 1.55, 0.5], '#57463c');
      box('rear-view-mirror', [0, 3.15, -2.58], [0.62, 0.14, 0.12], '#262b2c');
      break;
    case 'command-center':
      box('control-room-wall', [0, 2.5, -4.4], [9, 5.8, 0.4], '#263b48');
      box('main-display', [0, 3.25, -4.12], [4.8, 2.2, 0.12], '#286277');
      box('display-glow', [0, 3.25, -4.02], [4.35, 1.78, 0.05], '#61a4ad');
      for (const x of [-3.0, -1.55, 1.55, 3.0]) {
        box(`console-${x}`, [x, 0.78, -2.0], [1.05, 1.15, 0.9], '#34434a');
        box(`console-screen-${x}`, [x, 1.3, -1.49], [0.78, 0.32, 0.08], x < 0 ? '#54a99b' : '#4f9ab3');
        for (let i = 0; i < 3; i++) box(`console-key-${x}-${i}`, [x - 0.28 + i * 0.28, 0.69, -1.47], [0.16, 0.1, 0.08], '#d5a659');
        box(`console-chair-seat-${x}`, [x, 0.18, -0.95], [0.75, 0.16, 0.68], '#30383b');
        box(`console-chair-back-${x}`, [x, 0.66, -0.62], [0.72, 0.88, 0.14], '#30383b');
      }
      box('center-platform', [0, -0.12, -1.8], [5.8, 0.16, 1.5], '#455863');
      box('left-wall-panel', [-4.25, 2.2, -2.5], [0.28, 4.4, 2.7], '#324653');
      box('right-wall-panel', [4.25, 2.2, -2.5], [0.28, 4.4, 2.7], '#324653');
      break;
    case 'spacecraft-restroom':
      box('bathroom-back-wall', [0, 2.3, -4.0], [8, 5.1, 0.3], '#263744');
      box('bathroom-left-wall', [-3.65, 2.1, -2.2], [0.28, 4.3, 3.5], '#344750');
      box('bathroom-right-wall', [3.65, 2.1, -2.2], [0.28, 4.3, 3.5], '#344750');
      box('bathroom-door', [-2.4, 1.75, -3.78], [1.25, 2.8, 0.16], '#3d5059');
      box('bathroom-door-window', [-2.4, 2.35, -3.66], [0.56, 0.62, 0.06], '#32728b');
      add('bathroom-porthole', 'cylinder', [2.45, 2.65, -3.72], [0.47, 0.08, 0.47], '#4c86a0', [Math.PI / 2, 0, 0]);
      box('bathroom-vanity', [-1.6, 0.65, -2.65], [1.65, 0.85, 0.76], '#65747a');
      box('bathroom-sink', [-1.6, 1.13, -2.38], [1.3, 0.16, 0.53], '#d6d9d4');
      box('bathroom-mirror', [-1.6, 2.15, -3.77], [1.25, 1.0, 0.08], '#7799a2');
      cylinder('bathroom-faucet', [-1.6, 1.32, -2.34], [0.045, 0.26, 0.045], '#aab6b6');
      box('toilet-tank', [1.85, 0.92, -2.5], [0.72, 1.0, 0.54], '#e1e2db');
      add('toilet-bowl', 'sphere', [1.85, 0.48, -1.94], [0.76, 0.46, 0.8], '#e7e8e1');
      cylinder('toilet-base', [1.85, 0.05, -1.94], [0.38, 0.6, 0.38], '#d6d8d1');
      for (let row = 0; row < 5; row++) {
        for (let column = 0; column < 8; column++) {
          box(`checker-tile-${row}-${column}`, [-2.8 + column * 0.8, -0.31, -3.1 + row * 0.72], [0.54, 0.04, 0.48], (row + column) % 2 ? '#d9dad4' : '#282d31');
        }
      }
      break;
    case 'spacecraft-cockpit':
      box('cockpit-rear', [0, 2.45, -4.1], [8.6, 5.4, 0.35], '#293e4c');
      box('cockpit-window', [0, 3.25, -3.85], [6.6, 2.15, 0.12], '#437d98');
      for (const x of [-2.2, 0, 2.2]) box(`window-mullion-${x}`, [x, 3.25, -3.68], [0.12, 2.2, 0.1], '#b5c0c2');
      box('pilot-console', [0, 1.12, -2.0], [6.8, 0.72, 1.0], '#33434b');
      for (const x of [-2.2, 0, 2.2]) {
        box(`instrument-${x}`, [x, 1.58, -1.43], [1.25, 0.42, 0.1], '#5b9da7');
        box(`pilot-seat-${x}`, [x, 1.0, 0.05], [1.15, 1.55, 0.75], '#52616a');
      }
      break;
    case 'wwi-no-mans-land':
      box('distant-earthwork', [0, 0.55, -5.0], [12, 1.3, 0.4], '#5c5146');
      for (const [index, x] of [-3.7, -1.9, 0.4, 2.8, 4.0].entries()) {
        add(`crater-${index}`, 'sphere', [x, -0.18, -1.3 - (index % 2) * 0.7], [1.0, 0.25, 0.75], '#594b3d');
      }
      cylinder('blasted-tree-trunk', [-2.7, 2.25, -2.5], [0.23, 4.1, 0.23], '#51433a', [0, 0, -0.08]);
      cylinder('tree-branch-left', [-3.25, 3.15, -2.5], [0.09, 1.55, 0.09], '#51433a', [0, 0, 0.65]);
      cylinder('tree-branch-right', [-2.05, 3.85, -2.5], [0.08, 1.35, 0.08], '#51433a', [0, 0, -0.72]);
      for (let i = 0; i < 5; i++) box(`sandbag-${i}`, [-1.75 + i * 0.72, 0.23, -1.35], [0.82, 0.35, 0.55], '#8a755e');
      for (const x of [-3.4, 3.2]) cylinder(`wire-post-${x}`, [x, 0.95, -2.7], [0.06, 1.6, 0.06], '#484644');
      cylinder('barbed-wire-line', [0, 1.42, -2.68], [3.5, 0.025, 0.025], '#4a4742');
      break;
    case 'wwi-trench':
      box('trench-back-earth', [0, 1.8, -3.6], [8.8, 4.2, 0.55], '#64513f');
      box('trench-left-wall', [-3.1, 1.25, -1.5], [1.2, 2.8, 4.0], '#745a44');
      box('trench-right-wall', [3.1, 1.25, -1.5], [1.2, 2.8, 4.0], '#745a44');
      for (let i = 0; i < 7; i++) {
        box(`parapet-sandbag-${i}`, [-2.4 + i * 0.8, 2.55, -1.0], [0.88, 0.38, 0.62], '#9a8165');
        box(`trench-timber-${i}`, [-2.6 + i * 0.86, 0.42, -2.1], [0.12, 2.0, 0.16], '#523e31');
      }
      box('trench-floor-board', [0, -0.25, -1.7], [5.0, 0.1, 3.2], '#594738', 'wood');
      box('trench-rear-beam', [0, 2.7, -2.95], [6.3, 0.18, 0.16], '#47372d', 'wood');
      break;
    case 'empty':
      break;
    default:
      throw new Error(`Unknown provided-reference environment: ${kind}`);
  }

  const light = LIGHTING[lighting] || LIGHTING[DEFAULT_LIGHTING[kind]] || LIGHTING.daylight;
  const floorColors = {
    'city-street': '#666763',
    storefront: '#77736a',
    'taxi-interior': '#45494a',
    'command-center': '#303b42',
    'spacecraft-restroom': '#323b42',
    'spacecraft-cockpit': '#2d3940',
    'wwi-no-mans-land': '#625043',
    'wwi-trench': '#574638',
    empty: '#61727a',
  };
  let floorColor = floorColors[kind] || '#61727a';
  if (lighting === 'snow' && (kind === 'city-street' || kind === 'storefront')) floorColor = '#d9e1e4';
  if (lighting === 'rain' && (kind === 'city-street' || kind === 'storefront')) floorColor = '#4b5a5f';
  if (lighting === 'moonlight') floorColor = '#4c4a4b';
  return { elements, background: light.background, floorColor, lighting };
}

module.exports = {
  ENVIRONMENT_GUIDANCE,
  ENVIRONMENT_KINDS,
  DEFAULT_LIGHTING,
  LIGHTING,
  buildProvidedEnvironment,
};
