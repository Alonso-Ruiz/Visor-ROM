(function(){
"use strict";
const THREE=window.THREE;
const $=id=>document.getElementById(id);
const modal=$('modal-modelo'),mount=$('modelo-canvas'),loader=new THREE.GLTFLoader();

let renderer,scene,camera,controls,current=null,originalMaterials=new Map(),generation=0,isTsb=false,start=null,selectedPaletteEntry=null,modelKey='tsb',meshByIndex=[];

const directions = {
  iso: [1, 1, 1], planta: [0, 1, 0], frontal: [0, 0, 1],
  izquierda: [-1, 0, 0], derecha: [1, 0, 0], posterior: [0, 0, -1], inferior: [0, -1, 0]
};
const viewButtons = modal.querySelectorAll('[data-vista]');
const modelSize = new THREE.Vector3();
const pan = new THREE.Vector2();
const cube = $('cubo-caras');
const vertical = new THREE.Vector3(0, 1, 0);
let turn = null;

// Las fachadas de Limatambo y de las dos variantes en esquina miran hacia -X en sus GLB.
function viewAngle() {
  return !isTsb || modelKey === 'tsb-T3_C' || modelKey === 'tsb-T3_F' ? -Math.PI / 2 : 0;
}

let yaw = 0, pitch = 0;
function orient(frontAngle, elevation, distance) {
  yaw = THREE.MathUtils.clamp(frontAngle, -Math.PI / 2, Math.PI / 2);
  pitch = THREE.MathUtils.clamp(elevation, -Math.PI / 2, Math.PI / 2);
  camera.quaternion.setFromEuler(new THREE.Euler(-pitch, yaw + viewAngle(), 0, 'YXZ'));
  applyOrientation(distance);
}

function setView(view, animate = false, resetZoom = !animate, vector = directions[view]) {
  if (!current || vector[2] < 0) return;
  const [x, y, z] = vector;
  const span = modelSize.length() || 1;
  camera.near = span / 1000;
  camera.far = 4 * span;
  if (resetZoom) {
    camera.zoom = 1;
    pan.set(0, 0);
  }
  turn = { yaw, pitch, toYaw: Math.atan2(x, z), toPitch: Math.atan2(y, Math.hypot(x, z)), start: performance.now(), distance: 2 * span };
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) updateTurn(turn.start + 900);
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.vista === view));
}

function updateTurn(now) {
  if (!turn || !current) return;
  const t = now >= turn.start + 900 ? 1 : Math.max(0, (now - turn.start) / 900);
  const progress = t * t * (3 - 2 * t);
  orient(THREE.MathUtils.lerp(turn.yaw, turn.toYaw, progress), THREE.MathUtils.lerp(turn.pitch, turn.toPitch, progress), turn.distance);
  if (t === 1) turn = null;
}

function applyOrientation(distance) {
  camera.position.set(0, 0, distance).applyQuaternion(camera.quaternion);
  camera.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  camera.updateMatrixWorld();
  frameModel(mount.clientWidth, mount.clientHeight);
  // CSS invierte el eje Y respecto a Three.js.
  const relative = camera.quaternion.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(vertical, viewAngle()));
  const matrix = new THREE.Matrix4().makeRotationFromQuaternion(relative).elements;
  for (const i of [1, 4, 6, 9]) matrix[i] *= -1;
  cube.style.transform = 'rotateX(-12deg) rotateY(-15deg) matrix3d(' + matrix.join(',') + ')';
}

