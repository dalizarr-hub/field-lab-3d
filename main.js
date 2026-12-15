import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const description = document.createElement('p');
description.textContent = 'Explore electric fields from different charge distributions';
document.body.appendChild(description);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(45, 600 / 400, 0.1, 100);
camera.position.set(3, 2, 4);

const axes = new THREE.AxesHelper(3);
const axesToggle = document.querySelector('#show-axes');
axes.visible = axesToggle?.checked ?? false;
scene.add(axes);

axesToggle?.addEventListener('change', () => {
  axes.visible = axesToggle.checked;
});

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(600, 400);
document.body.appendChild(renderer.domElement);

const charge = new THREE.Mesh(
  new THREE.SphereGeometry(0.55, 48, 32),
  new THREE.MeshStandardMaterial({ color: 0x3399ff, roughness: 0.5 })
);
scene.add(charge);

const keyLight = new THREE.DirectionalLight(0xffffff, 3);
keyLight.position.set(3, 4, 5);
scene.add(keyLight);
scene.add(new THREE.AmbientLight(0xffffff, 0.4));

charge.position.set(-0.8, 0, 0);

const rightCharge = new THREE.Mesh(
  charge.geometry,
  charge.material.clone()
);
rightCharge.position.set(0.8, 0, 0);
scene.add(rightCharge);

const sources = [
  {
    mesh: charge,
    slider: document.querySelector('#charge'),
    readout: document.querySelector('#charge-value')
  },
  {
    mesh: rightCharge,
    slider: document.querySelector('#charge-2'),
    readout: document.querySelector('#charge-2-value')
  }
];

const fieldArrows = [];
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

for (const { radius, count } of [
  { radius: 1.85, count: 18 },
  { radius: 2.45, count: 30 }
]) {
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const angle = i * goldenAngle;
    const horizontal = Math.sqrt(1 - y ** 2);

    const outward = new THREE.Vector3(
      horizontal * Math.cos(angle),
      y,
      horizontal * Math.sin(angle)
    );
    const point = outward.clone().multiplyScalar(radius);
    const arrow = new THREE.ArrowHelper(outward, point, 0.5, 0xffd166);

    scene.add(arrow);
    fieldArrows.push({ arrow, point });
  }
}
const probeSlider = document.querySelector('#probe-x');
const probePositionValue = document.querySelector('#probe-x-value');
const probeFieldValue = document.querySelector('#probe-field');

const probe = new THREE.Mesh(
  new THREE.SphereGeometry(0.07, 20, 16),
  new THREE.MeshBasicMaterial({ color: 0x7dff9b })
);
scene.add(probe);

function updateProbe(chargeValues) {
  const x = Number(probeSlider.value);
  probe.position.set(x, 0, 0);
  probePositionValue.textContent = x.toFixed(2);
const insideChargeMarker = sources.some(({ mesh }) =>
  mesh.visible &&
  probe.position.distanceTo(mesh.position) <= mesh.geometry.parameters.radius
);

probe.visible = !insideChargeMarker;

if (insideChargeMarker) {
  probeFieldValue.textContent =
    'Probe is inside a charge marker. Move it outside to measure the field.';
  return;
}
  let ex = 0;

  for (let i = 0; i < sources.length; i++) {
    const q = chargeValues[i];
    if (q === 0) continue;

    const dx = x - sources[i].mesh.position.x;
    if (Math.abs(dx) < 1e-9) {
      probeFieldValue.textContent = 'Undefined at the point charge';
      return;
    }

    // 8.99 includes the conversion from nanocoulombs to coulombs.
    ex += 8.99 * q * dx / Math.abs(dx) ** 3;
  }

  probeFieldValue.textContent =
    `|E| = ${Math.abs(ex).toFixed(2)} N/C, Ex = ${ex.toFixed(2)} N/C`;
}
   const sliceToggle = document.querySelector('#show-slice');
   const equipotentialToggle = document.querySelector('#show-equipotentials');
const sliceSize = 5; // Width and height in meters
const sliceResolution = 101;

 const sliceCanvas = document.createElement('canvas');
const textureScale = 4;

sliceCanvas.width = sliceResolution * textureScale;
sliceCanvas.height = sliceResolution * textureScale;

const sliceContext = sliceCanvas.getContext('2d');
sliceContext.scale(textureScale, textureScale);
sliceContext.lineCap = 'round';

const sliceTexture = new THREE.CanvasTexture(sliceCanvas);
sliceTexture.colorSpace = THREE.SRGBColorSpace;

const fieldSlice = new THREE.Mesh(
  new THREE.PlaneGeometry(sliceSize, sliceSize),
  new THREE.MeshBasicMaterial({
    map: sliceTexture,
    side: THREE.DoubleSide,
transparent: true
  })
);
fieldSlice.visible = sliceToggle.checked;
scene.add(fieldSlice);

