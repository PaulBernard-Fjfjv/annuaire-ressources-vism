'use strict';

function directoryPlaces(entries) {
  return entries.flatMap(entry => (entry.adresse || '').split(/\s+\/\s+|\n/).map(s => s.trim()).filter(address => /\b(rue|avenue|place|chemin|boulevard|allée|impasse|route|quai|square|cours|passage)\b/i.test(address)).map(address => ({entry,address})));
}

function locationQuery(address) {
  return address.replace(/^.*?,\s*(?=14 rue du Val d)/i,'').replace(/^Villa Piot\s*[–-]\s*/i,'')
    .replace(/,?\s*Bp 63,?\s*92114 Clichy Cedex/i,' 92110 Clichy')
    .replace('75 017','75017').replace(/,\s*$/,'');
}

async function locateAddress(address) {
  // Point BAN 92012_5170_00002, vérifié pour cette adresse exacte.
  if (address === '2 Rue Des Longs Prés, 92100 Boulogne-Billancourt') return [48.832806, 2.246207];
  const q = locationQuery(address);
  const params = new URLSearchParams({q, index:'address', limit:'1'});
  const response = await fetch('https://data.geopf.fr/geocodage/search?' + params, {signal:AbortSignal.timeout(6000)});
  if (!response.ok) throw new Error('Géocodage indisponible');
  const feature = (await response.json()).features?.[0];
  const p = feature?.properties;
  if (!p || p.score < .67 || !['housenumber','street'].includes(p.type)) return null;
  const postal = q.match(/\b\d{5}\b/);
  if (postal && p.postcode !== postal[0]) return null;
  if (/^\d/.test(q) && p.type !== 'housenumber') return null;
  const [lon,lat] = feature.geometry.coordinates;
  return Number.isFinite(lat) && Number.isFinite(lon) ? [lat,lon] : null;
}

let directoryMap;
let loadingPlaces = false;
async function showMap(entries, openEntry) {
  if (directoryMap) {directoryMap.invalidateSize(); return;}
  if (loadingPlaces) return;
  loadingPlaces = true;
  const places = directoryPlaces(entries);
  const list = document.getElementById('adresses');
  const status = document.getElementById('bilan');
  list.replaceChildren();
  for (const place of places) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = place.entry.nom + ' — ' + place.address;
    button.onclick = () => openEntry(place.entry);
    place.note = document.createElement('span');
    li.append(button,place.note);
    list.append(li);
  }
  status.textContent = 'Localisation des ' + places.length + ' adresses…';
  try {
    if (!window.L) await new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
      script.onload = resolve; script.onerror = reject; document.head.append(script);
    });
    directoryMap = L.map('plan').setView([46.6,2.4],5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(directoryMap);
    const points = [];
    let moved = false;
    directoryMap.on('dragstart zoomstart',()=>{moved=true;});
    for (let i=0;i<places.length;i+=4) {
      await Promise.all(places.slice(i,i+4).map(async place => {
        let coords;
        try { coords = await locateAddress(place.address); } catch { /* Address list remains usable. */ }
        if (!coords) { place.note.textContent = ' · Non localisée'; return; }
        points.push(coords);
        L.marker(coords,{title:place.entry.nom,alt:place.entry.nom,icon:L.divIcon({className:'pin',iconSize:[20,20]})}).addTo(directoryMap).on('click',()=>openEntry(place.entry));
      }));
    }
    if (!moved && points.length) directoryMap.fitBounds(points,{padding:[22,22],maxZoom:16});
    status.textContent = points.length + ' adresses localisées sur ' + places.length + '. Touchez un repère pour ouvrir sa fiche.';
    if (!points.length) list.closest('details').open = true;
  } catch {
    status.textContent = 'Carte indisponible. Les fiches restent accessibles dans la liste des adresses.';
    list.closest('details').open = true;
  } finally { loadingPlaces = false; }
}