function enableCubeDrag() {
  const handle = cube.parentElement;
  for (const face of cube.querySelectorAll('button')) {
    const view = face.dataset.vista;
    const label = face.textContent;
    const normal = new THREE.Vector3(...directions[view]);
    const up = view === 'planta' ? new THREE.Vector3(0, 0, -1) : vertical;
    const right = new THREE.Vector3().crossVectors(up, normal);
    face.replaceChildren();
    for (const y of [1, 0, -1]) {
      for (const x of [-1, 0, 1]) {
        const zone = document.createElement('span');
        if (x || y) {
          zone.className = 'zona-angular';
          const vector = normal.clone().addScaledVector(right, x).addScaledVector(up, y);
          zone.onclick = event => {
            event.stopPropagation();
            setView(null, true, false, vector.toArray());
          };
        } else {
          zone.className = 'zona-central';
          zone.textContent = label;
        }
        face.append(zone);
      }
    }
  }
  let drag, moved = false;
  handle.onpointerdown = event => {
    if (!current || !event.isPrimary || event.button !== 0) return;
    turn = null;
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      yaw, pitch,
      distance: camera.position.length(), ring: event.target.classList.contains('cubo-aro')
    };
    moved = false;
    event.target.setPointerCapture(event.pointerId);
  };
  handle.onpointermove = event => {
    if (!drag || event.pointerId !== drag.id || !current) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    const yaw = drag.yaw - dx * 0.018;
    const pitch = drag.ring ? drag.pitch : THREE.MathUtils.clamp(drag.pitch + dy * 0.018, -Math.PI / 2, Math.PI / 2);
    orient(yaw, pitch, drag.distance);
    for (const button of viewButtons) button.setAttribute('aria-pressed', 'false');
  };
  handle.onlostpointercapture = event => {
    if (drag && drag.id === event.pointerId) drag = null;
  };
  handle.addEventListener('click', event => {
    if (moved && event.detail) event.stopImmediatePropagation();
  }, true);
}

