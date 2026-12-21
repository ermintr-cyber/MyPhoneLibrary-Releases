'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname + '/../web/app.js', 'utf8');
const end = source.lastIndexOf('boot().then(');
assert.ok(end > 0, 'Run the real collection UI without starting a server session');

function client(preference) {
  const storage = new Map();
  if (preference !== undefined) storage.set('mpl-collection-layout', preference);
  const nodes = new Map(), handlers = {};
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, {
      id, value:'', innerHTML:'', dataset:{}, style:{}, hidden:false,
      classList:{add(){}, remove(){}, toggle(){}}, setAttribute(){}, focus(){},
      querySelector(){return null;}, querySelectorAll(){return [];}, addEventListener(){},
      showModal(){this.open=true;}, close(){this.open=false;}
    });
    return nodes.get(id);
  }
  const context = vm.createContext({
    console, URLSearchParams, location:{hash:''}, confirm:()=>true,
    setTimeout:()=>0, clearTimeout(){}, window:{addEventListener(){}},
    localStorage:{getItem:k=>storage.get(k) ?? null, setItem:(k,v)=>storage.set(k,v)},
    document:{getElementById:node, documentElement:{dataset:{}}, querySelectorAll:()=>[],
      addEventListener(name,cb){handlers[name]=cb;}}
  });
  const run = code => vm.runInContext(code, context);
  run(source.slice(0, end));
  const click = action => handlers.click({target:{closest:()=>({dataset:{action}})}});
  const toggleModel = checked => handlers.change({target:{dataset:{selectRecord:'n6600'},checked}});
  return {run, storage, node, click, toggleModel};
}

