import * as THREE from 'three';

// Procedural placeholder models. Each returns a Group whose origin sits at
// ground level (y=0), facing +Z — same convention expected of uploaded GLBs.

function mat(color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 });
}

function box(w: number, h: number, d: number, color: string, y: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function car(bodyColor: string, roofColor: string, opts?: { long?: boolean; lightbar?: boolean }): THREE.Group {
  const g = new THREE.Group();
  const len = opts?.long ? 5.6 : 4.2;
  g.add(box(1.9, 0.55, len, bodyColor, 0.5));
  g.add(box(1.6, 0.5, len * 0.45, roofColor, 1.0));
  // wheels
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.25, 12);
  const wheelMat = mat('#1a1a1a');
  const zOff = len / 2 - 0.8;
  for (const [wx, wz] of [[-0.95, zOff], [0.95, zOff], [-0.95, -zOff], [0.95, -zOff]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.32, wz);
    g.add(w);
  }
  // headlights
  const hl = box(1.5, 0.15, 0.1, '#ffe9a0', 0.55);
  hl.position.z = len / 2;
  g.add(hl);
  if (opts?.lightbar) {
    const bar = box(1.0, 0.18, 0.4, '#ff3333', 1.35);
    g.add(bar);
    const blue = box(0.45, 0.2, 0.42, '#3355ff', 1.35);
    blue.position.x = -0.27;
    g.add(blue);
  }
  return g;
}

function blueTruck(): THREE.Group {
  const g = new THREE.Group();
  const TRUCK_BLUE = '#0057b8';
  const DEEP_BLUE = '#003d82';
  const FRESH_WHITE = '#f4f8ff';

  // Procedural side-panel livery texture
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = TRUCK_BLUE;
    ctx.fillRect(0, 0, 256, 128);
    // crisp white wave/stripe
    ctx.fillStyle = FRESH_WHITE;
    ctx.fillRect(0, 0, 256, 20);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 20, 256, 7);
    // bold label
    ctx.fillStyle = FRESH_WHITE;
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BLUE TRUCK', 128, 72);
    ctx.fillStyle = '#fde047';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('FRESH DELIVERY', 128, 102);
  }
  const sideTex = new THREE.CanvasTexture(canvas);
  sideTex.colorSpace = THREE.SRGBColorSpace;
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.45, metalness: 0.15 });
  const blueMat = new THREE.MeshStandardMaterial({ color: TRUCK_BLUE, roughness: 0.45, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: FRESH_WHITE, roughness: 0.5, metalness: 0.05 });

  // Refrigerated cargo box (rear) with livery on left & right sides
  const boxGeo = new THREE.BoxGeometry(2.25, 2.05, 3.6);
  const cargoBox = new THREE.Mesh(boxGeo, [
    sideMat, // +X right
    sideMat, // -X left
    roofMat, // +Y top (clean white roof for high top-down readability)
    blueMat, // -Y bottom
    blueMat, // +Z front
    blueMat, // -Z back
  ]);
  cargoBox.position.set(0, 1.35, -0.55);
  cargoBox.castShadow = true;
  cargoBox.receiveShadow = true;
  g.add(cargoBox);

  // Blue stripe & roof refrigeration unit (signature delivery van detail!)
  const roofStripe = box(1.5, 0.08, 2.6, TRUCK_BLUE, 2.41);
  roofStripe.position.z = -0.55;
  g.add(roofStripe);

  const reeferUnit = box(1.1, 0.32, 0.65, '#e2e8f0', 2.52);
  reeferUnit.position.z = 0.85;
  g.add(reeferUnit);

  // Cab (front, facing +Z)
  const cab = box(2.1, 1.35, 1.65, TRUCK_BLUE, 0.98);
  cab.position.z = 1.95;
  g.add(cab);

  // Hood slope
  const hood = box(2.0, 0.72, 0.75, DEEP_BLUE, 0.68);
  hood.position.z = 2.65;
  g.add(hood);

  // Dark tinted windshield
  const windshield = box(1.85, 0.55, 0.12, '#102038', 1.32);
  windshield.position.z = 2.75;
  windshield.rotation.x = -0.22;
  g.add(windshield);

  // Amber cab clearance lights
  for (const lx of [-0.65, 0, 0.65]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.14),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#fbbf24', emissiveIntensity: 0.8 }),
    );
    lamp.position.set(lx, 1.7, 2.55);
    g.add(lamp);
  }

  // Headlights (+Z front)
  for (const hx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.18, 0.12),
      new THREE.MeshStandardMaterial({ color: '#fff6c2', emissive: '#ffe680', emissiveIntensity: 0.9 }),
    );
    hl.position.set(hx, 0.66, 3.04);
    g.add(hl);
  }

  // Taillights (-Z rear)
  for (const tx of [-0.82, 0.82]) {
    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.2, 0.1),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.75 }),
    );
    tl.position.set(tx, 0.62, -2.38);
    g.add(tl);
  }

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12);
  const wheelMat = mat('#1a1a1a');
  for (const [wx, wz] of [[-1.08, 2.0], [1.08, 2.0], [-1.08, -1.45], [1.08, -1.45]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.4, wz);
    g.add(w);
  }
  return g;
}

