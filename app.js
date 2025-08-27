
const DEFAULT_COORDS = { lat: 25.2048, lon: 55.2708 };
const DASH = "—";
let center = {...DEFAULT_COORDS};
let marker = {...DEFAULT_COORDS};
let locInfo = null;
let autoFetchOnClick = false;

const el = (id)=>document.getElementById(id);
const fmt = (n)=> Number.isFinite(n)? n.toFixed(4):"";
function setText(id, v){ const e=el(id); if(e) e.textContent = v; }
function show(id, on){ const e=el(id); if(e) e.style.display = on? "": "none"; }
function formatHourLabel(isoLocal){ return typeof isoLocal==='string' && isoLocal.length>=16 ? isoLocal.slice(11,16) : String(isoLocal||''); }
function numOrNull(x){ if(x==null) return null; const n=Number(x); return Number.isFinite(n)?n:null; }

async function fetchForecast(lat, lon) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("hourly","temperature_2m,relative_humidity_2m,wind_speed_10m");
  url.searchParams.set("current_weather","true");
  url.searchParams.set("wind_speed_unit","kmh");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("timezone","auto");
  const res = await fetch(url.toString());
  if(!res.ok) throw new Error("Forecast request failed");
  return res.json();
}
async function geocodeName(q){
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", q); url.searchParams.set("count","8");
  url.searchParams.set("language","en"); url.searchParams.set("format","json");
  const res = await fetch(url.toString()); if(!res.ok) throw new Error("Geocoding failed"); return res.json();
}
async function reverseGeocodeAny(lat, lon){
  try{
    const u1=new URL("https://geocoding-api.open-meteo.com/v1/reverse");
    u1.searchParams.set("latitude", String(lat)); u1.searchParams.set("longitude", String(lon));
    u1.searchParams.set("language","en"); u1.searchParams.set("count","1");
    const r1 = await fetch(u1.toString()); if(r1.ok){ const j1=await r1.json(); const r=j1&&j1.results&&j1.results[0];
      if(r) return { name:r.name, admin1:r.admin1, country:r.country }; }
  }catch(e){}
  try{
    const u2=new URL("https://nominatim.openstreetmap.org/reverse");
    u2.searchParams.set("format","jsonv2"); u2.searchParams.set("lat", String(lat)); u2.searchParams.set("lon", String(lon));
    u2.searchParams.set("accept-language","en");
    const r2 = await fetch(u2.toString(), { headers: { Accept: "application/json" } });
    if(r2.ok){ const j2=await r2.json(); const a=j2.address||{};
      const name=j2.name||a.city||a.town||a.village||a.suburb||a.hamlet||a.county||a.state||a.country||j2.display_name;
      return { name, admin1:a.state||a.county||"", country:a.country||"" }; }
  }catch(e){}
  return null;
}
function buildNextFiveHours(data){
  const times=(data&&data.hourly&&data.hourly.time)||[];
  const temps=(data&&data.hourly&&data.hourly.temperature_2m)||[];
  const hums=(data&&data.hourly&&data.hourly.relative_humidity_2m)||[];
  const winds=(data&&data.hourly&&data.hourly.wind_speed_10m)||[];
  if(!Array.isArray(times)||times.length===0) return [];
  const anchor=(data&&data.current_weather&&data.current_weather.time)||times[0];
  let idx=times.findIndex(t=>typeof t==='string' && t>=anchor);
  if(idx===-1) idx=Math.max(times.length-5,0);
  const out=[];
  for(let i=0;i<5 && idx+i<times.length;i++){
    const ti=times[idx+i]; if(ti==null) continue;
    out.push({ time: ti, temperature_2m: numOrNull(temps[idx+i]), relative_humidity_2m: numOrNull(hums[idx+i]), wind_speed_10m: numOrNull(winds[idx+i]), label: formatHourLabel(ti) });
  }
  return out;
}