async function main() {
  const {run, storage, node, click, toggleModel} = client();
  assert.equal(run('collectionLayout'), 'models');
  assert.equal(client('invalid-choice').run('collectionLayout'), 'models');
  for (const saved of ['list','grouped','split','model-cards','compact','gallery','cards','units']) {
    assert.equal(client(saved).run('collectionLayout'), saved, 'Retain the saved layout ' + saved);
  }

  run(`
    const phones = ['Silver','Black','Green','Blue','White'].map((color,i)=>({
      id:'u'+(i+1), inv:'INV-'+(7001+i), color, photos:['/unit-'+i+'.jpg'],
      condition:'U kolekciji', state:i===3?'Neispravan':'Ispravan',
      location:i===1?'Drawer':'Shelf', price:10+i, currency:'KM'
    }));
    const model = {id:'n6600',kind:'phone',brand:'Nokia',model:'6600',battery:'BL-5C',
      rev:7, image:'/model.jpg', instances:phones};
    db={version:UI_VERSION, records:[model], catalog:[], repairs:[], trash:[],
      settings:{layout:'list',columns:['image','model','inv','state'],options:{},views:[],custom_fields:[]}};
    currentView='phone'; quickFilters={}; render();
  `);
  const cards = () => (node('alternative-layout').innerHTML.match(/<article\b[^>]*>/g) || [])
    .filter(tag=>/\bclass="[^"]*"/.test(tag) && tag.match(/\bclass="([^"]*)"/)[1].split(/\s+/).includes('pl-card'));
  const unitIds = () => cards().map(tag=>tag.match(/data-unit-id="([^"]+)"/)?.[1]);
  const before = run('JSON.stringify(db)');
  const visible = () => run('visibleUnits(model).map(u=>u.id).join(",")');
  assert.equal(run('filtered().length'), 1);
  assert.equal(visible(), 'u1,u2,u3,u4,u5');
  assert.equal(node('alternative-layout').hidden, false);
  assert.equal(node('pl-model-count').textContent, '1');
  assert.equal(node('pl-unit-count').textContent, '5');
  assert.equal(cards().length, 1, 'One model tile covers the five units');
  assert.match(cards()[0], /data-model-id="n6600"/);
  assert.match(cards()[0], /data-unit-count="5"/);
  run('setCollectionLayout("units")');
  assert.equal(run('collectionLayout'), 'units');
  assert.equal(storage.get('mpl-collection-layout'), 'units');
  assert.equal(node('alternative-layout').hidden, false);

  assert.deepEqual(unitIds().sort(), ['u1','u2','u3','u4','u5']);
  for (const tag of cards()) assert.match(tag, /data-model-id="n6600"/);
  node('search').value = 'Nokia 6600 BL-5C';
  assert.equal(visible(), 'u1,u2,u3,u4,u5');
  node('search').value = 'Black Shelf';
  assert.equal(run('filtered().length'), 0, 'Two units cannot jointly satisfy a query');
  assert.equal(visible(), '');
  node('search').value = '6600 Blue';
  run('quickFilters={location:"Drawer"}');
  assert.equal(visible(), '', 'The search and the filter must match the same unit');
  run('quickFilters={location:"Shelf"};render()');
  assert.equal(visible(), 'u4');
  assert.deepEqual(unitIds(), ['u4']);
  const html = node('alternative-layout').innerHTML;
  assert.match(html, /data-action="unit-details" data-id="n6600" data-index="3"/);
  assert.match(html, /data-action="edit-unit" data-id="n6600" data-index="3"/);
  assert.match(html, /src="\/unit-3\.jpg"/);
  assert.doesNotMatch(html, /src="\/unit-0\.jpg"/);
  assert.equal(run('model.instances.indexOf(visibleUnits(model)[0])'), 3,
    'The first filtered result still refers to the original fourth object');
  await click('select-visible');
  assert.equal(run('[...selectedUnits].join(",")'), 'u4');
  run('setCollectionLayout("models")');
  assert.equal(storage.get('mpl-collection-layout'), 'models');
  assert.equal(run('[...selectedUnits].join(",")'), 'u4');
  assert.equal(visible(), 'u4');
  await click('select-clear');
  assert.equal(run('selectedUnits.size'), 0);

  node('search').value = '';
  run('render()');
  await toggleModel(true);
  assert.equal(run('[...selectedUnits].join(",")'), 'u1,u3,u4,u5');
  node('search').value = '#INV-7004';
  run('render()');
  assert.equal(run('[...selectedUnits].join(",")'), 'u4', 'Narrowing the view protects hidden siblings from bulk edits');
  await toggleModel(false);
  assert.equal(run('selectedUnits.size'), 0);
  node('search').value = 'INV-7005';
  run('quickFilters={}');
  assert.equal(visible(), 'u5');
  node('search').value = '#INV-700';
  assert.equal(visible(), '', 'An inventory lookup with # must not match prefixes');
  node('search').value = '#INV7005';
  assert.equal(visible(), '', 'An exact inventory lookup preserves punctuation');
  node('search').value = '#INV-7005';
  assert.equal(visible(), 'u5');
  node('search').value = '';
  run("currentView='repair'");
  assert.equal(visible(), 'u4');
  run("currentView='phone'");
  node('search').value = '';
  assert.equal(run('JSON.stringify(db)'), before, 'Switching views never rewrites records or shared settings');

  run(`db.records[0] = {...model,instances:[...phones,{id:'wish',inv:'W-9',color:'Orange',condition:'Wanted'}]}`);
  assert.equal(run('visibleUnits(db.records[0]).length'), 5);
  run("currentView='wish'");
  assert.equal(run('visibleUnits(db.records[0]).map(u=>u.id).join(",")'), 'wish');
  // Gallery sorting works on the visible units only and keeps original record indexes.
  run(`
   currentView='phone';collectionLayout='units';
   const sortedPhones=[
    {id:'a',kind:'phone',brand:'Nokia',model:'Z',released:'01.10.2007',instances:[
      {id:'a1',inv:'11',condition:'U kolekciji',price:50,currency:'KM',purchase_date:'2026-09-21'},
      {id:'a2',inv:'3',condition:'U kolekciji',price:100,currency:'KM',purchase_date:'01.05.2026'}]},
    {id:'b',kind:'phone',brand:'Apple',model:'A',released:'2007-05',instances:[
      {id:'b1',inv:'2',condition:'U kolekciji',price:0,currency:'KM',price_recorded:true,purchase_date:'2026-07-01'}]},
    {id:'c',kind:'phone',brand:'Siemens',model:'C',instances:[
      {id:'c1',inv:'8',condition:'U kolekciji',price:0,currency:'KM'}]}];
   db.records=sortedPhones;
  `);
  const original=run('JSON.stringify(db.records)');
  const order=(key,dir=1)=>run(`updateGallerySort({key:"${key}",dir:${dir}});galleryCards(filtered()).map(c=>c.units[0].id).join(',')`);
  assert.equal(order('inv'),'b1,a2,c1,a1','Use numeric inventory order across models');
  assert.equal(order('brand'),'b1,a2,a1,c1');
  assert.equal(order('released'),'b1,a2,a1,c1');
  assert.equal(order('released',-1),'a2,a1,b1,c1','Missing dates stay at the end');
  assert.equal(order('price'),'b1,a1,a2,c1','Explicit zero precedes known prices and missing values stay last');
  assert.equal(order('purchase_date'),'a2,b1,a1,c1');
  run('collectionLayout="models"');
  assert.equal(order('purchase_date',-1),'a1,b1,c1','Use newest visible acquisition for each model');
  assert.equal(storage.get('mpl-gallery-sort'),JSON.stringify({key:'purchase_date',dir:-1}));
  assert.equal(run('JSON.stringify(db.records)'),original);
  console.log('Models and units: layout preferences, five individual Nokias, filters, selection and data isolation passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