function setup(){
 if(renderer)return;
 renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputEncoding=THREE.sRGBEncoding;renderer.toneMapping=THREE.NoToneMapping;renderer.toneMappingExposure=1;mount.append(renderer.domElement);
 scene=new THREE.Scene();scene.background=new THREE.Color('#e6eee9');camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,100000);camera.position.set(4,3,5);
 scene.add(new THREE.HemisphereLight(0xffffff,0x87968b,0.9));const key=new THREE.DirectionalLight(0xffffff,1.25);key.position.set(5,9,7);scene.add(key);const fill=new THREE.DirectionalLight(0xfff1db,0.25);fill.position.set(-6,4,-5);scene.add(fill);
 controls=new THREE.OrbitControls(camera,renderer.domElement);controls.enableRotate=false;controls.enablePan=false;controls.minZoom=.5;controls.maxZoom=5;renderer.setAnimationLoop(()=>{if(!modal.hidden){updateTurn(performance.now());renderer.render(scene,camera)}});new ResizeObserver(resize).observe(mount);resize();wireControls();
}
function resize() {
  const width = mount.clientWidth, height = mount.clientHeight;
  if (!renderer || !width || !height) return;
  renderer.setSize(width, height, false);
  frameModel(width, height);
}
function frameModel(width, height) {
  if (!current || !width || !height) return;
  // Proyecta la caja del modelo sobre los dos ejes de la vista para encuadrarlo completo.
  const projectedSize = axis => {
    const v = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, axis);
    return Math.abs(v.x) * modelSize.x + Math.abs(v.y) * modelSize.y + Math.abs(v.z) * modelSize.z;
  };
  const aspect = width / height;
  const halfHeight = Math.max(projectedSize(1), projectedSize(0) / aspect, .01) * .58;
  const limit = Math.max(0, 1 - 1 / camera.zoom);
  pan.clampScalar(-limit, limit);
  camera.top = halfHeight * (pan.y + 1);
  camera.bottom = halfHeight * (pan.y - 1);
  camera.right = halfHeight * aspect * (pan.x + 1);
  camera.left = halfHeight * aspect * (pan.x - 1);
  camera.updateProjectionMatrix();
}
function disposeScene(root) {
  const materials = new Set();
  const textures = new Set();
  root.traverse(object => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) {
      for (const material of [].concat(object.material)) materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}
function clearModel() {
  for (const [mesh, original] of originalMaterials) {
    for (const material of [].concat(mesh.material)) material.dispose();
    mesh.material = original;
  }
  originalMaterials.clear();
  if (current) {
    scene.remove(current);
    disposeScene(current);
  }
  current = null;

  meshByIndex = [];

}
function fillSelect(select,values){select.replaceChildren();for(const value of values){const option=document.createElement('option');option.value=value;option.textContent=value;select.append(option);}}
let activePalette;
function updateTsbPalette(){const type=activePalette;const category=$('tsb-componente').value;const entries=(type.categories[category]||'').split(';').filter(Boolean).map(item=>{const [code,name,hex]=item.split('|');return {code,name,hex};});const grid=$('tsb-colors');grid.replaceChildren();selectedPaletteEntry=null;$('tsb-selected-color').textContent='';for(const entry of entries){const button=document.createElement('button');button.type='button';button.className='tsb-color-swatch';button.setAttribute('aria-label',entry.code+' '+entry.name);button.title=entry.code+' · '+entry.name;const chip=document.createElement('span');chip.className='tsb-color-chip';chip.style.backgroundColor=entry.hex;const label=document.createElement('span');label.className='tsb-color-label';label.innerHTML='<strong>'+entry.code+'</strong>'+entry.name;button.append(chip,label);button.onclick=()=>{selectedPaletteEntry=entry;grid.querySelectorAll('.tsb-color-swatch').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));button.setAttribute('aria-pressed','true');$('tsb-selected-color').textContent=entry.code+' · '+entry.name;if(current) paintCategory(category,entry);};grid.append(button);}const list=$('tsb-condiciones');list.replaceChildren();for(const text of type.restrictions){const li=document.createElement('li');li.textContent=text;list.append(li);}}
const componentMenu = $('selector-componente');
function updateTsbComponents() {
  const select = $('tsb-componente');
  const categories = Object.keys(activePalette.categories);
  fillSelect(select, categories);
  componentMenu.open = false;
  componentMenu.querySelector('summary').textContent = select.value;
  componentMenu.querySelector('div').replaceChildren(...categories.map(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = category;
    button.onclick = () => {
      select.value = category;
      select.dispatchEvent(new Event('change'));
      componentMenu.open = false;
      componentMenu.querySelector('summary').focus();
    };
    return button;
  }));
  updateTsbPalette();
}
function showLotInfo(show) {
  modal.querySelector('.modelo-info').classList.toggle('show-info', show);
  $('ver-ficha').setAttribute('aria-pressed', String(show));
  $('ver-paleta').setAttribute('aria-pressed', String(!show));
}
$('ver-ficha').onclick = () => showLotInfo(true);
$('ver-paleta').onclick = () => showLotInfo(false);
function prepareTsbControls() {
  $('tsb-componente').onchange = () => {
    componentMenu.querySelector('summary').textContent = $('tsb-componente').value;





    updateTsbPalette();

    $('pieza-seleccionada').textContent = '';
  };
  updateTsbComponents();
}
// Peldaños y descansos de los tres accesos en el GLB de Limatambo 04.
function isAccessStair(mesh) {
  return modelKey === 'bloque-04' && /^3DGeom-(?:[1-9]|1[0-2])$/.test(mesh.userData.name);
}

// Caras de muro verificadas en el GLB 04. El mismo material claro aparece en losas.
const complementaryWalls04 = new Set([15,20,22,25,27,60,86,117,119,170,183,226,250,257,260,263,264,266,273,274,276,280,287,291,294,295,314,455,457,459]);

function component04(mesh) {
  if (isAccessStair(mesh)) return 'Escaleras de acceso';
  const material = mesh.userData.paintMaterial;
  if (material === 2) return 'Muros principales';
  if (material === 4) return 'Carpintería metálica';
  const id = Number(mesh.userData.name?.replace(/^3DGeom-/, ''));
  if (material === 3 && complementaryWalls04.has(id)) return 'Muros complementarios';
  return null;
}

