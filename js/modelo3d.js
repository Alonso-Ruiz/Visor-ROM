(function(){
"use strict";
const THREE=window.THREE;
const $=id=>document.getElementById(id);
const modal=$('modal-modelo'),mount=$('modelo-canvas'),loader=new THREE.GLTFLoader();

let renderer,scene,camera,controls,current=null,selectedMesh=null,raycaster,mouse,originalMaterials=new Map(),generation=0,isTsb=false,start=null,selectedPaletteEntry=null,modelKey='tsb',groupMode=false,groupMeshes=new Set(),meshByIndex=[];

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

function setView(view, animate = false, resetZoom = !animate, vector = directions[view]) {
  if (!current) return;
  const direction = new THREE.Vector3(...vector).normalize().applyAxisAngle(vertical, viewAngle());
  const up = vertical.clone();
  if (view === 'planta' || view === 'inferior') up.set(0, 0, -direction.y).applyAxisAngle(vertical, viewAngle());
  const rotation = new THREE.Matrix4().lookAt(direction, new THREE.Vector3(), up);
  const target = new THREE.Quaternion().setFromRotationMatrix(rotation);
  const span = modelSize.length() || 1;
  camera.near = span / 1000;
  camera.far = 4 * span;
  if (resetZoom) {
    camera.zoom = 1;
    pan.set(0, 0);
  }
  turn = { from: camera.quaternion.clone(), target, start: performance.now(), distance: 2 * span };
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) updateTurn(turn.start + 900);
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.vista === view));
}