function truck(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(2.2, 1.4, 2.0, '#b04030', 1.0)); // cab
  const cab = g.children[g.children.length - 1];
  cab.position.z = 2.0;
  g.add(box(2.3, 2.2, 4.0, '#d8d4cc', 1.3)); // box
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
  const wheelMat = mat('#1a1a1a');
  for (const [wx, wz] of [[-1.1, 2.0], [1.1, 2.0], [-1.1, -1.5], [1.1, -1.5], [-1.1, -0.3], [1.1, -0.3]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.42, wz);
    g.add(w);
  }
  return g;
}

function humanoid(shirt: string, pants: string, skin = '#f0b892', capColor?: string): THREE.Group {
  // Chunky GTA-2 top-down proportions so shirt, arms, legs, and stride read clearly from y=26!
  const g = new THREE.Group();

  // Broad torso + shoulders
  g.add(box(0.84, 0.78, 0.44, shirt, 1.28));
  if (capColor) {
    // Crisp white delivery stripe across back/shoulders for instant top-down contrast
    g.add(box(0.86, 0.14, 0.46, '#e0f2fe', 1.52));
  }

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), mat(skin));
  head.position.y = 1.9;
  head.castShadow = true;
  g.add(head);

  if (capColor) {
    // Delivery driver baseball cap (bright blue crown + white visor)
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.14, 12), mat(capColor));
    crown.position.set(0, 2.04, 0);
    g.add(crown);
    const brim = box(0.36, 0.05, 0.24, '#f8fafc', 1.99);
    brim.position.z = 0.18;
    g.add(brim);
  }

  // Pivoted arms clearly outside the torso so they swing visibly from above
  const armL = new THREE.Group();
  armL.name = 'armL';
  armL.position.set(0.55, 1.58, 0);
  armL.add(box(0.24, 0.56, 0.24, shirt, -0.24));
  armL.add(box(0.2, 0.22, 0.2, skin, -0.58));
  g.add(armL);

  const armR = new THREE.Group();
  armR.name = 'armR';
  armR.position.set(-0.55, 1.58, 0);
  armR.add(box(0.24, 0.56, 0.24, shirt, -0.24));
  armR.add(box(0.2, 0.22, 0.2, skin, -0.58));
  g.add(armR);

  // Pivoted legs with bright sneakers that step clearly out in front & behind during walk cycle
  const legL = new THREE.Group();
  legL.name = 'legL';
  legL.position.set(0.22, 0.9, 0);
  legL.add(box(0.28, 0.72, 0.3, pants, -0.38));
  legL.add(box(0.3, 0.18, 0.44, '#f8fafc', -0.8));
  g.add(legL);

  const legR = new THREE.Group();
  legR.name = 'legR';
  legR.position.set(-0.22, 0.9, 0);
  legR.add(box(0.28, 0.72, 0.3, pants, -0.38));
  legR.add(box(0.3, 0.18, 0.44, '#f8fafc', -0.8));
  g.add(legR);

  return g;
}

function barrel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.1, 14), mat('#c23a26'));
  body.position.y = 0.55;
  body.castShadow = true;
  g.add(body);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.18, 14), mat('#e8d44a'));
  stripe.position.y = 0.55;
  g.add(stripe);
  return g;
}