function renderTable(points){
  const table = el('tbl');
  if(!points || points.length===0){ table.innerHTML=""; return; }
  const rows = ['<thead><tr><th>Time</th><th>Temp (°C)</th><th>Humidity (%)</th><th>Wind (km/h)</th></tr></thead><tbody>'];
  for(const p of points){
    const c = (v)=> (v==null||Number.isNaN(v)?DASH:Math.round(v));
    rows.push(`<tr><td style="font-weight:600">${p.label}</td><td>${c(p.temperature_2m)}</td><td>${c(p.relative_humidity_2m)}</td><td>${c(p.wind_speed_10m)}</td></tr>`);
  }
  rows.push("</tbody>");
  table.innerHTML = rows.join("");
}
function renderChart(points){
  const canvas = el('chart'); const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(!points || points.length===0) return;
  const padL=30, padR=10, padT=10, padB=20;
  const W=canvas.width, H=canvas.height;
  const labels = points.map(p=>p.label);
  const series = { temp: points.map(p=>p.temperature_2m), hum: points.map(p=>p.relative_humidity_2m), wind: points.map(p=>p.wind_speed_10m) };
  function scale(vals){ const v=vals.filter(x=>Number.isFinite(x)); const min=Math.min(...v), max=Math.max(...v); const range=(max-min)||1; return {min,max,fn:(x)=>H-padB - ((x-min)/range)*(H-padT-padB)}; }
  const xStep = (W - padL - padR) / Math.max(points.length-1,1);
  function drawLine(vals, color, yscale){
    ctx.beginPath(); ctx.lineWidth=2; ctx.strokeStyle=color;
    for(let i=0;i<points.length;i++){ const yv=vals[i]; if(!Number.isFinite(yv)) continue; const x=padL + i*xStep; const y=yscale.fn(yv); if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); }
    ctx.stroke();
  }
  ctx.strokeStyle="#e2e8f0"; ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H-padB); ctx.lineTo(W-padR, H-padB); ctx.stroke();
  const yTemp = scale(series.temp); const yHum  = scale(series.hum); const yWind = scale(series.wind);
  drawLine(series.temp, "#1f2937", yTemp);
  drawLine(series.hum,  "#64748b", yHum);
  drawLine(series.wind, "#0ea5e9", yWind);
  ctx.fillStyle="#334155"; ctx.font="12px system-ui"; ctx.textAlign="center";
  for(let i=0;i<points.length;i++){ const x=padL + i*xStep; ctx.fillText(labels[i], x, H-4); }
}

function setLocTitle(info){
  const s = info ? `${info.name}${info.admin1?', '+info.admin1:''}${info.country?', '+info.country:''}` : DASH;
  setText('loc-title', s + (marker? `  (${fmt(marker.lat)}, ${fmt(marker.lon)})`:""));
}
function enableRefresh(on){ el('btn-refresh').disabled = !on; }

async function refreshForecast(lat, lon, info){
  show('loading', true); show('error', false); show('hint', false);
  try{
    const data = await fetchForecast(lat, lon);
    const points = buildNextFiveHours(data);
    renderTable(points); renderChart(points);
    locInfo = info || { name: `${lat.toFixed(4)}, ${lon.toFixed(4)}` };
    setLocTitle(locInfo);
  }catch(e){
    setText('error', e && e.message || 'Failed to load forecast'); show('error', true);
  }finally{
    show('loading', false);
  }
}

function setupSearch(){
  const form = el('search-form'), input = el('search-input'), dd = el('search-dd');
  form.addEventListener('submit', async function(ev){
    ev.preventDefault(); const q=input.value.trim(); if(!q){ dd.style.display='none'; return; }
    try{ const j=await geocodeName(q); const list=(j&&j.results)||[];
      if(!list.length){ dd.style.display='none'; return; }
      dd.innerHTML = list.map(r=>`<button data-lat="${r.latitude}" data-lon="${r.longitude}" data-name="${r.name}" data-admin1="${r.admin1||''}" data-country="${r.country||''}"><div style="font-weight:600">${r.name}${r.admin1?', '+r.admin1:''}${r.country?', '+r.country:''}</div><div class="small">${Number(r.latitude).toFixed(4)}, ${Number(r.longitude).toFixed(4)}</div></button>`).join('');
      dd.style.display='block';
    }catch(e){ dd.style.display='none'; }
  });
  document.addEventListener('pointerdown', function(e){ if(!dd.contains(e.target) && e.target!==input) dd.style.display='none'; });
  dd.addEventListener('click', function(e){
    const btn = e.target.closest('button'); if(!btn) return;
    const lat = parseFloat(btn.dataset.lat), lon = parseFloat(btn.dataset.lon);
    const info = { name: btn.dataset.name, admin1: btn.dataset.admin1, country: btn.dataset.country };
    center = {lat,lon}; marker = {lat,lon}; locInfo = info;
    setLocTitle(locInfo); el('sel-coords').textContent = `Selected: ${fmt(lat)}, ${fmt(lon)}`;
    updateMapPin(lat, lon, true);
    enableRefresh(true); dd.style.display='none';
  });
}

function setupManual(){
  el('btn-set').addEventListener('click', function(){
    const lat = parseFloat(el('lat-in').value); const lon = parseFloat(el('lon-in').value);
    if(!Number.isFinite(lat)||!Number.isFinite(lon)) return;
    center={lat,lon}; marker={lat,lon}; locInfo={ name: `${lat.toFixed(4)}, ${lon.toFixed(4)}` };
    setLocTitle(locInfo); el('sel-coords').textContent = `Selected: ${fmt(lat)}, ${fmt(lon)}`;
    updateMapPin(lat, lon, true);
    enableRefresh(true);
  });
  el('btn-refresh').addEventListener('click', function(){ if(marker) refreshForecast(marker.lat, marker.lon, locInfo); });
  el('btn-refresh-2').addEventListener('click', function(){ if(marker) refreshForecast(marker.lat, marker.lon, locInfo); });
  el('chk-auto').addEventListener('change', function(e){ autoFetchOnClick = !!e.target.checked; });
}

