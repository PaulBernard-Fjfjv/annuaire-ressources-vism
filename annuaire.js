'use strict';

const columns = {type:'Type', nom:'Nom', objet:'Objet', action:'Action', adresse:'Adresse', site:'Site internet', telephone:'Téléphone', email:'E-mail', contact:'Autre contact'};
const byId = id => document.getElementById(id);
const table = byId('annuaire');
const dialog = byId('detail');
const filters = [...document.querySelectorAll('.keyword-filter')];
let entries = [];
let page = 0;
let sort = 'nom';
let direction = 1;

function webAddress(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

function showValue(container, key, value, compact = false) {
  let href = '';
  if (key === 'site') href = webAddress(value);
  if (key === 'telephone' && /^\+?[\d ().-]{3,20}$/.test(value)) href = 'tel:' + value.replace(/[^+\d]/g, '');
  if (key === 'email' && /^[^\s@?]+@[^\s@?]+$/.test(value)) href = 'mailto:' + value;
  if (href) {
    const link = document.createElement('a');
    link.href = href;
    link.textContent = value;
    container.append(link);
  } else {
    const shorten = compact && ['action','objet'].includes(key) && value.length > 80;
    const displayed = shorten ? value.slice(0,79) + '…' : value;
    container.append(!compact && ['action','objet'].includes(key) ? displayed.replace(/;\s*/g, '\n') : displayed);
  }
}

function openEntry(entry) {
  dialog.querySelector('h2').textContent = entry.nom;
  const body = dialog.querySelector('div');
  body.replaceChildren();
  if (entry.image && webAddress(entry.image)) {
    const image = document.createElement('img');
    image.src = entry.image;
    image.alt = '';
    body.append(image);
  }
  for (const [key,label] of Object.entries(columns)) {
    if (!entry[key] || key === 'nom') continue;
    const line = document.createElement('p');
    const heading = document.createElement('strong');
    heading.textContent = label + ' : ';
    line.append(heading);
    showValue(line, key, entry[key]);
    body.append(line);
  }
  dialog.showModal();
}

function render() {
  const size = Number(byId('taille').value);
  const words = byId('recherche').value.trim().toLocaleLowerCase('fr').split(/\s+/);
  const terms = words.concat(filters.filter(input => input.checked).map(input => input.value));
  const result = entries.filter(entry => {
    const text = Object.keys(columns).map(key => entry[key] || '').join(' ').toLocaleLowerCase('fr');
    return terms.every(term => text.includes(term));
  }).sort((a,b) => direction * (a[sort] || '').localeCompare(b[sort] || '', 'fr'));
  const active = filters.filter(input => input.checked).length;
  byId('filtres').textContent = 'Filtres et tri' + (active ? ' (' + active + ')' : '');
  const start = page * size;
  table.replaceChildren();
  for (const entry of result.slice(start, start + size)) {
    const card = document.createElement('article');
    const type = document.createElement('p');
    type.className = 'category';
    type.textContent = entry.type;
    const heading = document.createElement('h2');
    heading.textContent = entry.nom;
    const summary = document.createElement('p');
    summary.className = 'summary';
    summary.textContent = entry.objet || entry.action || entry.adresse || '';
    const button = document.createElement('button');
    button.className = 'fiche';
    button.textContent = 'Voir la fiche →';
    button.setAttribute('aria-label', 'Voir la fiche : ' + entry.nom);
    button.onclick = () => openEntry(entry);
    card.append(type, heading, summary, button);
    table.append(card);
  }
  byId('etat').textContent = result.length ? 'Affichage de ' + (start + 1) + ' à ' + Math.min(start + size,result.length) + ' sur ' + result.length + ' fiches' : 'Aucune fiche trouvée.';
  byId('avant').disabled = page === 0;
  byId('apres').disabled = start + size >= result.length;
}

function resetPage() { page = 0; render(); }

async function init() {
  const response = await fetch('ressources.json');
  if (!response.ok) throw new Error('Données indisponibles');
  entries = await response.json();
  for (const [key,label] of Object.entries(columns)) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = label;
    byId('tri').append(option);
  }
  byId('tri').value = sort;
  byId('tri').onchange = () => { sort = byId('tri').value; resetPage(); };
  byId('ordre').onclick = () => {
    direction *= -1;
    byId('ordre').textContent = direction === 1 ? 'A → Z' : 'Z → A';
    resetPage();
  };
  byId('recherche').oninput = resetPage;
  for (const input of [...filters,byId('taille')]) input.onchange = resetPage;
  byId('apres').onclick = () => { page++; render(); };
  byId('avant').onclick = () => { page--; render(); };
  byId('fermer').onclick = () => dialog.close();
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  byId('filtres').onclick = () => {
    const panel = byId('reglages');
    panel.hidden = !panel.hidden;
    byId('filtres').setAttribute('aria-expanded', String(!panel.hidden));
  };
  function changeView() {
    const show = location.hash === '#carte';
    byId('carte').hidden = !show;
    for (const element of [table, byId('etat'), document.querySelector('nav'), document.querySelector('.tools')]) element.hidden = show;
    if (show) showMap(entries, openEntry);
  }
  window.addEventListener('hashchange', changeView);
  byId('retour').onclick = () => { location.hash = 'fiches'; requestAnimationFrame(() => byId('voirCarte').focus()); };
  changeView();
  render();
}

init().catch(() => { byId('etat').textContent = 'Chargement impossible. Actualisez la page pour réessayer.'; });