// Las dimensiones están en metros y en los ejes del edificio, después de aplicar las transformaciones del GLB.
function classifySurface(key, name, size, categories, base = 0) {
  const tall = size.y > 1.35;
  const width = Math.max(size.x, size.z);
  const thin = Math.min(size.x, size.z);
  const first = (...labels) => labels.find(label => Object.hasOwn(categories, label));
  if (key.startsWith('tsb-T1_')) {
    if (/bricks simple/i.test(name) && size.y > 0.6 && size.y < 1.3)
      return first('Jardineras y balcones', 'Jardineras y cerramientos');
    if (key === 'tsb-T1_D' && name === '<auto>36' && thin < 0.8 && width > 3 && size.y < 0.6)
      return 'Jardineras y balcones';
    if (key === 'tsb-T1_E' && /bricks simple/i.test(name) && base > 5 && tall && width < 3.5)
      return 'Volúmenes sobresalientes';
  }
  if (key.startsWith('tsb-T2_')) {
    if (base < 0.3 && /polished concrete new\]$|concrete weathered/i.test(name) && size.y < 0.2)
      return 'Piso exterior';
    if ((name === '<auto>22' || name.startsWith('TSB-C27') || name === '<auto>21') && base > 9 && size.y > 0.25 && size.y < 1.4)
      return 'Parapetos';
    if (name.startsWith('TSB-C22') || (key === 'tsb-T2_A' && name === '<auto>21' && thin > 0.5 && thin < 2))
      return 'Volúmenes sobresalientes';
    if (tall && name === '<auto>21') return 'Muros destacados';
    if (tall && name.startsWith('TSB-C27')) return 'Muros complementarios';
  }
  if (key === 'tsb-T4_B') {
    if (name === '<auto>30') return 'Balcones';
    if (/metal steel textured/i.test(name)) return 'Volumen de escaleras';
  }
  if (key === 'tsb-T4_C') {
    if (/concrete weathered/i.test(name) && base > 9 && width > 20) return 'Cubierta';
    if (/concrete weathered/i.test(name) && size.y > 1 && width < 7) return 'Volumen de escaleras';
    if (/bricks simple/i.test(name) && size.y < 1.6 && size.y > 1 && thin < 0.6) return 'Balcones';
  }
  if (key.startsWith('tsb-T5_')) {
    if (name === '[Color B07]' || (/bricks simple/i.test(name) && tall)) return 'Celosías';
    if (size.y < 0.4 && base > 10 && width > 8) return 'Franja superior';
    if (!name || name.startsWith('TSB-C27')) {
      if (size.y > 8) return 'Muros';
      if (size.y > 0.8 && size.y < 1.15 && thin < 0.25) return 'Barandas y rejería';
      if (!name && size.y > 0.35 && width < 3 && thin < 0.2) return 'Marcos de ventanas y mamparas';
    }
  }
  if (key.startsWith('tsb-T6_')) {
    if (/concrete weathered/i.test(name) && base < 0.2 && width > 9 && thin > 5 && size.y > 0.2)
      return 'Zócalo';
    if (name === '[Color E06]') return 'Muros destacados';
    if (name === '[Color A04]' && width < 7) return 'Balcones y jardines';
    if (name.startsWith('TSB-C27') && tall) return 'Muros complementarios';
    if (name.startsWith('TSB-C29') && tall) return 'Volumen sobresaliente';
    if (name === '[Color B07]' || /bricks simple/i.test(name)) return first('Celosías');
  }
  if (key.startsWith('tsb-T7_')) {
    if (key === 'tsb-T7_A' && name === '<auto>30' && tall) return 'Muros complementarios';
    if (/stucco|color d01/i.test(name)) {
      if (size.y < 0.7 && width > 8) return 'Franjas horizontales';
      if (size.y > 0.7 && size.y < 1.25) return 'Parapetos';
      if (tall) return first('Celosía de concreto', 'Muros complementarios');
    }
  }
  if (key.startsWith('tsb-T3_')) {
    // El GLB también usa el acabado blanco de fachada en puertas y superficies horizontales.
    if (name === '<auto>30' && size.y > 1.8 && size.y < 2.7 && width < 1.3 && thin < 0.35)
      return first('Carpintería de madera');
    if (name === '<auto>30' && size.y > 3)
      return first(thin < 0.5 ? 'Muros complementarios' : 'Muros destacados');
    if (name.startsWith('TSB-C27_') && tall) return first('Muros complementarios');
    if ((name === '<auto>31' || name === '<auto>34') && tall)
      return first('Jardineras y balcones');
  }
  if (/glass/i.test(name)) return null;
  if (key === 'tsb-T7_A' && tall) {
    if (/bricks simple/i.test(name)) return first('Muros destacados');
    if (/cladding stucco/i.test(name)) return first('Muros complementarios');
  }
  if (key === 'bloque-02' && name === 'Concrete Weathered 300cm' && base < 0.5 && size.y > 0.5)
    return 'Jardineras';
  if (key === 'bloque-06' && name === 'Concrete Reflective B01 200cm' && base < 2.3 && size.y > 0.1)
    return 'Zócalo y jardinera';
  if (/grass|gravel/i.test(name)) return null;
  if (key === 'bloque-03') {
    if (name === '<auto>23' && tall) return first('Muros complementarios');
    if (name === '<auto>24' && tall) return first('Muros principales');
    if (name === '<auto>13' && size.y > 0.95 && thin < 0.12 && width < 2.2) return first('Carpintería metálica');
    if (name === '[Color M09]') return first('Carpintería metálica');
    if (/concrete weathered/i.test(name) && size.y > 0.35 && size.y < 2.4 && width < 5) return first('Escaleras de acceso y jardineras');
  }
  if (/aluminio ventanas|aluminium satin/i.test(name)) return first('Carpintería metálica', 'Marcos de ventanas y mamparas');
  if (/flooring laminate/i.test(name) && tall && thin < 0.3 && width < 2) return first('Carpintería de madera');
  if (/bricks simple/i.test(name) && tall) return first('Muros de ladrillo', 'Muros', 'Muros principales');
  if (/wall paint bumpy/i.test(name) && tall) return first('Muros complementarios');
  if (/metal corrugated/i.test(name) && size.y < width) return first('Cubierta');
  if (/pavers|asphalt/i.test(name) && size.y < 0.4) return first('Piso exterior', 'Pisos exteriores');
  if (key.startsWith('tsb-T1_')) {
    if (name === '<auto>36' && size.y > 0.1 && size.y < 0.45 && width > 2) return first('Franjas de losa');
    if (name === '<auto>20' && size.y < 0.35 && thin > 5) return first('Pisos exteriores');
    if (['<auto>30','<auto>33'].includes(name) && tall && size.y < 2.7 && width < 1.3 && thin < 0.3) return first('Carpintería de madera');
  }
  if (key.startsWith('tsb-T2_') && tall && thin < 0.5 && width > 1.2) {
    if (name === '<auto>21') return first('Muros destacados');
    if (name.startsWith('TSB-C27_')) return first('Muros complementarios');
  }
  if (key.startsWith('tsb-T3_') && name === '[0018_Brown]' && width < 0.5 && size.y < 0.5) return first('Celosías');
  if (/^tsb-T6_[ABC]$/.test(key) && tall) {
    if (name === '[Color F06]' && width < 1.5) return first('Franjas verticales');
    if (name === '[Color A04]') return first('Muros complementarios');
  }
  if (key === 'bloque-02') {
    if (name === '<auto>23') return first('Muros complementarios');
    if (name === '<auto>39') return first('Muros principales');
    if (name === '[Color M09]' || name === '[Color C08]' || /aluminio ventanas/i.test(name)) return first('Carpintería metálica');
  }
  if (key === 'bloque-01') {
    if (size.y > 10 && width < 0.55 && ['<auto>23','<auto>39'].includes(name)) return first('Vigas y columnas');
    if (name === '<auto>39' && thin < 0.4 && width > 3 && (size.y < 0.6 || size.y > 10)) return first('Vigas y columnas');
    if (name === '<auto>23' && size.x >= 0.95 && size.x < 1.4 && size.z > 3.4 && size.y < 1.2) return first('Circulación adosada');
    if (name === '<auto>23' && tall && width < 4 && width > 0.6) return first('Muros principales');
    if (!name && size.x < 0.15 && size.y > 0.45 && size.y < 2.6 && size.z > 0.65 && size.z < 1.6) return first('Carpintería metálica');
  }
  return undefined;
}

