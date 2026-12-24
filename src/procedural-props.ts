import * as THREE from 'three';

export function createCoffeeMug(color: string) {
  const mug = new THREE.Group();
  const ceramic = new THREE.MeshStandardMaterial({ color, roughness: 0.28 });
  const coffee = new THREE.MeshStandardMaterial({ color: '#573522', roughness: 0.34 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.4, 0.92, 32, 1, true), ceramic);
  body.position.y = 0.47;
  mug.add(body);

  const interior = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.36, 0.77, 32, 1, true), ceramic);
  interior.position.y = 0.47;
  mug.add(interior);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 10, 32), ceramic);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.92;
  mug.add(rim);

  const surface = new THREE.Mesh(new THREE.CircleGeometry(0.36, 32), coffee);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.84;
  mug.add(surface);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.065, 10, 28), ceramic);
  handle.position.set(0.48, 0.5, 0);
  mug.add(handle);

  return mug;
}