function updateSlice(chargeValues) {
  fieldSlice.visible = sliceToggle.checked || equipotentialToggle.checked;
  if (!fieldSlice.visible) return;

  sliceContext.clearRect(0, 0, sliceResolution, sliceResolution);
    
  if (!sliceToggle.checked) {
    drawEquipotentials(chargeValues);
    sliceTexture.needsUpdate = true;
    return;
  }

  const pixelSize = sliceSize / sliceResolution;

  for (let row = 0; row < sliceResolution; row++) {
    const y = sliceSize / 2 - (row + 0.5) * pixelSize;

    for (let col = 0; col < sliceResolution; col++) {
      const x = (col + 0.5) * pixelSize - sliceSize / 2;
      let ex = 0;
      let ey = 0;
      let atCharge = false;

      for (let i = 0; i < sources.length; i++) {
        const q = chargeValues[i];
        if (q === 0) continue;

        const dx = x - sources[i].mesh.position.x;
        const r = Math.hypot(dx, y);

        if (r < 1e-9) {
          atCharge = true;
          break;
        }

        const factor = 8.99 * q / r ** 3;
        ex += factor * dx;
        ey += factor * y;
      }

      // A logarithmic scale makes weak fields easier to see.
      const strength = Math.hypot(ex, ey);
      const t = Math.min(Math.log1p(strength) / Math.log1p(50), 1);

      sliceContext.fillStyle = atCharge
        ? '#888888'
        : `hsl(${225 - 175 * t}, 90%, ${12 + 48 * t}%)`;
      sliceContext.fillRect(col, row, 1, 1);
    }
  }
  if (equipotentialToggle.checked) {
    drawEquipotentials(chargeValues);
  }
  sliceTexture.needsUpdate = true;
}
 
function drawEquipotentials(chargeValues) {
  if (chargeValues.every(q => q === 0)) return;

  const step = sliceSize / sliceResolution;
  const levels = [-10, -5, 0, 5, 10];

  // Sample voltage at the corners of the heatmap pixels.
  const grid = Array.from({ length: sliceResolution + 1 }, (_, row) =>
    Array.from({ length: sliceResolution + 1 }, (_, col) => {
      const x = col * step - sliceSize / 2;
      const y = sliceSize / 2 - row * step;
      let voltage = 0;

      for (let i = 0; i < sources.length; i++) {
        const q = chargeValues[i];
        if (q === 0) continue;

        const r = Math.hypot(x - sources[i].mesh.position.x, y);
        if (r < 1e-9) return NaN;
        voltage += 8.99 * q / r;
      }

      return voltage;
    })
  );

  function traceTriangle(corners, level) {
    if (corners.some(corner => !Number.isFinite(corner[2]))) return;

    const crossings = [];

    for (let i = 0; i < 3; i++) {
      const [ax, ay, av] = corners[i];
      const [bx, by, bv] = corners[(i + 1) % 3];
      if ((av < level) === (bv < level)) continue;

      const t = (level - av) / (bv - av);
      crossings.push([ax + t * (bx - ax), ay + t * (by - ay)]);
    }

    if (crossings.length === 2) {
      sliceContext.moveTo(...crossings[0]);
      sliceContext.lineTo(...crossings[1]);
    }
  }

  for (const level of levels) {
    sliceContext.beginPath();

    for (let row = 0; row < sliceResolution; row++) {
      for (let col = 0; col < sliceResolution; col++) {
        const a = [col, row, grid[row][col]];
        const b = [col + 1, row, grid[row][col + 1]];
        const c = [col + 1, row + 1, grid[row + 1][col + 1]];
        const d = [col, row + 1, grid[row + 1][col]];

        traceTriangle([a, b, c], level);
        traceTriangle([a, c, d], level);
      }
    }

    sliceContext.strokeStyle = level === 0 ? '#43f5ff' : '#ffffff';
    sliceContext.lineWidth = level === 0 ? 0.8 : 0.5;
    sliceContext.stroke();
  }
}
  function updateField() {
const mode = document.querySelector('#field-mode').value;
  const isPoint = mode === 'point';
  const leftValue = Number(sources[0].slider.value);
  const rightValue =
    mode === 'two' ? Number(sources[1].slider.value) :
    mode === 'dipole' ? -leftValue : 0;
  const chargeValues = [leftValue, rightValue];

  charge.position.x = isPoint ? 0 : -0.8;
  rightCharge.visible = !isPoint;
  document.querySelector('#right-charge-controls').hidden = mode !== 'two';
  document.querySelector('label[for="charge"]').textContent =
    isPoint ? 'Charge (nC)' : 'Left charge (nC)';

  sources.forEach(({ mesh, readout }, i) => {
    const q = chargeValues[i];
    readout.textContent = q.toFixed(1);
    mesh.material.color.setHex(
      q === 0 ? 0x888888 : q > 0 ? 0x3399ff : 0xff7043
    );
  });

  updateProbe(chargeValues);
  updateSlice(chargeValues);
  for (const { arrow, point } of fieldArrows) {
    const field = new THREE.Vector3();

    for (let i = 0; i < sources.length; i++) {
      const displacement = point.clone().sub(sources[i].mesh.position);
      const distance = displacement.length();

      // Add this charge's contribution, proportional to q * r̂ / r².
      field.addScaledVector(displacement, chargeValues[i] / distance ** 3);
    }

    const strength = field.length();
    arrow.visible = strength > 1e-8;
    if (!arrow.visible) continue;

    const direction = field.normalize();
    const length = THREE.MathUtils.clamp(strength, 0.12, 0.85);

    arrow.setDirection(direction);
    arrow.setLength(length, length * 0.28, length * 0.16);
    arrow.position.copy(point).addScaledVector(direction, -length / 2);
  }
}

for (const { slider } of sources) {
  slider.addEventListener('input', updateField);
}
document.querySelector('#field-mode').addEventListener('change', updateField);
probeSlider.addEventListener('input', updateField);
sliceToggle.addEventListener('change', updateField);
equipotentialToggle.addEventListener('change', updateField);
updateField();

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.update();

renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
});