function freshWarehouse(): THREE.Group {
  // Royal-blue & white Miami Fresh Delivery Distribution Warehouse (fits 2x2 lot, faces +Z)
  const g = new THREE.Group();
  const BLUE = '#0057b8';
  const BRIGHT_BLUE = '#0a7cff';
  const WHITE = '#f4f8ff';

  // Concrete loading dock apron
  addPart(g, 7.6, 0.16, 7.6, '#cbd5e1', 0, 0.08, 0);
  // Main warehouse building
  addPart(g, 6.8, 3.6, 5.2, WHITE, 0, 1.96, -0.7);
  // Bold royal-blue Art-Deco fascia band around top
  addPart(g, 7.0, 0.72, 5.4, BLUE, 0, 3.55, -0.7);
  // Neon cyan roofline trim
  addPart(g, 7.08, 0.12, 5.48, '#22e6ff', 0, 3.95, -0.7, true);

  // Rooftop "DEPOT" sign canvas
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 64;
  const sctx = signCanvas.getContext('2d');
  if (sctx) {
    sctx.fillStyle = BLUE;
    sctx.fillRect(0, 0, 256, 64);
    sctx.strokeStyle = '#22e6ff';
    sctx.lineWidth = 4;
    sctx.strokeRect(2, 2, 252, 60);
    sctx.fillStyle = '#ffffff';
    sctx.font = '900 32px system-ui, sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('FRESH DEPOT', 128, 43);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 });
  const signBox = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 0.28), [
    mat(BLUE), mat(BLUE), mat(BLUE), mat(BLUE), signMat, signMat,
  ]);
  signBox.position.set(0, 4.45, 1.65);
  signBox.castShadow = true;
  g.add(signBox);

  // Two roll-up loading bay doors on front (+Z)
  for (const bx of [-1.65, 1.65]) {
    addPart(g, 2.2, 2.2, 0.14, '#334155', bx, 1.25, 1.92);
    addPart(g, 2.0, 0.14, 0.18, '#64748b', bx, 1.9, 1.94);
    addPart(g, 2.0, 0.14, 0.18, '#64748b', bx, 1.35, 1.94);
    addPart(g, 2.0, 0.14, 0.18, '#64748b', bx, 0.8, 1.94);
    // Loading dock canopy
    addPart(g, 2.5, 0.16, 1.1, BRIGHT_BLUE, bx, 2.55, 2.4);
  }

  // Stacked grocery pallets outside loading dock
  addPart(g, 0.9, 0.18, 0.9, '#b07d4f', -2.8, 0.25, 2.6);
  addPart(g, 0.72, 0.62, 0.72, '#0a7cff', -2.8, 0.65, 2.6);
  addPart(g, 0.9, 0.18, 0.9, '#b07d4f', 2.8, 0.25, 2.6);
  addPart(g, 0.72, 0.62, 0.72, '#22c55e', 2.8, 0.65, 2.6);

  return g;
}

function watchdog(): THREE.Group {
  // Chunky low-poly neighborhood watchdog (faces +Z, animated legs + tail!)
  const g = new THREE.Group();
  const FUR = '#9a5b32';
  const DARK = '#4a2812';

  // Body
  addPart(g, 0.62, 0.52, 1.15, FUR, 0, 0.62, 0);
  // Bright red collar
  addPart(g, 0.66, 0.16, 0.2, '#ef4444', 0, 0.74, 0.48);
  // Head & snout (+Z)
  addPart(g, 0.56, 0.48, 0.52, FUR, 0, 0.92, 0.68);
  addPart(g, 0.34, 0.26, 0.34, DARK, 0, 0.82, 1.02);
  // Floppy dark ears
  addPart(g, 0.14, 0.32, 0.22, DARK, 0.3, 0.92, 0.64);
  addPart(g, 0.14, 0.32, 0.22, DARK, -0.3, 0.92, 0.64);

  // Pivoted wagging tail
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(0, 0.8, -0.58);
  const tailMesh = addPart(tail, 0.14, 0.42, 0.14, DARK, 0, 0.18, -0.1);
  tailMesh.rotation.x = -0.45;
  g.add(tail);

  // Pivoted front/back legs for bounding run cycle
  const frontLegs = new THREE.Group();
  frontLegs.name = 'frontLegs';
  frontLegs.position.set(0, 0.45, 0.38);
  addPart(frontLegs, 0.18, 0.48, 0.18, DARK, 0.22, -0.22, 0);
  addPart(frontLegs, 0.18, 0.48, 0.18, DARK, -0.22, -0.22, 0);
  g.add(frontLegs);

  const backLegs = new THREE.Group();
  backLegs.name = 'backLegs';
  backLegs.position.set(0, 0.45, -0.38);
  addPart(backLegs, 0.18, 0.48, 0.18, DARK, 0.22, -0.22, 0);
  addPart(backLegs, 0.18, 0.48, 0.18, DARK, -0.22, -0.22, 0);
  g.add(backLegs);

  return g;
}