// Identificadores originales del GLB, antes de centrar el modelo en la escena.
const surfaces05 = new Map();
for (const [category, ids] of [
  ['Muros principales', [209, 306, 1169, 1815]],
  ['Muros complementarios', [57, 176, 369, 1197, 1264, 1269, 1905]],
  ['Zócalo y circulaciones', [91, 210, 266, 267, 308, 314, 320, 321, 333, 368, 1198, 1200, 1233, 1234, 1267, 1278, 1282, 1316, 1346, 1444, 1446, 1447, 1469, 1470, 1491]]
]) {
  for (const id of ids) surfaces05.set('3DGeom-' + id, category);
}

// Ensamblajes de los pasamanos, montantes y descansos de ambas escaleras.
const stairRails05 = new Set([433, 2416, 2495, 2522, 2586, 2593, 2760, 2822,
  2988, 3049, 3052, 3113, 3118, 3125, 3186, 3193]);

function component05(mesh, associations) {
  const component = surfaces05.get(mesh.userData.name);
  if (component) return component;
  if (mesh.userData.paintMaterial !== 0) return null;
  for (let part = mesh; part; part = part.parent) {
    const source = associations.get(part);
    if (source?.type === 'nodes' && stairRails05.has(source.index)) return 'Barandas de escalera';
  }
  return 'Carpintería metálica';
}
// En 3B y 3B.1 los retornos laterales y el frente comparten la misma malla blanca.
function separateSideWalls() {
  if (modelKey !== 'tsb-T3_D' && modelKey !== 'tsb-T3_E') return;
  for (const mesh of meshByIndex.slice()) {
    if (mesh.userData.paintComponent !== 'Muros destacados') continue;
    const geometry = mesh.geometry, positions = geometry.attributes.position;
    const side = [], front = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const count = geometry.index ? geometry.index.count : positions.count;
    for (let i = 0; i < count; i += 3) {
      const ids = [i, i + 1, i + 2].map(j => geometry.index ? geometry.index.getX(j) : j);
      a.fromBufferAttribute(positions, ids[0]).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(positions, ids[1]).applyMatrix4(mesh.matrixWorld).sub(a);
      c.fromBufferAttribute(positions, ids[2]).applyMatrix4(mesh.matrixWorld).sub(a);
      const normal = b.cross(c).normalize();
      (Math.abs(normal.x) > 0.95 ? side : front).push(...ids);
    }
    if (!side.length || !front.length) continue;
    const lateral = mesh.clone(false);
    lateral.geometry = geometry.clone();
    lateral.geometry.setIndex(side);
    mesh.geometry = geometry.clone();
    mesh.geometry.setIndex(front);
    lateral.userData.paintComponent = 'Muros complementarios';
    lateral.userData.paintIndex = meshByIndex.length;
    mesh.parent.add(lateral);
    meshByIndex.push(lateral);
  }
}
function fitModel(gltf,request){if(modal.hidden||request!==generation){disposeScene(gltf.scene);return;}current=gltf.scene;meshByIndex=[];current.updateMatrixWorld(true);current.traverse(o=>{if(o.isMesh){
    const source = gltf.parser.associations.get(o.material);
    if (source?.type === 'materials') {
      o.userData.paintMaterial = source.index;
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const worldBounds = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    o.userData.paintSize = worldBounds.getSize(new THREE.Vector3()).toArray();
    if (modelKey === 'bloque-04') {
      o.userData.paintComponent = component04(o);
    } else if (modelKey === 'bloque-05') {
      o.userData.paintComponent = component05(o, gltf.parser.associations);
    } else if (activePalette) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const size = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).getSize(new THREE.Vector3());
      const name = gltf.parser.json.materials?.[o.userData.paintMaterial]?.name || '';
      o.userData.paintComponent = classifySurface(modelKey, name, size, activePalette.categories, worldBounds.min.y);
    }
  o.castShadow=true;o.receiveShadow=true;o.userData.paintIndex=meshByIndex.length;meshByIndex.push(o);}});separateSideWalls();const bounds=new THREE.Box3().setFromObject(current);const center=bounds.getCenter(new THREE.Vector3());bounds.getSize(modelSize);current.position.sub(center);scene.add(current);setView('iso');$('modelo-loading').hidden=true;if(selectedPaletteEntry)paintCategory($('tsb-componente').value,selectedPaletteEntry);}
