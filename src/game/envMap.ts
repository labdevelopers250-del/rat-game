import * as THREE from 'three';

// Builds a procedural PMREM environment texture matched directly to the game's
// warm tungsten tavern interior & cool moonlit night yard so copper pots, chrome
// bumpers, car clearcoat, porcelain, wine bottles, and glazed tiles reflect real
// warm bulbs, glowing windows, hearth fire, and cool twilight moonlight instead
// of generic white studio panels.
export function createHouseEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x13213c);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    color: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    geometries.push(geo);
    materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  // Large dark-indigo moonlit sky dome overhead + warm walnut ground bounce below
  const skyGeo = new THREE.SphereGeometry(28, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x243b66).multiplyScalar(1.08),
    side: THREE.BackSide,
  });
  geometries.push(skyGeo);
  materials.push(skyMat);
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const floorGeo = new THREE.PlaneGeometry(40, 40);
  const floorMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x4c2d17).multiplyScalar(1.2),
    side: THREE.DoubleSide,
  });
  geometries.push(floorGeo);
  materials.push(floorMat);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -6;
  envScene.add(floor);

  // Overhead warm tungsten pendant light pools (creates crisp golden highlights on metals & car roof)
  addPanel(4.2, 4.2, 0xffd284, 3.8, [0, 10, 0]);
  addPanel(2.8, 2.8, 0xffbc5a, 3.1, [-6.5, 9, 3.5]);
  addPanel(2.8, 2.8, 0xffd78c, 3.1, [6.5, 9, -2.5]);

  // Glowing front tavern window strips (gives sleek elongated reflections on car paint & glass!)
  addPanel(3.4, 4.2, 0xffc660, 3.4, [10, 2.0, -7.5]);
  addPanel(3.4, 4.2, 0xffc660, 3.2, [4.5, 2.0, -10.5]);

  // Fiery orange hearth glow bounce on the north-west side
  addPanel(6.5, 4.2, 0xff7824, 3.0, [-9.5, 1.2, -6.5]);

  // Cool silver-blue harvest moon disk & cool skylight fill ribbon
  const moonGeo = new THREE.CircleGeometry(2.6, 24);
  const moonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xdbeaff).multiplyScalar(3.4),
    side: THREE.DoubleSide,
  });
  geometries.push(moonGeo);
  materials.push(moonMat);
  const moonDisk = new THREE.Mesh(moonGeo, moonMat);
  moonDisk.position.set(11, 11, -13);
  moonDisk.lookAt(0, 0, 0);
  envScene.add(moonDisk);

  addPanel(14, 3.6, 0x6c96d6, 1.45, [-10, 8.5, 9]);
  addPanel(10, 3.0, 0x84aee8, 1.2, [12, 6.5, 9]);

  // Subtle dark-timber wall bounce strips so metal reflections have high realistic contrast!
  addPanel(18, 6, 0x26160d, 0.8, [0, 0, 14]);
  addPanel(16, 6, 0x21140c, 0.8, [-14, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.03);
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  pmrem.dispose();
  return rt.texture;
}