function updateTurn(now) {
  if (!turn || !current) return;
  const t = now >= turn.start + 900 ? 1 : Math.max(0, (now - turn.start) / 900);
  camera.quaternion.copy(turn.from).slerp(turn.target, t * t * (3 - 2 * t));
  applyOrientation(turn.distance);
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
    const direction = camera.position.clone().normalize().applyAxisAngle(vertical, -viewAngle());
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      yaw: new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y - viewAngle(),
      pitch: Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)),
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
    camera.quaternion.setFromEuler(new THREE.Euler(-pitch, yaw + viewAngle(), 0, 'YXZ'));
    applyOrientation(drag.distance);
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
 scene.add(new THREE.HemisphereLight(0xffffff,0x87968b,2));const key=new THREE.DirectionalLight(0xffffff,3);key.position.set(5,9,7);scene.add(key);const fill=new THREE.DirectionalLight(0xfff1db,1.5);fill.position.set(-6,4,-5);scene.add(fill);
 controls=new THREE.OrbitControls(camera,renderer.domElement);controls.enableRotate=false;controls.enablePan=false;controls.minZoom=.5;controls.maxZoom=5;raycaster=new THREE.Raycaster();mouse=new THREE.Vector2();renderer.setAnimationLoop(()=>{if(!modal.hidden){updateTurn(performance.now());renderer.render(scene,camera)}});new ResizeObserver(resize).observe(mount);resize();wireControls();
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
  selectedMesh = null;
  meshByIndex = [];
  groupMeshes.clear();
}
function fillSelect(select,values){select.replaceChildren();for(const value of values){const option=document.createElement('option');option.value=value;option.textContent=value;select.append(option);}}
let activePalette;
function updateTsbPalette(){const type=activePalette;const category=$('tsb-componente').value;const entries=(type.categories[category]||'').split(';').filter(Boolean).map(item=>{const [code,name,hex]=item.split('|');return {code,name,hex};});const grid=$('tsb-colors');grid.replaceChildren();selectedPaletteEntry=null;$('tsb-selected-color').textContent='';for(const entry of entries){const button=document.createElement('button');button.type='button';button.className='tsb-color-swatch';button.setAttribute('aria-label',entry.code+' '+entry.name);button.title=entry.code+' · '+entry.name;const chip=document.createElement('span');chip.className='tsb-color-chip';chip.style.backgroundColor=entry.hex;const label=document.createElement('span');label.className='tsb-color-label';label.innerHTML='<strong>'+entry.code+'</strong>'+entry.name;button.append(chip,label);button.onclick=()=>{selectedPaletteEntry=entry;grid.querySelectorAll('.tsb-color-swatch').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));button.setAttribute('aria-pressed','true');$('tsb-selected-color').textContent=entry.code+' · '+entry.name;};grid.append(button);}const list=$('tsb-condiciones');list.replaceChildren();for(const text of type.restrictions){const li=document.createElement('li');li.textContent=text;list.append(li);}}
function updateTsbComponents(){fillSelect($('tsb-componente'),Object.keys(activePalette.categories));updateTsbPalette();}
function prepareTsbControls(){$('tsb-componente').onchange=()=>{updateTsbPalette();if(selectedMesh){const materials=Array.isArray(selectedMesh.material)?selectedMesh.material:[selectedMesh.material];$('pieza-seleccionada').textContent=`Componente elegido: ${$('tsb-componente').value} · pieza resaltada: ${selectedMesh.name||'componente'}`;renderer.render(scene,camera);}else $('pieza-seleccionada').textContent=`Componente elegido: ${$('tsb-componente').value}. Selecciona esa parte en el modelo para resaltarla y pintarla.`;};updateTsbComponents();}
function fitModel(gltf,request){if(modal.hidden||request!==generation){disposeScene(gltf.scene);return;}current=gltf.scene;meshByIndex=[];current.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.userData.paintIndex=meshByIndex.length;meshByIndex.push(o);}});const bounds=new THREE.Box3().setFromObject(current);const center=bounds.getCenter(new THREE.Vector3());bounds.getSize(modelSize);current.position.sub(center);scene.add(current);setView('iso');$('modelo-loading').hidden=true;loadSavedGroup();}
function open(record, requestedModel) {
  const request = ++generation;
  isTsb = Boolean(record.isTsbLot);
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  clearModel();
  groupMode = false;
  selectedPaletteEntry = null;
  $('grupo-iniciar').hidden = false;
  $('grupo-guardar').hidden = true;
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
    const block = window.TSB_MANZANAS.find(item => item.lots.includes(record.lotNumber));
    const identified = window.TSB_MODELO_POR_LOTE[record.lotNumber];
    const options = identified ? [identified] : block ? Object.keys(window.TSB_MODELOS)
      .filter(key => key.startsWith(block.family + '_')).sort() : [];
    if (options.length) {
      const withoutFootprint = [17, 24].includes(record.lotNumber);
      const key = options.includes(requestedModel) ? requestedModel : withoutFootprint ? null : options[0];
      if (withoutFootprint) selector.add(new Option('Elegir modelo de referencia', ''));
      for (const optionKey of options) {
        const profile = window.TSB_MODELOS[optionKey];
        selector.add(new Option(optionKey + (profile ? ' · Ficha ' + profile.name : ' · Ficha pendiente'), optionKey));
      }
      selector.value = key || '';
      modelPanel.hidden = options.length < 2;
      selector.onchange = () => open(record, selector.value);
      if (!key) {
        $('modelo-subtitulo').textContent = 'Manzana ' + block.name;
        loading.textContent = 'El plano ROM no identifica un edificio en este lote.';
      } else {
        activePalette = window.TSB_MODELOS[key];
        modelKey = 'tsb-' + key;
        url = 'assets/modelos/tsb/' + key + '.glb';
        $('modelo-lote').textContent = record.title + ' · Bloque ' + key;
        const match = identified ? 'Correspondencia por huella en el plano ROM' : 'Modelo de referencia de la manzana';
        const sheet = activePalette ? 'Ficha ' + activePalette.name + ' (pág. ' + activePalette.page + ' del PDF)' : 'Ficha de color pendiente de identificar';
        $('modelo-subtitulo').textContent = 'Manzana ' + block.name + ' · ' + match + ' · ' + sheet;
      }
    } else {
      $('modelo-subtitulo').textContent = label;
      loading.textContent = 'Ubicación del modelo pendiente de identificar en el plano ROM.';
    }
  } else {
    const tipo = record.tipo;
    const bloque = {A:'01', D:'04', E:'05', F:'06', G:'07'}[tipo];
    $('modelo-subtitulo').textContent = tipo ? 'Limatambo · Tipología ' + tipo + ' (estimada por ubicación)' : 'Limatambo · Tipología pendiente';
    if (bloque) {
      modelKey = 'bloque-' + bloque;
      url = 'assets/modelos/limatambo/bloque-' + bloque + '-limatambo.glb';
      $('modelo-lote').textContent = record.title + ' · Bloque ' + bloque + ' (modelo de referencia)';
      const categories = window.LIMATAMBO_PALETAS[tipo];
      if (categories) activePalette = {categories, restrictions: []};
    } else {
      loading.textContent = tipo ? 'Modelo 3D pendiente para la tipología ' + tipo : 'Sin coincidencia suficiente en el plano de tipologías.';
    }
  }
 $('modelo-props').replaceChildren();for(const [k,v] of Object.entries(record.feature.getProperties()).filter(([k,v])=>k!=='geometry'&&v!=null&&v!=='')){const dt=document.createElement('dt');dt.textContent=k;const dd=document.createElement('dd');dd.textContent=String(v);$('modelo-props').append(dt,dd);}const dt=document.createElement('dt');dt.textContent='Área del polígono';const dd=document.createElement('dd');dd.textContent=new Intl.NumberFormat('es-PE',{maximumFractionDigits:1}).format(record.areaM2||0)+' m²';$('modelo-props').append(dt,dd);
  $('tsb-paint-tools').hidden = !activePalette;
  modal.querySelector('.modelo-help').hidden = !activePalette;
  if (activePalette) {
    $('tsb-paint-tools').querySelector('h3').textContent = isTsb ? 'Paleta permitida · Ficha ' + activePalette.name : 'Paleta permitida · Limatambo ' + record.tipo;
    $('tsb-paint-tools').querySelector('p').textContent = 'Elige un componente y un color. Haz clic en la pieza que quieras pintar.';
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
function pointerHit(e){const rect=renderer.domElement.getBoundingClientRect();mouse.x=(e.clientX-rect.left)/rect.width*2-1;mouse.y=-((e.clientY-rect.top)/rect.height)*2+1;raycaster.setFromCamera(mouse,camera);return raycaster.intersectObjects(current?.children||[],true).find(hit=>hit.object.isMesh);}
function paint(hit){if(!activePalette)return;selectedMesh=hit.object;if(groupMode){if(groupMeshes.has(selectedMesh))groupMeshes.delete(selectedMesh);else groupMeshes.add(selectedMesh);$('grupo-ayuda').textContent=groupMeshes.size+' piezas marcadas. Pulsa Guardar conjunto.';renderer.render(scene,camera);return;}const key=groupStorageKey(),saved=JSON.parse(localStorage.getItem(key)||'[]'),targets=saved.length?saved.map(i=>meshByIndex[i]).filter(Boolean):[selectedMesh];if(!selectedPaletteEntry){$('pieza-seleccionada').textContent='Elige un color antes de pintar.';return;}for(const mesh of targets){let mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];if(!originalMaterials.has(mesh)){originalMaterials.set(mesh,mesh.material);mats=mats.map(m=>m.clone());mesh.material=Array.isArray(mesh.material)?mats:mats[0];}mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];const painted=mats.map(source=>{const m=new THREE.MeshBasicMaterial({color:selectedPaletteEntry.hex,side:source.side,transparent:source.transparent,opacity:source.opacity,depthWrite:source.depthWrite});m.color.convertSRGBToLinear();m.toneMapped=false;return m;});mesh.material=Array.isArray(mesh.material)?painted:painted[0];} $('pieza-seleccionada').textContent=`${targets.length} piezas pintadas · ${$('tsb-componente').value} · ${selectedPaletteEntry.code}`;renderer.render(scene,camera);}
function groupStorageKey(){return 'visor-rom:'+modelKey+':'+$('tsb-componente').value;}
function loadSavedGroup(){groupMeshes.clear();const ids=JSON.parse(localStorage.getItem(groupStorageKey())||'[]');ids.forEach(i=>{if(meshByIndex[i])groupMeshes.add(meshByIndex[i]);});if($('grupo-ayuda'))$('grupo-ayuda').textContent=ids.length?ids.length+' piezas guardadas en este componente.':'Selecciona las piezas que pertenecen a este componente.';}
function startGroup(){groupMode=true;groupMeshes.clear();$('grupo-iniciar').hidden=true;$('grupo-guardar').hidden=false;$('grupo-ayuda').textContent='Haz clic en cada pieza del modelo para añadirla o quitarla del conjunto.';}
function saveGroup(){groupMode=false;const ids=[...groupMeshes].map(mesh=>mesh.userData.paintIndex);localStorage.setItem(groupStorageKey(),JSON.stringify(ids));$('grupo-iniciar').hidden=false;$('grupo-guardar').hidden=true;$('grupo-ayuda').textContent=ids.length+' piezas guardadas para '+$('tsb-componente').value+'.';}
function resetPaint(){for(const [mesh,original] of originalMaterials){const changed=Array.isArray(mesh.material)?mesh.material:[mesh.material];const base=Array.isArray(original)?original:[original];changed.forEach((m,i)=>{if(m!==base[i])m.dispose();});mesh.material=original;}originalMaterials.clear();$('pieza-seleccionada').textContent='Colores originales restaurados.';if(renderer&&scene)renderer.render(scene,camera);}
function wireControls(){
 enableCubeDrag();
 const reframe = () => frameModel(mount.clientWidth, mount.clientHeight);
 controls.addEventListener('change', reframe);
 $('borrar-pintura').onclick=resetPaint;document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 $('grupo-iniciar').onclick=startGroup;$('grupo-guardar').onclick=saveGroup;$('tsb-componente').addEventListener('change',loadSavedGroup);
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
   if (start && camera.zoom > 1) canvas.setPointerCapture(e.pointerId);
 });
 canvas.addEventListener('pointermove', e => {
   if (!start || e.pointerId !== start.id) return;
   const dx = e.clientX - start.x, dy = e.clientY - start.y;
   if (!start.dragging && Math.hypot(dx, dy) <= 5) return;
   start.dragging = true;
   if (camera.zoom > 1) {
     pan.x -= 2 * dx / (canvas.clientWidth * camera.zoom);
     pan.y += 2 * dy / (canvas.clientHeight * camera.zoom);
     reframe();
   }
   start.x = e.clientX;
   start.y = e.clientY;
 });
 canvas.addEventListener('pointercancel', () => { start = null; });
 canvas.addEventListener('pointerup', e => {
   const clicked = start && !start.dragging && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) <= 5;
   start = null;
   if (clicked) {
     const hit = pointerHit(e);
     if (hit) paint(hit);
   }
 });
}
})();