function bridgeRamp(): THREE.Group {
  // Wide 2-lane broken bridge stunt ramp (climbs toward +Z, spans full 2-tile avenue width!)
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-2.4, 0);
  shape.lineTo(2.4, 0);
  shape.lineTo(2.4, 1.55);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, { depth: 7.2, bevelEnabled: false });
  extrude.center();
  const rampMesh = new THREE.Mesh(extrude, mat('#3d3354'));
  rampMesh.rotation.y = -Math.PI / 2;
  rampMesh.position.set(0, 0.775, 0);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  g.add(rampMesh);

  // Broken concrete jagged lip + neon launch chevrons
  const slopeAngle = Math.atan2(1.55, 4.8);
  for (const [zOff, color] of [[-1.1, '#22e6ff'], [0.2, '#ff4fa3'], [1.5, '#ffd166']] as [number, string][]) {
    const y = 0.75 + (zOff + 2.4) * (1.55 / 4.8) * 0.52;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.09, 0.38), glowMat(color, 0.9));
    stripe.position.set(0, Math.max(0.25, y), zOff);
    stripe.rotation.x = -slopeAngle;
    g.add(stripe);
  }

  // Flashing amber/orange BRIDGE OUT warning barricades on left & right shoulders
  for (const sx of [-3.35, 3.35]) {
    addPart(g, 0.4, 1.15, 0.4, '#f97316', sx, 1.35, 1.9);
    addPart(g, 0.46, 0.24, 0.46, '#fde047', sx, 2.02, 1.9, true);
  }
  return g;
}

function stuntRamp(): THREE.Group {
  // Low-poly Miami neon stunt jump ramp (faces +Z, climbs from -Z to +Z)
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-2.1, 0);
  shape.lineTo(2.1, 0);
  shape.lineTo(2.1, 1.35);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, { depth: 3.1, bevelEnabled: false });
  extrude.center();
  // Rotate so the slope climbs toward +Z
  const rampMesh = new THREE.Mesh(extrude, mat('#30204d'));
  rampMesh.rotation.y = -Math.PI / 2;
  rampMesh.position.set(0, 0.675, 0);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  g.add(rampMesh);

  // Bright Miami neon cyan & pink chevron strips along the ramp slope
  const slopeAngle = Math.atan2(1.35, 4.2);
  for (const [zOff, color] of [[-1.0, '#22e6ff'], [0.0, '#ff4fa3'], [1.0, '#ffd166']] as [number, string][]) {
    const y = 0.72 + (zOff + 2.1) * (1.35 / 4.2) * 0.5 - 0.02;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 0.32), glowMat(color, 0.85));
    stripe.position.set(0, Math.max(0.2, y), zOff);
    stripe.rotation.x = -slopeAngle;
    g.add(stripe);
  }
  return g;
}

function tropicalBush(): THREE.Group {
  const g = new THREE.Group();
  const leafDark = mat('#176b53');
  const leafBright = mat('#229972');
  const bloomPink = mat('#ff5c93');
  const bloomGold = mat('#ffd166');

  const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), leafDark);
  main.position.set(0, 0.55, 0);
  main.scale.set(1.2, 0.85, 1.15);
  main.castShadow = true;
  g.add(main);

  const side = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), leafBright);
  side.position.set(0.55, 0.42, 0.25);
  side.castShadow = true;
  g.add(side);

  // Tiny Miami hibiscus blooms
  for (const [bx, by, bz, m] of [
    [-0.35, 0.95, 0.3, bloomPink],
    [0.25, 1.02, -0.22, bloomPink],
    [0.65, 0.72, 0.35, bloomGold],
  ] as [number, number, number, THREE.MeshStandardMaterial][]) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), m);
    fl.position.set(bx, by, bz);
    g.add(fl);
  }
  return g;
}

