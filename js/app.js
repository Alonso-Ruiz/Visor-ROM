'use strict';
const aliases={search:'buscador-vias',results:'lista-resultados','clear-search':'btn-limpiar-busqueda',panel:'panel-usos'};
const $=id=>document.getElementById(aliases[id]||id);
const configs=[
 ['Lotes_0','Lotes · Torres de San Borja','#00efb2',true,'Lote'],['Lotes_Limatambo_2','Lotes · Limatambo','#ffcf40',true,'Lote'],['Manzanas_Limatambo_1','Manzanas · Limatambo','#ff974f',false,'Manzana'],['SUBMANZANAS_1','Submanzanas · Papa Juan XXIII','#c59aff',false,'Submanzana'],['AREASLIBRESDESUBMANZANAS_0','Áreas libres','#a1ee65',false,'Área libre'],['reastechadas_3','Áreas techadas','#6edbff',false,'Área techada'],['EPI_TorresdeSanBorja_2','EPI · Torres de San Borja','#ff8ac6',false,'EPI'],['limite_distrital_0','Límite de San Borja','#000000',true,'Límite']
];
const format=new ol.format.GeoJSON();
const satellite=new ol.layer.Tile({source:new ol.source.XYZ({url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',attributions:'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',maxZoom:19}),opacity:.5});
const records=[];
const layers=configs.map(([key,label,color,visible,kind],index)=>{
 const features=format.readFeatures(CARTOGRAFIA[key],{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'});
 const source=new ol.source.Vector({features});
 const boundary=key==='limite_distrital_0';
 const fill=new ol.style.Fill({color:color+'80'});
 const styles=boundary?[
  new ol.style.Style({stroke:new ol.style.Stroke({color:'#ffffffcc',width:6.5})}),
  new ol.style.Style({stroke:new ol.style.Stroke({color:'#000000',width:3.5})})
 ]:[new ol.style.Style({stroke:new ol.style.Stroke({color:'#16352bc0',width:4.5})}),new ol.style.Style({stroke:new ol.style.Stroke({color,width:2.5}),fill})];
 const layer=new ol.layer.Vector({source,visible,opacity:1,zIndex:boundary?30:20-index,style:styles});
 if(!boundary)layer.set('polygonFill',fill);
 features.forEach((feature,i)=>{const p=feature.getProperties();const id=p.Manzana??String(i+1).padStart(3,'0');records.push({feature,layer,label,title:kind+' '+id,areaM2:ol.sphere.getArea(feature.getGeometry()),lotNumber:i+1,isTsbLot:key==='Lotes_0',isLimatamboLot:key==='Lotes_Limatambo_2',search:(label+' '+kind+' '+id+' '+Object.entries(p).filter(([k,v])=>k!=='geometry'&&v!=null).map(([k,v])=>k+' '+v).join(' ')).toLowerCase()});});
 const row=document.createElement('label');row.className='layer-toggle layer-header';row.style.borderLeft='4px solid '+color;const input=document.createElement('input');input.type='checkbox';input.checked=visible;input.setAttribute('aria-label',label);const swatch=document.createElement('span');swatch.className='swatch';swatch.style.setProperty('--color',color);swatch.style.setProperty('--fill',color+'22');const text=document.createElement('span');text.textContent=label;const count=document.createElement('small');count.textContent=features.length;row.append(input,swatch,text,count);$('layers').append(row);input.onchange=()=>{layer.setVisible(input.checked);if(selected?.layer===layer&&!input.checked)clearSelection();updateCount();};layer.on('change:visible',()=>{input.checked=layer.getVisible();updateCount();});return layer;
});
const boundaryLayer=layers.find((layer,i)=>configs[i][0]==='limite_distrital_0');
const highlight=new ol.layer.Vector({source:new ol.source.Vector(),zIndex:50,style:[new ol.style.Style({stroke:new ol.style.Stroke({color:'#ffffff',width:7}),fill:new ol.style.Fill({color:'#168bff20'})}),new ol.style.Style({stroke:new ol.style.Stroke({color:'#168bff',width:4})})]});
const similares = new ol.layer.Vector({
 source: new ol.source.Vector(), zIndex: 45,
 style: new ol.style.Style({stroke: new ol.style.Stroke({color: '#00dfff', width: 4}), fill: new ol.style.Fill({color: '#adfaff66'})})
});
const map=new ol.Map({target:'map',layers:[satellite,...layers,similares,highlight],view:new ol.View({center:ol.proj.fromLonLat([-76.9933,-12.0951]),zoom:14,maxZoom:22}),controls:[new ol.control.Zoom(),new ol.control.ScaleLine(),new ol.control.Attribution({collapsible:false})]});
let selected=null;
function updateCount(){$('layer-count').textContent=layers.filter(l=>l.getVisible()).length+' activas';}
function fit(){map.getView().fit(boundaryLayer.getSource().getExtent(),{padding:innerWidth>896?[100,80,90,80]:[75,60,115,30],duration:500});}
function clearSelection(){similares.getSource().clear();selected=null;highlight.getSource().clear();}
function select(record,zoom=true){clearSelection();
 selected=record;
 if(record.isLimatamboLot){
  record.tipo = window.LIMATAMBO_TIPOS[record.feature.get('FID')];
  if(record.tipo){
   const peers = records.filter(other => other !== record && other.isLimatamboLot && window.LIMATAMBO_TIPOS[other.feature.get('FID')] === record.tipo);
   similares.getSource().addFeatures(peers.map(other => other.feature.clone()));
  }
 }
 highlight.getSource().addFeature(record.feature.clone());if(record.isTsbLot||record.isLimatamboLot){if(typeof window.abrirModelo3D==='function')window.abrirModelo3D(record);else{$('map-status').textContent='El visor 3D no se cargó. Actualiza la página.';$('map-status').hidden=false;}}if(zoom){map.updateSize();const panel=document.querySelector('.modal-3d-card');const panelWidth=panel&&!document.getElementById('modal-modelo').hidden&&innerWidth>700?panel.getBoundingClientRect().width:0;const margin=Math.min(36,innerWidth*.025);map.getView().fit(record.feature.getGeometry().getExtent(),{padding:[Math.min(70,innerHeight*.1),panelWidth+margin,Math.min(70,innerHeight*.1),margin],maxZoom:21,duration:1300,easing:ol.easing.easeOut});}setPanel(false);}
map.on('singleclick',event=>{const hit=map.forEachFeatureAtPixel(event.pixel,(feature,layer)=>records.find(r=>r.feature===feature&&r.layer===layer),{hitTolerance:4,layerFilter:l=>layers.includes(l)&&l!==boundaryLayer});if(hit)select(hit);else clearSelection();});
map.on('pointermove',event=>{map.getTargetElement().style.cursor=map.hasFeatureAtPixel(event.pixel,{layerFilter:l=>layers.includes(l)&&l!==boundaryLayer})?'pointer':'';});
let searchTimer;$('search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{const q=$('search').value.trim().toLowerCase();$('results').replaceChildren();$('results').style.display=q?'block':'none';$('clear-search').style.display=q?'block':'none';$('clear-search').setAttribute('aria-hidden',String(!q));$('clear-search').tabIndex=q?0:-1;if(!q)return;const matches=records.filter(r=>r.search.includes(q));const summary=document.createElement('p');summary.textContent=matches.length?matches.length+' resultados'+(matches.length>30?' · mostrando los primeros 30':''):'No se encontraron polígonos.';$('results').append(summary);matches.slice(0,30).forEach(record=>{const b=document.createElement('button');b.className='resultado-item';b.textContent=record.title;const sub=document.createElement('small');sub.textContent=record.label;b.append(sub);b.onclick=()=>select(record,true);$('results').append(b);});},180);};
$('clear-search').onclick=()=>{$('search').value='';$('search').oninput();$('search').focus();};
$('home').onclick=fit;$('north').onclick=()=>map.getView().animate({rotation:0,duration:250});
satellite.getSource().on('tileloaderror',()=>{$('map-status').textContent='No se pudo cargar parte de la imagen satelital. Revise su conexión; los polígonos siguen disponibles.';$('map-status').hidden=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(window.cerrarModelo3D())return;clearSelection();setPanel(false);}});updateCount();fit();

function setPanel(open){$('panel').classList.toggle('oculto',!open);document.body.classList.toggle('panel-open',open);$('btn-abrir-panel').setAttribute('aria-expanded',String(open));$('panel').inert=!open;}
function setInfo(open){document.body.classList.toggle('mobile-anexos-open',open&&innerWidth<=896);document.body.classList.toggle('desktop-anexos-open',open&&innerWidth>896);$('anexos-detalle').open=open;}
function enter(){document.body.classList.add('visor-entered');$('welcome-modal').style.display='none';map.updateSize();fit();$('search').focus();}
$('btn-ingresar-visor').onclick=enter;$('btn-cerrar-portada').onclick=enter;
$('btn-abrir-panel').onclick=()=>setPanel(true);$('btn-cerrar-panel').onclick=()=>setPanel(false);
['mobile-anexos','desktop-anexos','btn-info-title'].forEach(id=>$(id).onclick=()=>setInfo(!document.body.classList.contains('mobile-anexos-open')&&!document.body.classList.contains('desktop-anexos-open')));$('btn-cerrar-anexos-mobile').onclick=()=>setInfo(false);
['mobile-opacity','desktop-opacity','btn-opacity-panel'].forEach(id=>$(id).onclick=()=>{const open=$('opacity-panel').classList.toggle('is-open');$('opacity-panel').setAttribute('aria-hidden',String(!open));$('opacity-panel').inert=!open;['mobile-opacity','desktop-opacity','btn-opacity-panel'].forEach(key=>$(key).setAttribute('aria-expanded',String(open)));});
 $('sat-opacity').oninput=e=>{const value=Number(e.target.value);satellite.setOpacity(value);$('sat-opacity-value').textContent=Math.round(value*100)+'%';};
map.getView().on('change:rotation',()=>{$('north').querySelector('svg').style.transform='rotate('+map.getView().getRotation()+'rad)';});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){setPanel(false);setInfo(false);$('opacity-panel').classList.remove('is-open');$('opacity-panel').setAttribute('aria-hidden','true');$('opacity-panel').inert=true;}});
setPanel(false);$('opacity-panel').inert=true;

// Misma estructura de grupos y subcapas que la leyenda original.
const legendRows=Array.from($('layers').children);$('layers').replaceChildren();
for(const [title,indices,color] of [['Límite distrital de San Borja',[7],'#000000'],['Torres de San Borja',[0,6],'#00efb2'],['Torres de Limatambo',[1,2,5],'#ffcf40'],['Papa Juan XXIII',[3,4],'#c59aff']]){
 if(indices.length===1){$('layers').append(legendRows[indices[0]]);continue;}
 const group=document.createElement('div');group.className='layer-toggle';group.style.borderLeft='4px solid '+color;const header=document.createElement('div');header.className='layer-header';const check=document.createElement('input');check.type='checkbox';check.setAttribute('aria-label','Todas las capas de '+title);const label=document.createElement('button');label.className='layer-title group-title';label.textContent=title;const arrow=document.createElement('span');arrow.className='group-arrow';arrow.textContent='▾';label.append(arrow);label.setAttribute('aria-expanded','true');const children=document.createElement('div');children.className='sub-layer-container';for(const index of indices){legendRows[index].className='sub-layer layer-header';legendRows[index].querySelector('span:not(.swatch)').textContent=configs[index][1].split(' · ')[0];children.append(legendRows[index]);}label.onclick=()=>{children.hidden=!children.hidden;arrow.textContent=children.hidden?'▸':'▾';label.setAttribute('aria-expanded',String(!children.hidden));};function sync(){const n=indices.filter(i=>layers[i].getVisible()).length;check.checked=n===indices.length;check.indeterminate=n>0&&n<indices.length;}check.onchange=()=>{const visible=check.checked;indices.forEach(i=>layers[i].setVisible(visible));if(selected&&!selected.layer.getVisible())clearSelection();};indices.forEach(i=>layers[i].on('change:visible',sync));sync();header.append(check,label);group.append(header,children);$('layers').append(group);}