function open(record) {
  const request = ++generation;
  isTsb = Boolean(record.isTsbLot);
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  clearModel();

  selectedPaletteEntry = null;


  const label = isTsb ? 'Torres de San Borja' : 'Torres de Limatambo';
  $('modelo-kicker').textContent = label.toUpperCase() + ' · MODELO 3D';
  $('modelo-titulo').textContent = record.title + ' · Vista 3D';
  $('modelo-lote').textContent = record.title;
  const loading = $('modelo-loading');
  loading.hidden = false;
  let url;
  const selector = $('tsb-modelo');
  const modelPanel = $('tsb-modelos-panel');
  modelPanel.hidden = true;
  selector.replaceChildren();
  selector.onchange = null;
  activePalette = null;
  if (isTsb) {
    const code = record.feature.get('NOMBRE');
    const sheet = window.TSB_GUIA[code];
    $('modelo-subtitulo').textContent = label + ' · ' + code + (sheet ? ' · Página ' + sheet.page + ' del PDF de fachadas' : '');
    if (sheet?.model) {
      const key = sheet.model;
      activePalette = window.TSB_MODELOS[key];
      modelKey = 'tsb-' + key;
      url = 'assets/modelos/tsb/' + key + '.glb';
      $('modelo-lote').textContent = record.title + ' · Bloque ' + key;
    } else {
      loading.textContent = 'Modelo 3D pendiente para la tipología ' + code + '.';
    }
  } else {
    const tipo = record.tipo;
    const bloque = {A:'02', B:'03', C:'07', D:'04', E:'01', F:'06', G:'05'}[tipo];
    $('modelo-subtitulo').textContent = tipo ? 'Limatambo · Tipología ' + tipo + ' (estimada por ubicación)' : 'Limatambo · Tipología pendiente';
    if (bloque) {
      modelKey = 'bloque-' + bloque;
      url = 'assets/modelos/limatambo/bloque-' + bloque + '-limatambo.glb';
      $('modelo-lote').textContent = record.title + ' · Bloque ' + bloque + ' (modelo de referencia)';
      const ficha = bloque === '01' ? 'E' : tipo;
      $('modelo-subtitulo').textContent += ' · Ficha del modelo ' + ficha;
      const categories = window.LIMATAMBO_PALETAS[ficha];
      if (categories) activePalette = {name: ficha, categories, restrictions: []};
    } else {
      loading.textContent = tipo ? 'Modelo 3D pendiente para la tipología ' + tipo : 'Sin coincidencia suficiente en el plano de tipologías.';
    }
  }
 $('modelo-props').replaceChildren();for(const [k,v] of Object.entries(record.feature.getProperties()).filter(([k,v])=>k!=='geometry'&&v!=null&&v!=='')){const dt=document.createElement('dt');dt.textContent=k;const dd=document.createElement('dd');dd.textContent=String(v);$('modelo-props').append(dt,dd);}const dt=document.createElement('dt');dt.textContent='Área del polígono';const dd=document.createElement('dd');dd.textContent=new Intl.NumberFormat('es-PE',{maximumFractionDigits:1}).format(record.areaM2||0)+' m²';$('modelo-props').append(dt,dd);
  $('tsb-paint-tools').hidden = !activePalette;
  $('ver-paleta').disabled = !activePalette;
  showLotInfo(!activePalette);

  modal.querySelector('.modelo-info').scrollTop = 0;
  modal.querySelector('.modelo-help').hidden = true;
  if (activePalette) {
    $('tsb-paint-tools').querySelector('h3').textContent = isTsb ? 'Paleta permitida · Ficha ' + activePalette.name : 'Paleta permitida · Limatambo ' + activePalette.name;
    $('tsb-paint-tools').querySelector('p').textContent = 'Elige un componente y pulsa un color para pintarlo.';
    $('pieza-seleccionada').textContent = '';
    prepareTsbControls();
  }
  if (!url) return;
  loading.textContent = 'Cargando modelo 3D…';
  try {
    setup();
    resize();
    loader.load(url, gltf => fitModel(gltf, request), undefined, () => {
      if (request === generation) loading.textContent = 'No se pudo cargar ' + url.split('/').pop() + '.';
    });
  } catch (error) {
    loading.textContent = 'No se pudo iniciar el visor 3D. ' + error.message;
  }
}
function close(){if(modal.hidden)return false;modal.hidden=true;++generation;document.body.style.overflow='';clearModel();return true;}
$('cerrar-modelo').onclick=close;
window.abrirModelo3D=open;window.cerrarModelo3D=close;
function paintCategory(category, entry) {
  const targets = meshByIndex.filter(piece => piece.userData.paintComponent === category);
  if (!targets.length) {
    $('pieza-seleccionada').textContent = 'No hay piezas asignadas a ' + category + '.';
    return;
  }
  for (const mesh of targets) {
    const original = mesh.material;
    if (!originalMaterials.has(mesh)) originalMaterials.set(mesh, original);
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const painted = materials.map(source => {
      const material = new THREE.MeshBasicMaterial({color:entry.hex,side:source.side,transparent:source.transparent,opacity:source.opacity,depthWrite:source.depthWrite});
      material.color.convertSRGBToLinear();
      material.toneMapped = false;
      return material;
    });
    if (mesh.material !== originalMaterials.get(mesh)) materials.forEach(material => material.dispose());
    mesh.material = Array.isArray(mesh.material) ? painted : painted[0];
  }
  $('pieza-seleccionada').textContent = `${targets.length} piezas pintadas · ${category} · ${entry.code}`;
  if (renderer && scene) renderer.render(scene,camera);
}
function resetPaint(){for(const [mesh,original] of originalMaterials){const changed=Array.isArray(mesh.material)?mesh.material:[mesh.material];const base=Array.isArray(original)?original:[original];changed.forEach((m,i)=>{if(m!==base[i])m.dispose();});mesh.material=original;}originalMaterials.clear();$('pieza-seleccionada').textContent='Colores originales restaurados.';if(renderer&&scene)renderer.render(scene,camera);}
function wireControls(){
 enableCubeDrag();
 const reframe = () => frameModel(mount.clientWidth, mount.clientHeight);
 controls.addEventListener('change', reframe);
 $('borrar-pintura').onclick=resetPaint;document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});

 for (const button of viewButtons) button.onclick = () => setView(button.dataset.vista, true);
 function zoom(factor) {
   camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
   reframe();
 }
 $('modelo-zoom-in').onclick = () => zoom(1.25);
 $('modelo-zoom-out').onclick = () => zoom(.8);
 $('modelo-reset').onclick = () => setView('iso', true, true);
 const canvas = renderer.domElement;
 canvas.addEventListener('pointerdown', e => {
   start = e.isPrimary && e.button === 0 ? {id:e.pointerId, x:e.clientX, y:e.clientY} : null;
   if (start && current) {
     turn = null;
     canvas.setPointerCapture(e.pointerId);
   }
 });
 canvas.addEventListener('pointermove', e => {
   if (!current || !start || e.pointerId !== start.id) return;
   const dx = e.clientX - start.x, dy = e.clientY - start.y;
   if (!start.dragging && Math.hypot(dx, dy) <= 5) return;
   start.dragging = true;
   if (e.shiftKey && camera.zoom > 1) {
     pan.x -= 2 * dx / (canvas.clientWidth * camera.zoom);
     pan.y += 2 * dy / (canvas.clientHeight * camera.zoom);
     reframe();
   } else {
     orient(yaw - dx * 0.009, pitch + dy * 0.009, camera.position.length());
     for (const button of viewButtons) button.setAttribute('aria-pressed', 'false');
   }
   start.x = e.clientX;
   start.y = e.clientY;
 });
 canvas.addEventListener('pointercancel', () => { start = null; });
 canvas.addEventListener('pointerup', () => { start = null; });
}
})();