function tree(): THREE.Group {
  // Miami Palm Tree
  const g = new THREE.Group();
  const trunkMat = mat('#7c5243');
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 - i * 0.015, 0.18 - i * 0.015, 0.95, 7),
      trunkMat,
    );
    seg.position.set(i * 0.12, 0.45 + i * 0.85, 0);
    seg.rotation.z = -0.14;
    seg.castShadow = true;
    g.add(seg);
  }
  // Fanning tropical palm fronds
  const frondMat = mat('#1d7a5f');
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(0.42, 3.55, 0);
    pivot.rotation.y = angle;
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 1.9), frondMat);
    frond.position.set(0, -0.1, 0.95);
    frond.rotation.x = 0.36;
    frond.castShadow = true;
    pivot.add(frond);
    g.add(pivot);
  }
  return g;
}

function streetlight(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.5, 8), mat('#444a50'));
  pole.position.y = 2.25;
  pole.castShadow = true;
  g.add(pole);
  const head = box(0.35, 0.9, 0.35, '#2a2a2e', 4.0);
  g.add(head);
  for (const [y, c] of [[4.3, '#ff4444'], [4.0, '#ffcc33'], [3.7, '#44cc44']] as [number, string][]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7 }));
    lamp.position.set(0, y, 0.19);
    g.add(lamp);
  }
  return g;
}

function pistol(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.12, 0.14, 0.5, '#2a2a30', 0.35));
  const grip = box(0.12, 0.3, 0.14, '#4a3a2a', 0.18);
  grip.position.z = -0.15;
  g.add(grip);
  return g;
}

function glowMat(color: string, intensity = 0.65): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.3,
  });
}

function addPart(
  g: THREE.Group,
  w: number,
  h: number,
  d: number,
  color: string,
  x: number,
  y: number,
  z: number,
  emissive = false,
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    emissive ? glowMat(color, 0.55) : mat(color),
  );
  m.position.set(x, y, z);
  m.castShadow = !emissive;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

/** 1. Coral Gables Spanish Mediterranean Villa (stucco + terracotta hipped roofs + arched porch) */
function miamiSpanishVilla(): THREE.Group {
  const g = new THREE.Group();
  const STUCCO = '#f7d6c1';
  const TRIM = '#fff5eb';
  const ROOF = '#c85a44';
  const WIN = '#ffd98a';

  // Paved courtyard base
  addPart(g, 6.8, 0.14, 6.8, '#d9b9a6', 0, 0.07, 0);
  // Main villa body
  addPart(g, 5.8, 2.7, 4.4, STUCCO, 0, 1.42, -0.5);
  // Protruding front portico wing (facing +Z)
  addPart(g, 3.0, 2.4, 2.0, '#f3c3ad', -1.2, 1.27, 1.8);
  // Covered porch roof & columns on right front
  addPart(g, 2.6, 0.22, 1.8, TRIM, 1.4, 2.35, 1.75);
  addPart(g, 0.24, 2.2, 0.24, TRIM, 0.4, 1.2, 2.45);
  addPart(g, 0.24, 2.2, 0.24, TRIM, 2.45, 1.2, 2.45);

  // Main terracotta hipped roof
  const mainRoof = new THREE.Mesh(new THREE.ConeGeometry(4.35, 1.65, 4), mat(ROOF));
  mainRoof.position.set(0, 3.58, -0.5);
  mainRoof.rotation.y = Math.PI / 4;
  mainRoof.scale.set(1.06, 1, 0.84);
  mainRoof.castShadow = true;
  g.add(mainRoof);

  // Portico terracotta roof
  const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.05, 4), mat('#b84d3a'));
  wingRoof.position.set(-1.2, 2.98, 1.8);
  wingRoof.rotation.y = Math.PI / 4;
  wingRoof.scale.set(1.05, 1, 0.78);
  wingRoof.castShadow = true;
  g.add(wingRoof);

  // Warm Spanish arched-look door & glowing windows
  addPart(g, 0.9, 1.65, 0.12, '#6b3a2c', 1.4, 0.96, 1.72);
  addPart(g, 1.1, 0.9, 0.1, WIN, -1.2, 1.45, 2.82, true);
  addPart(g, 0.95, 0.85, 0.1, WIN, -2.92, 1.45, -0.4, true);
  addPart(g, 0.95, 0.85, 0.1, WIN, 2.92, 1.45, -0.4, true);
  // Teal shutters
  addPart(g, 0.22, 0.95, 0.12, '#2d9c92', -1.86, 1.45, 2.82);
  addPart(g, 0.22, 0.95, 0.12, '#2d9c92', -0.54, 1.45, 2.82);

  return g;
}

