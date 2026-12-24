'use strict';

const cartoonCast = require('./cartoon-cast.cjs');
const cameraDirection = require('./camera-direction.cjs');
const alpineEnvironment = require('./alpine-environment.cjs');
const providedEnvironments = require('./provided-environments.cjs');

function cartoonThreeScene(uss) {
  const characters = new Map(uss.characters.map(character => [character.id, character]));
  const backgrounds = { park: '#8eb1a6', street: '#26383c', room: '#45504e', alpine: '#9badc1', empty: '#61727a' };
  return {
    kit: 'three-uss',
    style: 'cartoon3d',
    format: 'vertical',
    renderEngine: 'threejs',
    quality: uss.quality || 'Standard',
    uss,
    shots: uss.shots.map(shot => {
      const elements = [];
      const environment = uss.environments.find(item => item.id === shot.environment)?.kind || 'empty';
      const provided = providedEnvironments.ENVIRONMENT_KINDS.includes(environment)
        ? providedEnvironments.buildProvidedEnvironment(environment, shot.id, shot.lighting)
        : null;
      if (provided) elements.push(...provided.elements);
      const piece = (id, type, position, scale, color, rotation, texture) => {
        elements.push({ id: `${shot.id}-${id}`, type, position, scale, color, rotation, texture });
      };

      if (!provided && environment === 'street') {
        piece('shop-wall', 'box', [0, 2.2, -3.5], [8, 6, 0.35], '#ffffff', undefined, 'brick');
        piece('shop-sign', 'box', [-1.45, 1.72, -3.25], [1.25, 0.58, 0.12], '#3b2d24');
        piece('shop-window-left', 'box', [-1.45, 2.9, -3.24], [1.25, 1.35, 0.1], '#f6d891');
        piece('window-frame-left', 'box', [-1.45, 2.9, -3.12], [1.36, 1.46, 0.08], '#d6b779');
        piece('shop-window-right', 'box', [1.2, 2.9, -3.24], [1.5, 1.5, 0.1], '#9bb7b1');
        piece('window-frame-right', 'box', [1.2, 2.9, -3.12], [1.62, 1.62, 0.08], '#c8b995');
        piece('window-mullion', 'box', [1.2, 2.9, -3.02], [0.055, 1.5, 0.045], '#352b29');
        piece('shop-ledge', 'box', [0, 1.75, -2.95], [7.5, 0.12, 0.42], '#8d7355');
        piece('street-lamp-post', 'cylinder', [-2.7, 1.8, -2.5], [0.09, 2.3, 0.09], '#28373b');
        piece('street-lamp-head', 'box', [-2.7, 3.02, -2.48], [0.42, 0.25, 0.32], '#f3c86d');
        piece('barrier-foot', 'box', [1.72, 0.12, -1.95], [1.4, 0.18, 0.5], '#343b3b');
        piece('barrier-post-left', 'box', [1.05, 0.9, -1.95], [0.12, 1.65, 0.16], '#e9ded0');
        piece('barrier-post-right', 'box', [2.39, 0.9, -1.95], [0.12, 1.65, 0.16], '#e9ded0');
        piece('barrier-rail-top', 'box', [1.72, 1.47, -1.95], [1.42, 0.26, 0.18], '#e6dbcb');
        piece('barrier-rail-low', 'box', [1.72, 0.62, -1.95], [1.42, 0.24, 0.18], '#e6dbcb');
        for (let i = 0; i < 5; i++) {
          piece(`barrier-stripe-${i}`, 'box', [1.18 + i * 0.27, 1.47, -1.83], [0.12, 0.28, 0.03], '#c95743', [0, 0, -0.45]);
        }
        piece('foreground-crate', 'box', [-1.9, 0.18, -0.8], [1.35, 0.42, 0.78], '#ffffff', undefined, 'wood');
      } else if (!provided && environment === 'room') {
        piece('room-wall', 'box', [0, 2.1, -3.5], [8, 6, 0.35], '#ffffff', undefined, 'wood');
        piece('room-window', 'box', [-1.8, 3, -3.2], [1.8, 1.7, 0.1], '#e7c980');
        piece('window-frame', 'box', [-1.8, 3, -3.08], [1.95, 1.85, 0.08], '#ceb892');
        piece('bookcase', 'box', [2.35, 1.65, -2.7], [1.35, 3.4, 0.35], '#493a32');
        for (let row = 0; row < 4; row++) {
          piece(`shelf-${row}`, 'box', [2.35, 0.45 + row * 0.78, -2.45], [1.38, 0.09, 0.38], '#a77a52');
          for (let column = 0; column < 4; column++) {
            piece(`book-${row}-${column}`, 'box', [1.88 + column * 0.3, 0.71 + row * 0.78, -2.48], [0.2, 0.48, 0.22],
              ['#b35b48', '#3e6b69', '#d0ac62', '#536587'][(row + column) % 4]);
          }
        }
        piece('desk-top', 'box', [0, 0.58, -1.25], [3.1, 0.16, 1.1], '#ffffff', undefined, 'wood');
        piece('desk-leg-left', 'box', [-1.25, -0.25, -1.2], [0.16, 1.5, 0.18], '#49392e');
        piece('desk-leg-right', 'box', [1.25, -0.25, -1.2], [0.16, 1.5, 0.18], '#49392e');
        piece('desk-lamp-base', 'cylinder', [0.82, 0.75, -0.85], [0.32, 0.08, 0.32], '#b78e55');
        piece('desk-lamp-stem', 'cylinder', [0.82, 1.03, -0.85], [0.07, 0.5, 0.07], '#b78e55');
        piece('desk-lamp-shade', 'cone', [0.82, 1.33, -0.85], [0.35, 0.3, 0.35], '#e0b45c');
      } else if (!provided && environment === 'park') {
        piece('distant-hill', 'box', [0, 0.8, -4], [8, 2.1, 0.2], '#658e79');
        for (const [index, x] of [-2.8, 2.7].entries()) {
          piece(`tree-${index}-trunk`, 'cylinder', [x, 0.3, -2.8], [0.24, 1.8, 0.24], '#75533a');
          piece(`tree-${index}-crown`, 'sphere', [x, 1.85, -2.8], [1.05, 1.15, 0.8], index ? '#57856e' : '#719774');
          piece(`tree-${index}-crown2`, 'sphere', [x - 0.35, 2.35, -2.72], [0.74, 0.8, 0.72], '#84a87d');
        }
        piece('bench-seat', 'box', [1.55, 0.25, -1.3], [1.65, 0.16, 0.52], '#79523c');
        piece('bench-back', 'box', [1.55, 0.72, -1.52], [1.65, 0.68, 0.14], '#916044');
        for (const x of [0.95, 2.15]) {
          piece(`bench-leg-${x}`, 'box', [x, -0.22, -1.28], [0.12, 0.82, 0.18], '#4a4239');
        }
      } else if (!provided && environment === 'alpine') {
        elements.push(...alpineEnvironment.createAlpineSet(shot.id));
      }

      for (const entry of shot.cast) {
        const character = characters.get(entry.character);
        if (character) elements.push(cartoonCast.characterElement(character, entry, shot.id));
      }
      for (const prop of shot.props || []) {
        const attachment = {
          holderId: `${shot.id}-${prop.character}-model`,
          hand: prop.hand,
          releaseAt: prop.releaseAt,
          flightDuration: prop.flightDuration,
          offset: prop.offset,
          rotationOffset: prop.rotationOffset,
        };
        if (prop.pickup) {
          attachment.pickup = {
            holderId: `${shot.id}-${prop.pickup.character}-model`,
            hand: prop.pickup.hand,
            startAt: prop.pickup.startAt,
            duration: prop.pickup.duration,
            offset: prop.pickup.offset,
            rotationOffset: prop.pickup.rotationOffset,
          };
        }
        elements.push({
          id: `${shot.id}-${prop.id}`,
          type: 'box',
          position: prop.landing,
          scale: [0.3, 0.012, 0.22],
          color: '#f0ead8',
          rotation: [0, 0, 0],
          attachment,
        });
      }

      return {
        id: shot.id,
        title: shot.caption || shot.id,
        duration: shot.end - shot.start,
        background: provided ? provided.background : backgrounds[environment] || '#61727a',
        floorColor: provided ? provided.floorColor : undefined,
        floorTexture: provided ? provided.floorTexture : environment === 'alpine' ? 'snow' : environment === 'street' || environment === 'park' ? 'stone' : 'wood',
        lighting: provided ? provided.lighting : shot.lighting,
        camera: cameraDirection.resolveCameraForShot(shot.camera),
        elements,
      };
    }),
  };
}

module.exports = { cartoonThreeScene };