function setupGeoloc(){
  el('btn-geoloc').addEventListener('click', function(){
    const gh = el('geo-help');
    if(!navigator.geolocation){ gh.textContent="This browser doesn't support geolocation."; gh.style.display=''; return; }
    gh.style.display='none';
    navigator.geolocation.getCurrentPosition(
      function(pos){
        const lat=pos.coords.latitude, lon=pos.coords.longitude;
        center={lat,lon}; marker={lat,lon}; locInfo={ name: `${lat.toFixed(4)}, ${lon.toFixed(4)}` };
        setLocTitle(locInfo); el('sel-coords').textContent = `Selected: ${fmt(lat)}, ${fmt(lon)}`;
        updateMapPin(lat, lon, true);
        enableRefresh(true);
      },
      function(){ gh.textContent="Location permission blocked or unavailable. Ensure HTTPS. Edge: lock icon → Site permissions → Location: Allow. iOS Safari: Settings → Safari → Location → Allow."; gh.style.display=''; },
      { enableHighAccuracy:true, timeout:10000 }
    );
  });
}

function tryLoadScript(id, urls){
  return new Promise(async function(resolve, reject){
    if(document.getElementById(id)) return resolve();
    for(const src of urls){
      try{
        await new Promise(function(res, rej){ const s=document.createElement('script'); s.id=id; s.src=src; s.async=true; s.onload=res; s.onerror=rej; document.head.appendChild(s); });
        return resolve();
      }catch(e){ /* try next */ }
    }
    reject(new Error('Failed to load '+id));
  });
}

let map, L_, markerObj, PinIcon;
function makePinIcon(){
  if(!L_) return null;
  if(PinIcon) return PinIcon;
  const html = `<svg viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 0C7.716 0 1 6.716 1 15c0 9.333 12 25 15 27 3-2 15-17.667 15-27C31 6.716 24.284 0 16 0z" fill="#0ea5e9" stroke="#0b4b6f" stroke-width="1.5"/>
    <circle cx="16" cy="15" r="5" fill="white" stroke="#0b4b6f" stroke-width="1.5"/>
  </svg>`;
  PinIcon = L_.divIcon({ className: 'custom-pin', html, iconSize: [28,40], iconAnchor: [14,36], popupAnchor: [0,-36] });
  return PinIcon;
}
function updateMapPin(lat, lon, pan=true){
  if(!map || !L_) return;
  const icon = makePinIcon();
  if(markerObj){ try{ markerObj.setLatLng([lat,lon]); if(icon) markerObj.setIcon(icon); }catch(e){} }
  else { try{ markerObj = L_.marker([lat,lon], icon?{icon}:undefined).addTo(map); }catch(e){} }
  if(pan){ try{ map.setView([lat,lon], Math.max(map.getZoom()||10, 10)); }catch(e){} }
}
async function setupMap(){
  try{
    await tryLoadScript('leaflet-js', [
      'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
      'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'
    ]);
    L_ = window.L;
    if(!L_) throw new Error('Leaflet not available');
  }catch(e){
    document.getElementById('map-problem').style.display='';
    return;
  }
  map = L_.map('map', { zoomControl:true });
  map.setView([center.lat, center.lon], 10);
  const providers=[
    {name:'CARTO', url:'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', options:{attribution:'&copy; OpenStreetMap & CARTO', subdomains:'abcd', maxZoom:20}},
    (window.MAPTILER_KEY?{name:'MapTiler', url:`https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${window.MAPTILER_KEY}&language=en`, options:{attribution:'&copy; OpenStreetMap & MapTiler', maxZoom:22}}:null),
    {name:'OSM', url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png', options:{attribution:'&copy; OpenStreetMap contributors', maxZoom:19}}
  ].filter(Boolean);
  let idx=0; let layer=L_.tileLayer(providers[idx].url, providers[idx].options).addTo(map); let errors=0;
  layer.on('tileerror', function(){ errors+=1; if(errors>=1 && idx<providers.length-1){ try{ map.removeLayer(layer);}catch(e){} idx+=1; errors=0; layer=L_.tileLayer(providers[idx].url, providers[idx].options).addTo(map); }});
  updateMapPin(marker.lat, marker.lon, false);
  map.on('click', async function(e){
    const lat=e.latlng.lat, lon=e.latlng.lng;
    marker={lat,lon}; updateMapPin(lat,lon,true);
    el('sel-coords').textContent = `Selected: ${fmt(lat)}, ${fmt(lon)}`;
    const info = await reverseGeocodeAny(lat, lon) || { name: `${lat.toFixed(4)}, ${lon.toFixed(4)}` };
    locInfo = info; setLocTitle(locInfo); enableRefresh(true);
    if(autoFetchOnClick){ refreshForecast(lat, lon, info); }
  });
  setTimeout(function(){ try{ map.invalidateSize(); }catch(e){} }, 0);
}

function init(){
  const bootEl = document.getElementById('boot'); if(bootEl) bootEl.textContent = "HTML + JS running (v5.3c).";
  setupSearch();
  setupManual();
  setupGeoloc();
  setupMap();
}

document.addEventListener('DOMContentLoaded', init);