/** 2. South Beach Art Deco Bungalow (pastel flamingo pink + stepped ziggurat parapet + eyebrow awnings + neon trim) */
function miamiArtDeco(): THREE.Group {
  const g = new THREE.Group();
  const PINK = '#f28bb2';
  const WHITE = '#fff7fb';
  const NEON_CYAN = '#22e6ff';

  // Terrazzo base & front steps
  addPart(g, 6.6, 0.16, 6.6, '#d9c4d6', 0, 0.08, 0);
  addPart(g, 2.2, 0.18, 0.9, WHITE, 0, 0.12, 3.0);

  // Main Art Deco volume
  addPart(g, 5.8, 3.0, 4.8, PINK, 0, 1.58, -0.1);
  // Stepped central ziggurat facade tower
  addPart(g, 2.4, 3.85, 5.1, '#f7a3c4', 0, 2.0, 0.05);
  addPart(g, 1.5, 4.35, 4.9, WHITE, 0, 2.25, 0.02);

  // Classic Miami Beach horizontal eyebrow awnings
  addPart(g, 6.1, 0.14, 0.65, WHITE, 0, 2.25, 2.55);
  addPart(g, 1.8, 0.14, 0.55, WHITE, -1.9, 1.35, 2.55);
  addPart(g, 1.8, 0.14, 0.55, WHITE, 1.9, 1.35, 2.55);

  // Neon cyan Deco speed-lines
  addPart(g, 5.9, 0.12, 0.12, NEON_CYAN, 0, 2.95, 2.34, true);
  addPart(g, 2.5, 0.12, 0.12, '#ffd166', 0, 3.72, 2.62, true);

  // Vertical glass-block entry + warm glowing windows
  addPart(g, 0.85, 2.2, 0.14, '#7ef4ff', 0, 1.5, 2.62, true);
  addPart(g, 1.2, 0.8, 0.1, '#ffe08a', -1.9, 1.78, 2.34, true);
  addPart(g, 1.2, 0.8, 0.1, '#ffe08a', 1.9, 1.78, 2.34, true);

  return g;
}

/** 3. Coconut Grove Mid-Century Modern (MiMo) Ranch (butterfly/slanted roof + carport + turquoise pool!) */
function miamiMidcentury(): THREE.Group {
  const g = new THREE.Group();
  const CREAM = '#f6efe6';
  const TEAL = '#3fb8af';
  const WOOD = '#b86f4c';

  // Concrete patio & driveway slab
  addPart(g, 6.8, 0.12, 6.8, '#d4c9c2', 0, 0.06, 0);

  // Main low-slung ranch body
  addPart(g, 4.4, 2.25, 5.2, CREAM, -0.9, 1.2, -0.3);
  // Warm cedar wood accent wall
  addPart(g, 1.5, 2.25, 0.14, WOOD, -2.1, 1.2, 2.34);

  // Wide overhanging slanted MiMo roof
  const roof = addPart(g, 5.4, 0.24, 6.0, '#ffffff', -0.7, 2.55, -0.2);
  roof.rotation.z = 0.14;

  // Breezy flat carport / patio canopy on right
  addPart(g, 2.3, 0.16, 3.0, TEAL, 2.1, 2.15, 0.9);
  addPart(g, 0.16, 2.05, 0.16, '#ffffff', 3.1, 1.1, 2.2);
  addPart(g, 0.16, 2.05, 0.16, '#ffffff', 3.1, 1.1, -0.4);

  // Backyard/side turquoise swimming pool!
  addPart(g, 2.2, 0.14, 2.3, '#e8dfd5', 2.0, 0.12, -1.9);
  addPart(g, 1.75, 0.16, 1.85, '#18d8f0', 2.0, 0.14, -1.9, true);

  // Floor-to-ceiling glowing picture windows
  addPart(g, 2.2, 1.55, 0.12, '#ffd479', -0.2, 1.05, 2.34, true);
  addPart(g, 0.12, 1.4, 2.6, '#ffd479', 1.32, 1.1, -0.6, true);

  return g;
}

/** 4. Key West Conch Cottage (mint pastel walls + wrap-around porch + bright coral door + metal hip roof) */
function miamiKeyWest(): THREE.Group {
  const g = new THREE.Group();
  const MINT = '#8be0cc';
  const WHITE = '#f8fafc';
  const METAL_ROOF = '#cbd5e1';

  // Raised wooden deck foundation
  addPart(g, 6.4, 0.35, 6.4, '#b89476', 0, 0.18, 0);

  // Cottage body
  addPart(g, 5.0, 2.5, 4.2, MINT, 0, 1.6, -0.6);

  // Wrap-around porch roof + white railings & posts
  addPart(g, 6.2, 0.18, 1.8, METAL_ROOF, 0, 2.65, 2.15);
  for (const px of [-2.8, -1.1, 1.1, 2.8]) {
    addPart(g, 0.16, 2.25, 0.16, WHITE, px, 1.48, 2.9);
  }
  addPart(g, 2.0, 0.45, 0.1, WHITE, -1.95, 0.58, 2.9);
  addPart(g, 2.0, 0.45, 0.1, WHITE, 1.95, 0.58, 2.9);

  // Pitched corrugated-style metal roof
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.15, 1.8, 4), mat(METAL_ROOF));
  roof.position.set(0, 3.72, -0.6);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.02, 1, 0.88);
  roof.castShadow = true;
  g.add(roof);

  // Bright flamingo-coral front door + glowing cottage windows
  addPart(g, 0.9, 1.75, 0.12, '#ff5c8a', 0, 1.25, 1.54);
  addPart(g, 1.0, 0.95, 0.1, '#ffe49e', -1.55, 1.65, 1.54, true);
  addPart(g, 1.0, 0.95, 0.1, '#ffe49e', 1.55, 1.65, 1.54, true);

  return g;
}

/** 5. Brickell / Bayfront Modern Villa (cantilevered white cubes + lavender accent + corner glass + lap pool) */
function miamiModernCube(): THREE.Group {
  const g = new THREE.Group();
  const WHITE = '#f5f3ff';
  const LAVENDER = '#a78bfa';
  const DARK_FRAME = '#1e1633';

  // Sleek stone pad
  addPart(g, 6.8, 0.14, 6.8, '#cfc7db', 0, 0.07, 0);

  // Ground floor modern block
  addPart(g, 5.2, 2.1, 4.6, WHITE, -0.4, 1.12, -0.4);
  // Second floor cantilevered block
  addPart(g, 5.8, 2.0, 3.8, WHITE, 0.2, 3.15, 0.25);
  // Lavender architectural feature wall
  addPart(g, 1.4, 4.15, 4.8, LAVENDER, -2.55, 2.14, -0.2);

  // Dark window frames & glowing modern glass
  addPart(g, 3.0, 1.55, 0.14, DARK_FRAME, 0.4, 1.1, 1.92);
  addPart(g, 2.75, 1.35, 0.16, '#ffd17a', 0.4, 1.1, 1.94, true);

  addPart(g, 3.8, 1.35, 0.14, DARK_FRAME, 0.6, 3.15, 2.16);
  addPart(g, 3.55, 1.15, 0.16, '#67e8f9', 0.6, 3.15, 2.18, true);

  // Cantilevered glass balcony trim
  addPart(g, 3.6, 0.42, 0.08, '#38bdf8', 0.6, 2.35, 2.45, true);

  // Sleek neon-blue lap pool along the front-right edge
  addPart(g, 1.35, 0.16, 4.2, '#0ea5e9', 2.55, 0.14, -0.3, true);

  return g;
}

export function createBuiltinModel(key: string): THREE.Group {
  switch (key) {
    case 'blue_truck': return blueTruck();
    case 'miami_spanish_villa': return miamiSpanishVilla();
    case 'miami_art_deco': return miamiArtDeco();
    case 'miami_midcentury': return miamiMidcentury();
    case 'miami_key_west': return miamiKeyWest();
    case 'miami_modern_cube': return miamiModernCube();
    case 'sedan': return car('#ff6b9d', '#ffe4ef');
    case 'police': return car('#f5f3ff', '#2a1c4d', { lightbar: true });
    case 'truck': return truck();
    case 'player': return humanoid('#0a7cff', '#475569', '#f0b892', '#0057b8');
    case 'pedestrian': return humanoid('#7a8a5a', '#444');
    case 'barrel': return barrel();
    case 'tree': return tree();
    case 'bush': return tropicalBush();
    case 'ramp': return stuntRamp();
    case 'bridge_ramp': return bridgeRamp();
    case 'warehouse': return freshWarehouse();
    case 'dog': return watchdog();
    case 'streetlight': return streetlight();
    case 'pistol': return pistol();
    default: {
      const g = new THREE.Group();
      g.add(box(1, 1, 1, '#ff00ff', 0.5)); // missing-model marker
      return g;
    }
  }
}
