const {chromium}=require('playwright');
const fs=require('fs'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.MPL_TEST_BROWSER?{executablePath:process.env.MPL_TEST_BROWSER}:{channel:'msedge'})});const page=await browser.newPage({viewport:{width:1500,height:1000}});await page.route('**/*',r=>r.abort());await page.route('https://collection.test/**',r=>r.fulfill({contentType:'text/html',body:'<html></html>'}));await page.goto('https://collection.test/');
await page.setContent(fs.readFileSync('web/index.html','utf8').replace(/<script[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,''));
await page.addStyleTag({content:fs.readFileSync('web/style.css','utf8')});
let source=fs.readFileSync('web/app.js','utf8');source=source.slice(0,source.lastIndexOf('restoreSidebar();'));
await page.addScriptTag({content:source});
await page.evaluate(()=>{db={version:UI_VERSION,settings:{columns:['image','brand','model','inv'],custom_fields:[],options:{},views:[]},records:[],catalog:[{id:'nokia',category:'brand',name:'Nokia',description:'',specs:{}},{id:'os',category:'os',name:'Symbian OS 9.2',description:'',specs:{}}],trash:[]};document.getElementById('application').hidden=false;addPhone();});
assert.equal(await page.locator('[data-effective=type]').count(),1);assert.equal(await page.locator('[data-effective=alias]').count(),1);assert.equal(await page.locator('[data-effective=gsm]').count(),1);assert.equal(await page.locator('[data-u=note]').count(),1);assert.equal(await page.locator('#gallery-upload').count(),0);
const os=page.locator('.catalog-combo[data-category=os] [data-combo-query]');await os.fill('Symbian OS 9.');assert.equal(await page.locator('.catalog-combo[data-category=os] [role=option]').first().textContent(),'Symbian OS 9.2');await page.locator('.catalog-combo[data-category=os] [role=option]').first().click();assert.equal(await page.locator('[data-effective=os]').inputValue(),'Symbian OS 9.2');await os.fill('Symbian OS 9.1');assert.equal(await os.evaluate(el=>el.checkValidity()),false);await os.fill('Symbian OS 9.2');await page.keyboard.press('Escape');assert.equal(await page.locator('#editor').evaluate(el=>el.open),true);
await page.evaluate(()=>{readDraft();});assert.equal(await page.evaluate(()=>draft.os),'Symbian OS 9.2');
// Existing model edits keep sibling overrides and legacy gallery data.
await page.evaluate(()=>{document.getElementById('editor').close();db.records=[{id:'a',kind:'phone',brand:'Nokia',model:'N73',alias:'N73-1',type:'RM-133',os:'Symbian OS 9.2',photos:['/media/old.jpg'],custom:{},instances:[{id:'u1',inv:'1',photos:[],type:''},{id:'u2',inv:'2',photos:[],type:'RM-ME'}]}];showEditor('a',1);});
assert.equal(await page.locator('.model-fields [data-r=brand]').count(),1);
assert.equal(await page.locator('.unit-fields [data-effective=type]').count(),1);
assert.equal(await page.locator('.unit-fields [data-u=imei]').count(),1);
assert.match(await page.locator('#unit-fields-heading').textContent(),/This phone · 2/);
await page.locator('[data-effective=type]').fill('RM-new');await page.locator('#editor-unit-select').selectOption('0');assert.equal(await page.locator('[data-effective=type]').inputValue(),'RM-133');assert.equal(await page.evaluate(()=>draft.instances[1].type),'RM-new');assert.equal(await page.evaluate(()=>draft.photos[0]),'/media/old.jpg');
await page.evaluate(()=>{dirty=false;closeEditor();sidebarState(true);});assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).marginLeft),'0px');
// Empty and cleared phone forms must not block installation; real drafts must.
await page.evaluate(()=>{phoneDraft=null;catalogReturn=null;panelDirty=false;addPhone();closeEditor();});assert.equal(await page.evaluate(()=>hasUnsavedWork()),false);
await page.evaluate(()=>addPhone());await page.locator('[data-r=model]').fill('Unsaved test phone');await page.evaluate(()=>closeEditor());assert.equal(await page.evaluate(()=>hasUnsavedWork()),true);assert.match(await page.evaluate(()=>unsavedWorkReasons().join(' ')),/Add phone draft/);
page.once('dialog',d=>d.accept());await page.evaluate(()=>{addPhone();clearPhoneDraft();closeEditor();});assert.equal(await page.evaluate(()=>hasUnsavedWork()),false);assert.equal(await page.evaluate(()=>phoneDraft),null);
console.log('Update guard: untouched and cleared forms allow updates; real drafts identify Add phone as the source.');
// A long catalog must scroll inside Settings with aligned compact columns.
await page.evaluate(()=>{db.catalog.push(...Array.from({length:50},(_,i)=>({id:'brand'+i,category:'brand',name:i%2?'Sony Ericsson '+i:'Nokia '+i,description:i%2?'A description':'',specs:i%2?{Origin:'Test'}:{}})));catalogList('brand');});
await page.locator('[data-catalog-section=brand] .catalog-item-row').last().scrollIntoViewIfNeeded();
assert.equal(await page.locator('#panel-body').evaluate(el=>el.scrollTop>0&&el.scrollHeight>el.clientHeight),true);
const positions=await page.locator('[data-catalog-section=brand] .catalog-item-row').evaluateAll(rows=>rows.slice(0,3).map(r=>({height:r.getBoundingClientRect().height,x:[...r.children].map(c=>c.getBoundingClientRect().x)})));
assert.deepEqual(positions[0].x,positions[1].x);assert.deepEqual(positions[1].x,positions[2].x);assert.ok(positions.every(r=>r.height<=38));
await page.locator('[data-action=catalog-toggle][data-category=os]').click();assert.equal(await page.locator('[data-catalog-section=brand]').isVisible(),false);assert.equal(await page.locator('[data-catalog-section=os]').isVisible(),true);
console.log('Catalog DOM: long list scrolls, columns align, compact rows and single expanded category passed.');
// Filters use a single matching physical unit, and code searches ignore punctuation.
await page.evaluate(()=>{quickFilters={brand:'Nokia',color:'Black',os:'',location:'Shelf',state:''};});
assert.equal(await page.evaluate(()=>searchMatches({kind:'phone',brand:'Nokia',model:'N97 Mini',type:'RM-555',instances:[{color:'Black',location:'Box'},{color:'Silver',location:'Shelf'}]},'RM555')),false);
await page.evaluate(()=>quickFilters.location='Box');assert.equal(await page.evaluate(()=>searchMatches({kind:'phone',brand:'Nokia',model:'N97 Mini',type:'RM-555',instances:[{color:'Black',location:'Box',product_code:'0591234'}]},'Nokia RM555 0591234')),true);
// Choosing a photo changes only that unit; save-and-next submits and clears identifiers.
await page.evaluate(()=>{$('panel').close();panelRoute=null;panelDirty=false;phoneDraft=null;catalogReturn=null;quickFilters={};db.records[0].instances[0].photos=['https://example.com/a.jpg','https://example.com/b.jpg'];showEditor('a',0);});
const tabTo=async id=>page.locator('.pf-nav [aria-controls="'+id+'"]').click();
await tabTo('pf-photos');
await page.locator('[data-action=main-unit-photo]').click();assert.equal(await page.evaluate(()=>draft.instances[0].photos[0]),'https://example.com/b.jpg');
await page.evaluate(()=>{api=async(path,data)=>{if(path==='/api/record'){const r=clone(data.record);r.rev=2;db.records=[r];return r;}if(path==='/api/data')return db;return {};};});
await page.locator('#pf-save-options summary').click();await page.locator('#save-add-another').click();assert.equal(await page.locator('#editor').evaluate(el=>el.open),true);assert.equal(await page.evaluate(()=>mode),'add');assert.equal(await page.evaluate(()=>draft.instances.length),3);assert.equal(await page.evaluate(()=>addUnit.inv),'3');assert.equal(await page.evaluate(()=>addUnit.imei||''),'');assert.equal(await page.evaluate(()=>addUnit.photos.length),0);assert.equal(await page.evaluate(()=>db.records[0].instances[0].photos[0]),'https://example.com/b.jpg');
console.log('Filters, code search, main photo and Save and add another passed.');
await page.evaluate(()=>{dirty=false;phoneDraft=null;$('editor').close();db.records[0].battery='BL-6F';db.catalog.push({id:'bl6f',category:'battery',name:'BL-6F',description:'retained legacy description',source:'https://example.com',specs:{Legacy:'keep'},compatible:[]});catalogEditor('battery','bl6f');});
assert.equal(await page.locator('[data-battery-spec]').count(),9);assert.equal(await page.locator('#catalog-source').count(),1);assert.equal(await page.locator('#catalog-description').count(),1);assert.equal(await page.locator('[data-catalog-compatible]').count(),0);assert.ok((await page.locator('#panel-body').textContent()).includes('N73'));
await page.locator('[data-battery-spec=Voltage]').fill('3.7V');
await page.evaluate(()=>{api=async(path,data)=>{if(path==='/api/catalog'){db.catalog=db.catalog.map(x=>x.id===data.id?data:x);return data;}if(path==='/api/data')return db;return {};};});
await page.locator('[data-action=catalog-save]').click();assert.equal(await page.evaluate(()=>db.catalog.find(x=>x.id==='bl6f').specs.Voltage),'3.7V');assert.equal(await page.evaluate(()=>db.catalog.find(x=>x.id==='bl6f').specs.Legacy),'keep');assert.equal(await page.evaluate(()=>db.catalog.find(x=>x.id==='bl6f').description),'retained legacy description');
console.log('Battery properties, automatic models and preservation of hidden legacy data passed.');
// A real narrow viewport must show readable units instead of compressed desktop columns.
await page.evaluate(()=>{$('panel').close();panelRoute=null;panelDirty=false;dirty=false;currentView='all';db.settings.layout='list';collectionLayout='list';db.settings.columns=columns.map(c=>c[0]);db.records[0].instances[0].box=true;db.records[0].instances[0].charger_present=false;db.records[0].instances[0].state='Ispravan';expanded.add('a');render();});
await page.setViewportSize({width:393,height:851});
await page.locator('#mobile-list').waitFor({state:'visible'});assert.equal(await page.locator('#table-wrap').isVisible(),false);assert.equal(await page.locator('#mobile-list').isVisible(),true);
assert.equal(await page.locator('#quick-filters').isVisible(),false);await page.locator('#filter-toggle').click();assert.equal(await page.locator('#quick-filters').isVisible(),true);await page.locator('#filter-toggle').click();
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
assert.equal(await page.locator('.mobile-primary-nav').evaluate(el=>el.getBoundingClientRect().height),66);
assert.ok(await page.locator('#mobile-list .state-working').count()>0);
assert.equal(await page.locator('#collection-table th[data-column-key=state]').count(),0);
assert.equal(await page.locator('#collection-table tbody').count(),0);
await page.setViewportSize({width:1500,height:950});
await page.locator('#collection-table .unit-details-table .state-working').first().waitFor();
assert.equal(await page.locator('#mobile-list .mobile-model').count(),0);
await page.setViewportSize({width:393,height:851});
await page.locator('#mobile-list .state-working').first().waitFor();
await page.screenshot({path:'mobile-collection-113.png',fullPage:true});
await page.evaluate(()=>{currentView='incomplete';render();});assert.equal(await page.locator('#completion-report').isVisible(),true);assert.match(await page.locator('#completion-report').textContent(),/Missing: Charger/);
await page.evaluate(()=>{currentView='all';showEditor('a',0);});assert.equal(await page.locator('[data-r=declared_parts]').count(),0);await page.locator('[data-u=for_parts]').check();await page.evaluate(()=>readDraft());assert.equal(await page.evaluate(()=>draft.instances[0].purpose),'Donor');await page.locator('[data-u=for_parts]').uncheck();await page.evaluate(()=>readDraft());assert.equal(await page.evaluate(()=>draft.instances[0].purpose),'Kolekcija');
console.log('Mobile widths, collapsed filters, bottom navigation, unit-only status, boxed completion and donor checkbox passed.');
await page.evaluate(()=>{dirty=false;$('editor').close();db.catalog.push({id:'alt1',category:'battery',name:'Test alternative 1',specs:{},compatible_batteries:[]},{id:'alt2',category:'battery',name:'Test alternative 2',specs:{},compatible_batteries:[]});catalogEditor('battery','bl6f');});
await page.locator('[data-battery-compatible=alt1]').check();await page.locator('[data-battery-compatible=alt2]').check();await page.locator('[data-action=catalog-save]').click();
assert.deepEqual(await page.evaluate(()=>db.catalog.find(x=>x.id==='bl6f').compatible_batteries),['alt1','alt2']);
assert.match(await page.evaluate(()=>batteryCell('BL-6F')),/Test alternative 1/);assert.match(await page.evaluate(()=>batteryCell('BL-6F')),/Test alternative 2/);
assert.match(await page.evaluate(()=>catalogItems('battery')),/Nominal Capacity/);assert.match(await page.evaluate(()=>catalogItems('battery')),/3.7V/);
await page.evaluate(()=>{$('panel').close();panelDirty=false;panelRoute=null;render();});await page.setViewportSize({width:1700,height:950});
assert.equal(await page.locator('#collection-table .unit-table-row [data-column=os]').first().evaluate(el=>getComputedStyle(el).whiteSpace),'normal');
assert.equal(await page.locator('#collection-table .unit-extra-row').count(),0);
await page.evaluate(()=>{db.records[0].os='Symbian OS 9.2, S60 rel. 3.1';db.records[0].instances[0].os='';db.records[0].instances[0].location='On shelf';render();});
const row=page.locator('#collection-table .unit-table-row').first();
for(const key of ['location','box','state','rating','note'])assert.equal(await row.locator('[data-column='+key+']').count(),1);
const osCell=row.locator('[data-column=os]');
assert.match(await osCell.textContent(),/Symbian OS 9.2, S60 rel. 3.1/);
assert.equal(await osCell.locator('button').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
assert.equal(await row.locator('[data-column=image] small').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
await page.screenshot({path:'desktop-collection-114.png',fullPage:true});
console.log('Battery summaries, multi-selection, automatic alternatives and compact expanded rows passed.');
await page.setViewportSize({width:393,height:851});
await page.evaluate(async()=>{settingsTab='appearance';panelDirty=false;await settingsPanel();});
const save=page.locator('[data-action=save-settings]');
await save.scrollIntoViewIfNeeded();
const bounds=await save.boundingBox(),navBounds=await page.locator('.mobile-primary-nav').boundingBox();
assert.ok(bounds.y+bounds.height<=navBounds.y,'Save button must stay above mobile navigation');
assert.equal(await page.locator('.theme-picker').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
assert.ok(await page.locator('#panel-body').evaluate(el=>el.scrollTop>0));
await page.locator('#panel-body').evaluate(el=>el.scrollTop=0);
assert.equal(await page.locator('#panel-body').evaluate(el=>el.scrollTop),0);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
await page.screenshot({path:'mobile-settings-115.png',fullPage:true});
console.log('Mobile Settings: single-column themes, reachable Save above bottom navigation and scrolling back to top passed.');
// New phone suggestions select a real catalog value without losing the draft.
await page.evaluate(entries=>{ $('panel').close();$('editor').close();db.catalog=[{id:'nokia',category:'brand',name:'Nokia',specs:{}},...entries.map(e=>({...e,id:e.name,category:'battery',compatible_batteries:e.compatible_names}))];phoneDraft=null;addPhone();draft.brand='Nokia';draft.model='N95 8GB';editorRender();},JSON.parse(fs.readFileSync('data/nokia-batteries.json','utf8')).entries);
await page.locator('[data-action="choose-battery-suggestion"][data-value="BL-6F"]').click();
assert.equal(await page.locator('[data-r="battery"]').inputValue(),'BL-6F');
await page.locator('[data-r="model"]').fill('N95');
assert.equal(await page.locator('[data-action="choose-battery-suggestion"][data-value="BL-5F"]').count(),1);
assert.equal(await page.locator('[data-action="choose-battery-suggestion"][data-value="BL-6F"]').count(),0);
assert.equal(await page.locator('[data-r="battery"]').inputValue(),'BL-6F'); // suggestions never overwrite the user's selection
await page.evaluate(()=>{$('editor').close();catalogEditor('battery','BL-4U');});
assert.match(await page.locator('#catalog-description').inputValue(),/Asha 500/);
assert.equal(await page.locator('#catalog-source').inputValue(),'https://lpcwiki.miraheze.org/wiki/Nokia_BL-4U');
console.log('DOM: battery suggestions, variant changes, explicit selection and source notes passed.');
// Wishlist records have no units; acquisition is committed only after Save.
await page.setViewportSize({width:1500,height:1000});
await page.evaluate(()=>{$('panel').close();$('editor').close();panelRoute=null;panelDirty=false;phoneDraft=null;dirty=false;currentView='wish';showWanted=false;quickFilters={};db.records=[];db.catalog.push({id:'two-mm',category:'charger',name:'2mm',compatible:[]});
 window.failWishlistSave=false;
 api=async(path,data)=>{if(path==='/api/record'){if(window.failWishlistSave)throw Error('Simulated save conflict');const r=clone(data.record);r.id=r.id||'wanted-dom';r.rev=(r.rev||0)+1;r.instances.forEach((u,i)=>u.id=u.id||'unit-'+i);db.records=db.records.filter(x=>x.id!==r.id).concat([r]);return r;}if(path==='/api/data')return db;return {};};render();});
assert.equal(await page.locator('#add-wanted').isVisible(),false);
await page.locator('#empty [data-action=add-wanted]').click();
await page.locator('.catalog-combo[data-category=brand] [data-combo-query]').fill('Nokia');
await page.locator('.catalog-combo[data-category=brand] [role=option]').filter({hasText:'Nokia'}).first().click();
await page.locator('[data-r=model]').fill('N95 8GB');await page.locator('[data-r=model]').press('Tab');
await page.locator('[data-action=choose-battery-suggestion][data-value="BL-6F"]').click();
await page.locator('[data-r=alias]').fill('N95-2');
assert.equal(await page.locator('[data-u=imei]').count(),0);
await page.locator('#record-save').click();
await page.waitForFunction(()=>!$('editor').open);
assert.equal(await page.evaluate(()=>db.records[0].instances.length),0);
assert.equal(await page.locator("#add-wanted").isVisible(),true);
assert.equal(await page.evaluate(()=>db.records[0].wishlist),true);
await page.evaluate(()=>{currentView='all';render();});
assert.equal(await page.locator('#table-wrap').isVisible(),false);
await page.locator('#wanted-toggle').click();assert.equal(await page.locator('#table-wrap').isVisible(),true);
assert.match(await page.locator('#summary').textContent(),/0models0phones/);
await page.setViewportSize({width:393,height:851});
await page.locator('#mobile-list [data-action=acquire-wanted]').waitFor({state:'visible'});
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
await page.screenshot({path:'mobile-wishlist-118.png',fullPage:true});
await page.locator('#mobile-list [data-action=acquire-wanted]').click();
await page.locator('#editor [data-action=close-editor]').first().click();assert.equal(await page.evaluate(()=>db.records[0].wishlist),true);
await page.locator('#mobile-list [data-action=acquire-wanted]').click();
await tabTo('unit-fields-heading');await page.locator('[data-u=imei]').fill('987654321012345');
await page.evaluate(()=>window.failWishlistSave=true);await page.locator('#record-save').click();
assert.match(await page.locator('#editor-error').textContent(),/Simulated save conflict/);
assert.equal(await page.evaluate(()=>db.records[0].instances.length),0);
await page.evaluate(()=>window.failWishlistSave=false);await page.locator('#record-save').click();await page.waitForFunction(()=>!$('editor').open);
assert.equal(await page.evaluate(()=>db.records[0].wishlist),false);assert.equal(await page.evaluate(()=>db.records[0].instances.length),1);
await page.evaluate(()=>{currentView='wish';render();});assert.equal(await page.evaluate(()=>filtered().length),0);
await page.evaluate(()=>{currentView='all';showWanted=false;render();addPhone();});
await page.locator('.catalog-combo[data-category=brand] [data-combo-query]').fill('Nokia');await page.locator('.catalog-combo[data-category=brand] [role=option]').filter({hasText:'Nokia'}).first().click();
await page.locator('[data-r=model]').fill('N95 8GB');await page.locator('[data-r=model]').press('Tab');
assert.equal(await page.locator('[data-effective=alias]').inputValue(),'N95-2');assert.equal(await page.locator('[data-r=battery]').inputValue(),'BL-6F');
await tabTo('unit-fields-heading');await page.locator('[data-u=imei]').fill('987654321012345');await page.locator('[data-u=imei]').press('Tab');assert.match(await page.locator('#imei-warning').textContent(),/Duplicate IMEI/);
await page.evaluate(()=>{dirty=false;$('editor').close();phoneDraft=null;const r=db.records[0];r.instances[0].box=null;r.instances[0].battery_present=false;db.records.push({id:'spare',kind:'part',model:'Spare BL-6F',catalog_item:'BL-6F',quantity:2,reserved:1,location:'Shelf',instances:[]});currentView='incomplete';render();});
assert.match(await page.locator('#completion-report').textContent(),/Missing: Battery/);assert.match(await page.locator('#completion-report').textContent(),/1 available/);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
await page.screenshot({path:'mobile-missing-118.png',fullPage:true});
console.log('DOM: wishlist create/show/hide, mobile acquisition/cancel/conflict, known model prefill, duplicate IMEI and missing stock passed.');
// Each layout presents the same records without changing shared settings/data.
await page.evaluate(()=>{currentView='all';quickFilters={};showWanted=false;expanded.add(db.records[0].id);window.layoutBefore=JSON.stringify(db.records);window.serverLayoutBefore=db.settings.layout;});
for(const width of [1500,393,320]){
 await page.setViewportSize({width,height:950});
 for(const choice of ['models','units','grouped','split','model-cards','compact','gallery']){
  await page.evaluate(key=>setCollectionLayout(key),choice);
  assert.equal(await page.locator('#alternative-layout').isVisible(),true,choice);
  assert.equal(await page.locator('#table-wrap').isVisible(),false,choice);
  assert.equal(await page.locator('#mobile-list').isVisible(),false,choice);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,choice+' at '+width);
  assert.equal(await page.evaluate(()=>JSON.stringify(db.records)===window.layoutBefore),true);
  assert.equal(await page.evaluate(()=>db.settings.layout===window.serverLayoutBefore),true);
 }
}
await page.setViewportSize({width:1500,height:950});
await page.evaluate(()=>{setCollectionLayout('grouped');});
await page.locator('#alternative-layout .layout-unit .row-menu-toggle').first().click();await page.locator('#alternative-layout [data-action=edit-unit]').first().click();assert.equal(await page.locator('#editor').evaluate(e=>e.open),true);
await page.evaluate(()=>{dirty=false;$('editor').close();currentView='incomplete';render();});assert.equal(await page.locator('#alternative-layout').isVisible(),false);assert.equal(await page.locator('#completion-report').isVisible(),true);
await page.evaluate(()=>{currentView='all';setCollectionLayout('list');});assert.equal(await page.locator('#table-wrap').isVisible(),true);
await page.evaluate(()=>{settingsTab='appearance';panelDirty=false;settingsPanel();});
assert.equal(await page.locator('#default-layout option').count(),9);
await page.locator('#default-layout').selectOption('compact');
assert.equal(await page.evaluate(()=>collectionLayout),'compact');assert.equal(await page.evaluate(()=>localStorage.getItem('mpl-collection-layout')),'compact');
assert.equal(await page.evaluate(()=>panelDirty),false);
await page.locator('.layout-choices [data-layout=list]').click();assert.equal(await page.locator('#default-layout').inputValue(),'list');
await page.screenshot({path:'layout-settings-119.png',fullPage:true});
await page.evaluate(()=>{$('panel').close();setCollectionLayout('grouped');});
await page.screenshot({path:'layout-grouped-119.png',fullPage:true});
// Collection planning and compact toolbar interactions.
await page.evaluate(()=>{currentView='all';quickFilters={};$('search').value='';selectedUnits.clear();setCollectionLayout('list');});
for(const width of [1500,393,320]){await page.setViewportSize({width,height:950});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'toolbar '+width);}
await page.setViewportSize({width:1500,height:950});
await page.locator('.collection-controls [data-action=saved-filters]').click();
await page.locator('#saved-filter-name').fill('Missing battery');
await page.evaluate(()=>{quickFilters={battery_present:'false'};const previousAPI=api;api=async(path,data)=>{if(path==='/api/settings'){Object.assign(db.settings,data);return db.settings;}return previousAPI(path,data);};});
await page.locator('[data-action=save-view]').click();
assert.equal(await page.evaluate(()=>db.settings.views.at(-1).quickFilters.battery_present),'false');
await page.evaluate(()=>{quickFilters={};});
await page.locator('[data-action=apply-saved-filter]').last().click();assert.equal(await page.evaluate(()=>quickFilters.battery_present),'false');
await page.evaluate(()=>{quickFilters={};render();});
await page.locator('.collection-controls [data-action=locations]').click();assert.equal(await page.locator('#panel-title').textContent(),'Locations');
await page.evaluate(()=>{$('panel').close();panelDirty=false;const r=db.records.find(r=>r.kind==='phone'&&live(r).length);const u=clone(live(r)[0]);u.id='compare-test';u.inv='C2';u.battery_present=false;u.note='Different condition';r.instances.push(u);selectedUnits=new Set([r.instances[0].id,u.id]);render();});
await page.locator('.collection-controls [data-action=compare-units]').click();assert.ok(await page.locator('.comparison-different').count()>0);
await page.evaluate(()=>{$('panel').close();selectedUnits.clear();addWanted();draft.brand='Nokia';draft.model='Wishlist plan';editorRender();});
await page.locator('[data-r=wish_priority]').selectOption('High');await page.locator('[data-r=wish_price]').fill('150');await page.locator('[data-r=wish_note]').fill('Original box and silver housing');
await page.evaluate(()=>{readDraft();window.savedPlan=clone(draft);});assert.equal(await page.evaluate(()=>window.savedPlan.wish_priority),'High');assert.equal(await page.evaluate(()=>window.savedPlan.wish_note),'Original box and silver housing');
await page.evaluate(()=>{dirty=false;$('editor').close();setCollectionLayout('grouped');});
await page.screenshot({path:'collection-toolbar-120.png',fullPage:true});
console.log('DOM: compact toolbar widths, saved filter save/apply, locations, comparison and wishlist fields passed.');

// Every editable record/unit field has its own persistent verification marker.
await page.evaluate(()=>{phoneDraft=null;addPhone();draft.to_check=['note'];draft.instances[0].to_check=['note'];editorRender();});
assert.equal(await page.locator('[data-check-field=note][data-check-index=model]').count(),1);assert.equal(await page.locator('[data-check-field=note][data-check-index="0"]').count(),1);await page.evaluate(()=>{dirty=false;$('editor').close();});
await page.evaluate(()=>{phoneDraft=null;catalogReturn=null;panelDirty=false;$('panel').close();addPhone();draft.brand='Nokia';draft.model='Review fields';db.settings.custom_fields=[{id:'test-extra',label:'Extra field',type:'text'}];editorRender();});
assert.equal(await page.locator('[data-check-field=os]').count(),1);
assert.equal(await page.locator('[data-check-field="custom:test-extra"]').count(),1);
const coverage=await page.evaluate(()=>[...$('editor-content').querySelectorAll('[data-r],[data-u],[data-effective],[data-custom]')].every(el=>!!el.closest('.checkable-field')?.querySelector('[data-check-field]')));assert.equal(coverage,true);
await page.locator('[data-check-field=os]').check();await page.locator('[data-check-field="custom:test-extra"]').check();
await tabTo('unit-fields-heading');await page.locator('[data-check-field=imei]').check();
await page.evaluate(()=>{readDraft();window.checkDraft=clone(draft);});assert.equal(await page.evaluate(()=>window.checkDraft.to_check.includes('os')),true);assert.equal(await page.evaluate(()=>window.checkDraft.instances[0].to_check.includes('imei')),true);
await page.locator('#record-save').click();assert.equal(await page.locator('#editor').evaluate(e=>e.open),false);
await page.evaluate(()=>{window.reviewRecord=db.records.find(r=>r.model==='Review fields');showEditor(window.reviewRecord.id,0);});
assert.equal(await page.locator('[data-check-field=os]').isChecked(),true);assert.equal(await page.locator('[data-check-field=imei]').isChecked(),true);
for(const width of [1500,393,320]){await page.setViewportSize({width,height:950});assert.equal(await page.evaluate(()=>$('editor').scrollWidth<=$('editor').clientWidth+1),true,'review editor at '+width);}
await page.setViewportSize({width:1500,height:950});await page.screenshot({path:'field-checks-121.png',fullPage:true});
await page.locator('[data-check-field=imei]').uncheck();await page.locator('#record-save').click();assert.equal(await page.evaluate(()=>db.records.find(r=>r.model==='Review fields').instances[0].to_check.includes('imei')),false);
await page.evaluate(()=>{currentView='all';quickFilters={};$('search').value='';setCollectionLayout('list');window.beforeFocus=JSON.stringify(db.records);});
await page.locator('#check-toggle').click();assert.equal(await page.locator('html').getAttribute('data-check-focus'),'true');assert.equal(await page.evaluate(()=>JSON.stringify(db.records)),await page.evaluate(()=>window.beforeFocus));
await page.screenshot({path:'check-focus-121.png',fullPage:true});
await page.locator('#check-toggle').click();assert.equal(await page.locator('html').getAttribute('data-check-focus'),'false');assert.equal(await page.evaluate(()=>JSON.stringify(db.records)),await page.evaluate(()=>window.beforeFocus));
await page.evaluate(()=>{const source=db.records.find(r=>r.model==='Review fields');db.records.push(...Array.from({length:5},(_,i)=>({...clone(source),id:'cross'+i,model:'Model '+i,os:'OS '+i,instances:[{...clone(source.instances[0]),id:'cross-unit'+i,inv:'X'+i}]})));selectedUnits=new Set(db.records.filter(r=>r.kind==='phone').flatMap(r=>r.instances.map(u=>u.id)));compareUnits();});
await page.evaluate(()=>{const rows=db.records.filter(r=>r.instances.some(u=>selectedUnits.has(u.id)));rows[0].instances[0].memory='8 GB';rows[0].instances[0].firmware='V 30';rows[0].instances[0].matching_box=false;rows[0].specs={...rows[0].specs,Camera:'5 MP',Empty:' '};compareUnits();});
await page.locator('.comparison-fields summary').click();
await page.locator('[data-compare-field="Memory"]').uncheck();
await page.waitForFunction(()=>db.settings.comparison_hidden?.includes('Memory'));
assert.equal(await page.locator('.comparison-table tbody tr').filter({has:page.locator('th',{hasText:/^Memory$/})}).count(),0);
await page.evaluate(()=>{compareUnits(true);});
assert.equal(await page.locator('[data-compare-field="Memory"]').isChecked(),false);
await page.locator('[data-compare-field="Memory"]').check();
await page.waitForFunction(()=>!db.settings.comparison_hidden?.includes('Memory'));
await page.locator('.comparison-fields summary').click();
const comparisonRowsDOM=page.locator('.comparison-table tbody tr');
assert.equal(await comparisonRowsDOM.filter({has:page.locator('th',{hasText:/^Memory$/})}).count(),1);
assert.match(await page.locator('.comparison-table').textContent(),/8 GB/);
assert.match(await page.locator('.comparison-table').textContent(),/Specification: Camera/);
assert.ok(!(await page.locator('.comparison-table').textContent()).includes('Specification: Empty'));
assert.ok(await page.locator('.comparison-table thead th').count()>5);assert.ok((await page.locator('.comparison-table').textContent()).includes('OS 4'));
await page.setViewportSize({width:393,height:950});assert.equal(await page.locator('.comparison-scroll').evaluate(el=>el.scrollWidth>el.clientWidth),true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
await page.evaluate(()=>{$('panel').close();db.settings.custom_fields=[];selectedUnits.clear();setCollectionLayout('grouped');});
console.log('DOM: all field markers incl. OS/custom fields, save/reopen/clear, mobile form, focus toggle immutability and cross-model comparison passed.');

// Compact actions, hover notes, lightweight inputs, and unit-specific trash requests.
await page.setViewportSize({width:1500,height:950});
await page.evaluate(()=>{dirty=false;$('editor').close();$('panel').close();currentView='all';collectionLayout='list';db.settings.columns=['image','brand','model','alias','editions','gsm','wiki','note','actions'];const r=db.records.find(x=>x.kind==='phone');r.note='Model note';r.gsm='https://example.com';r.instances[0].note='Small scratch on back';r.instances[0].edition='Music Edition';expanded.add(r.id);window.compactId=r.id;render();});
const firstUnit=page.locator('#collection-table .unit-table-row').first();
assert.equal(await firstUnit.locator('.row-menu-toggle').count(),1);
await firstUnit.locator('.row-menu-toggle').click();
assert.equal(await firstUnit.locator('.row-menu').evaluate(el=>el.matches(':popover-open')),true);
assert.match(await firstUnit.locator('.row-menu').textContent(),/Edit.*Copy.*Move this phone to trash/s);
await page.keyboard.press('Escape');assert.equal(await firstUnit.locator('.row-menu').evaluate(el=>el.matches(':popover-open')),false);
await firstUnit.locator('.note-icon').hover();assert.equal(await page.locator('#note-tooltip').textContent(),'Small scratch on back');assert.equal(await page.locator('#note-tooltip').evaluate(el=>el.matches(':popover-open')),true);
await page.locator('#search').hover();assert.equal(await page.locator('#note-tooltip').evaluate(el=>el.matches(':popover-open')),false);
assert.equal(await firstUnit.locator('[data-column=note]').textContent(),'▤');
assert.equal(await firstUnit.locator('[data-column=editions] .quick-edit').evaluate(el=>getComputedStyle(el).whiteSpace),'normal');
assert.ok(!(await page.locator('#collection-table [data-column=gsm]').first().textContent()).includes('↗'));
await page.screenshot({path:'compact-collection-122.png',fullPage:true});
await page.evaluate(()=>{showEditor(window.compactId,0);});
assert.equal(await page.locator('#editor [data-action=delete-unit]').count(),1);assert.equal(await page.locator('#editor [data-action=delete-record]').count(),0);
assert.equal(await page.locator('[data-u=imei2],[data-u=serial],[data-r=declared_qty]').count(),0);
assert.equal(await page.locator('[data-effective=alias]').getAttribute('placeholder'),'e.g. 6500s-1');
await page.evaluate(()=>{window.originalConfirm=window.confirm;window.confirm=()=>true;window.originalApi=api;window.originalRefresh=refresh;window.trashCall=null;api=async(path,body)=>{window.trashCall={path,body};return {ok:true};};refresh=async()=>{};});
await page.locator('#editor [data-action=delete-unit]').click();
assert.equal(await page.evaluate(()=>window.trashCall.path),'/api/trash-unit');assert.equal(await page.evaluate(()=>window.trashCall.body.unit),await page.evaluate(()=>record(window.compactId).instances[0].id));
await page.evaluate(()=>{api=window.originalApi;refresh=window.originalRefresh;window.confirm=window.originalConfirm;});
await page.setViewportSize({width:393,height:851});await page.evaluate(()=>render());
await page.locator('#mobile-list .mobile-unit .note-icon').first().click();assert.equal(await page.locator('#note-tooltip').evaluate(el=>el.matches(':popover-open')),true);
await page.locator('#search').click();assert.equal(await page.locator('#note-tooltip').evaluate(el=>el.matches(':popover-open')),false);
await page.locator('#mobile-list .mobile-unit .row-menu-toggle').first().click();assert.equal(await page.locator('#mobile-list .mobile-unit .row-menu').first().evaluate(el=>el.matches(':popover-open')),true);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await page.keyboard.press('Escape');
await page.evaluate(()=>setCollectionLayout('grouped'));
console.log('DOM: compact menu, notes hover/tap, wrapping, placeholders, removed fields and unit-specific delete passed.');

// Mixed model summaries use hover/focus on desktop and tap on mobile.
await page.setViewportSize({width:1500,height:950});
await page.evaluate(()=>{dirty=false;$('editor').close();$('panel').close();currentView='all';quickFilters={};showWanted=false;collectionLayout='list';db.settings.columns=['image','brand','model','alias','type','colors','editions','os','qty','actions'];db.records=[{id:'multiple-fixture',kind:'phone',brand:'Nokia',model:'6500 Slide',alias:'6500s-1',type:'RM-240',os:'S40 5th Edition',battery:'BP-5M',charger:'2mm',instances:['Black','Silver','White'].map((color,i)=>({id:'multi-'+i,inv:String(i+1),condition:'U kolekciji',state:'Netestiran',color,edition:i?'Music Edition':'Standard',alias:i===2?'6500s-2':'',os:i===2?'S40 revised':'',photos:[]}))}];expanded.add('multiple-fixture');window.summaryBefore=JSON.stringify(db.records);render();});
const modelColor=page.locator('#collection-table > tbody > tr').first().locator('[data-column=colors] .multiple-value');
assert.equal(await modelColor.textContent(),'Multiple');await modelColor.hover();assert.match(await page.locator('#note-tooltip').textContent(),/Black\nSilver\nWhite/);
await page.locator('#search').hover();assert.equal(await page.locator('#note-tooltip').evaluate(el=>el.matches(':popover-open')),false);
await modelColor.focus();assert.equal(await page.locator('#note-tooltip').evaluate(el=>el.matches(':popover-open')),true);await page.keyboard.press('Escape');
assert.equal(await page.locator('#collection-table .unit-table-row [data-column=colors] .multiple-value').count(),0);
assert.equal(await page.locator('#collection-table > tbody > tr').first().locator('[data-column=editions] .multiple-value').count(),1);
assert.equal(await page.locator('#collection-table > tbody > tr').first().locator('[data-column=type]').textContent(),'RM-240');
await page.screenshot({path:'model-summary-123.png',fullPage:true});
await page.setViewportSize({width:393,height:851});await page.locator('#mobile-list .mobile-model-meta .multiple-value').first().click();assert.match(await page.locator('#note-tooltip').textContent(),/Black\nSilver\nWhite/);await page.locator('#search').click();assert.equal(await page.locator('#note-tooltip').evaluate(el=>el.matches(':popover-open')),false);
for(const width of [1500,393,320]){await page.setViewportSize({width,height:950});for(const choice of ['grouped','split','model-cards','compact','gallery','cards']){await page.evaluate(key=>setCollectionLayout(key),choice);const root=choice==='cards'?'#card-grid':'#alternative-layout';assert.ok(await page.locator(root+' .multiple-value').count()>=2);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,choice+' '+width);}}
assert.equal(await page.evaluate(()=>JSON.stringify(db.records)===window.summaryBefore),true);
await page.evaluate(()=>setCollectionLayout('grouped'));
console.log('DOM: Multiple summaries, desktop hover/focus/Escape, mobile tap, individual values and nine layouts passed.');

// Purchase date uses a fixed day.month.year input regardless of device locale.
await page.setViewportSize({width:1500,height:950});
await page.evaluate(()=>{dirty=false;$('panel').close();db.records[0].instances[0].purchase_date='2026-09-25';showEditor(db.records[0].id,0);});
await tabTo('pf-purchase');
const purchaseDate=page.locator('#editor [data-u=purchase_date]');assert.equal(await purchaseDate.getAttribute('type'),'text');assert.equal(await purchaseDate.inputValue(),'25.09.2026');assert.equal(await purchaseDate.getAttribute('placeholder'),'dd.mm.yyyy');
await purchaseDate.fill('31.02.2026');assert.equal(await purchaseDate.evaluate(el=>el.checkValidity()),false);
await purchaseDate.fill('29.02.2024');assert.equal(await purchaseDate.evaluate(el=>el.checkValidity()),true);await page.evaluate(()=>readDraft());assert.equal(await page.evaluate(()=>draft.instances[0].purchase_date),'2024-02-29');
await page.evaluate(()=>{window.datePayload=clone(draft);db.records[0]=clone(draft);dirty=false;$('editor').close();showEditor(db.records[0].id,0);});await tabTo('pf-purchase');assert.equal(await purchaseDate.inputValue(),'29.02.2024');
await page.setViewportSize({width:393,height:851});assert.equal(await purchaseDate.inputValue(),'29.02.2024');await purchaseDate.fill('01.12.2025');await page.evaluate(()=>readDraft());assert.equal(await page.evaluate(()=>draft.instances[0].purchase_date),'2025-12-01');
await purchaseDate.fill('');await page.evaluate(()=>readDraft());assert.equal(await page.evaluate(()=>draft.instances[0].purchase_date),'');
await page.evaluate(()=>{dirty=false;$('editor').close();setCollectionLayout('grouped');});
console.log('DOM: purchase date dmy input/reopen/mobile, leap-day validation, canonical data and clearing passed.');

// Review badges must stay below model names and inside each model cell.
await page.evaluate(()=>{dirty=false;$('editor').close();$('panel').close();currentView='all';quickFilters={};collectionLayout='list';db.settings.columns=columns.map(c=>c[0]);db.records[0].model='N97 Mini';db.records[0].alias='N97-4';db.records[0].to_check=['os'];db.records[0].instances.forEach(u=>{u.checked_complete=false;u.to_check=['photos','color','edition','product_code','rating','state','box','battery_present','charger_present','memory','firmware','price','source'];});render();});
for(const width of [1755,1500,1100]){
 await page.setViewportSize({width,height:950});
 const modelCells=page.locator('#collection-table .unit-table-row [data-column=model]');
 await modelCells.first().waitFor({state:'visible'});
 const geometry=await modelCells.evaluateAll(cells=>cells.map(cell=>{const c=cell.getBoundingClientRect(),title=cell.querySelector('strong').getBoundingClientRect(),group=cell.querySelector('.check-summary').getBoundingClientRect();return {below:group.top>=title.bottom-1,contained:[...cell.querySelectorAll('.review-badge,.check-badge')].every(el=>{const b=el.getBoundingClientRect();return b.left>=c.left&&b.right<=c.right+1&&b.bottom<=c.bottom+1;}),width:c.width};}));
 assert.ok(geometry.length>0);assert.ok(geometry.every(x=>x.below&&x.contained&&x.width<150),JSON.stringify({width,geometry}));
}
await page.setViewportSize({width:1755,height:950});
await page.evaluate(()=>{db.settings.columns=columns.map(c=>c[0]).filter(k=>!['completeness','value'].includes(k));$('toast').hidden=true;render();});
await page.screenshot({path:'review-badges-1261.png',fullPage:true});
await page.locator('#collection-table .unit-table-row .check-badge').first().click();assert.match(await page.locator('#panel-body').textContent(),/Operating system/);
await page.evaluate(()=>{$('panel').close();panelRoute=null;});
await page.setViewportSize({width:393,height:851});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
await page.evaluate(()=>setCollectionLayout('grouped'));
console.log('DOM: review badges stay below names, inside cells, clickable and responsive.');


// Check a mixed collection using the real DOM, actions and layout at common screen widths.
await page.evaluate(()=>{
  $('application').hidden=false;
  $('search').value='';showWanted=false;quickFilters={};currentView='all';selectedUnits.clear();
  db={version:UI_VERSION,settings:{columns:['image','model','inv'],custom_fields:[],options:{},views:[]},catalog:[],repairs:[],trash:[],records:[]};
  for(const [i,model] of ['6600','6500 Slide','N79','N97 Mini','6680'].entries()){
    const instances=Array.from({length:i===0?5:1},(_,n)=>({
      id:'unit-'+i+'-'+n,inv:String(i?5+i:n+1),color:['Silver','Blue','Black','Green','Grey'][n],
      state:n===1?'Neispravan':'Ispravan',condition:'U kolekciji',price:30+n,currency:'KM',location:'On shelf',photos:[]
    }));
    db.records.push({id:'model-'+i,kind:'phone',brand:'Nokia',model,released:String([2003,2007,2008,2009,2005][i]),battery:'BL-5C',photos:[],instances,custom:{}});
  }
  api=async()=>[];setCollectionLayout('models');window.snapBefore=JSON.stringify(db.records);
});
const changeMode=async key=>page.locator('.view-toggle [data-layout="'+key+'"]').click();
for(const width of [1440,820,393,320]){
 await page.setViewportSize({width,height:900});
 await page.evaluate(()=>render());
 assert.equal(await page.locator('.pl-card').count(),5);
 assert.equal(await page.locator('.pl-card[data-unit-count="5"]').count(),1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Models at '+width);
 await page.locator('.collection-more summary').click();
 const bounds=await page.locator('.collection-more>div').boundingBox();
 assert.ok(bounds&&bounds.x>=-1&&bounds.x+bounds.width<=width+1,'More menu within '+width+' px');
 await page.locator('.collection-more summary').click();
 assert.equal(await page.locator('.pl-select').count(),0,'Photos stay clear outside selection mode');
 await page.locator('#pl-sort').selectOption('released:-1');
 assert.equal(await page.locator('.pl-card').first().getAttribute('data-model-id'),'model-3');
 await page.locator('#pl-sort').selectOption('inv:1');
 assert.equal(await page.locator('.pl-card').first().getAttribute('data-model-id'),'model-0');
 await page.locator('#pl-select-mode').click();
 await page.locator('[data-model-id="model-0"] .pl-select').click();
 assert.equal(await page.evaluate(()=>selectedUnits.size),5);
 await page.locator('[data-model-id="model-0"] .pl-select').click();
 assert.equal(await page.evaluate(()=>selectedUnits.size),0);
 await page.locator('[data-model-id="model-0"] .pl-pick').click();
 assert.equal(await page.evaluate(()=>selectedUnits.size),5,'Tapping the card selects in selection mode');
 await page.locator('#pl-select-mode').click();
 assert.equal(await page.evaluate(()=>selectedUnits.size),0);
 assert.equal(await page.locator('.pl-select').count(),0);
 await page.locator('[data-model-id="model-0"] .pl-pick').click();
 const list=width>800?'.pl-details':'.pl-unit-panel';
 assert.equal(await page.locator(list+' .pl-rows button').count(),5);
 await page.locator(list+' .pl-rows button').nth(3).click();
 await page.getByRole('heading',{name:'Nokia 6600 · 4',exact:true}).waitFor({timeout:3500});
 await page.evaluate(()=>closePanel());
 await changeMode('units');
 assert.equal(await page.locator('.pl-card').count(),9);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Units at '+width);
 await page.locator('#search').fill('#4');
 await page.locator('.pl-card').nth(1).waitFor({state:'detached',timeout:2500});
 await page.locator('[data-unit-id="unit-0-3"]').waitFor({timeout:2500});
 assert.equal(await page.locator('.pl-card').count(),1);
 await page.locator('#search').fill('');
 await page.locator('[data-unit-id="unit-0-0"]').waitFor({timeout:2500});
 await changeMode('models');
 assert.equal(await page.evaluate(()=>JSON.stringify(db.records)===window.snapBefore),true);
}
console.log('DOM: Models/Units, per-phone actions, exact lookup and navigation passed.');


await page.evaluate(()=>setCollectionLayout('grouped'));
// Individual details stay open when browsing or dismissing the photo viewer.
await page.evaluate(()=>{
 const row=db.records.find(r=>r.id==='model-0'),u=row.instances[3];
 window.oldDetailData=JSON.stringify(db);
 window.detailApi=api;
 u.photos=['red','blue','green'].map(c=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="240"><rect x="20" y="20" width="80" height="200" fill="'+c+'" rx="10"/></svg>'));
 u.serial='S-435790A';u.imei='123456789012345';u.os='Symbian 7.0';u.memory='6 MB';u.note='Small scratch on back.';
 db.repairs=[{instance_id:u.id,cost:18,currency:'KM',status:'Završen',note:'Replaced keypad',at:'2026-01-01T12:34:00'},{instance_id:row.instances[2].id,cost:60,currency:'EUR',note:'Other phone repair'}];
 api=async()=>[{action:'Updated',at:'2026-01-02T12:34:00'}];
});
for(const width of [1440,820,393,320]){
 await page.setViewportSize({width,height:850});
 await page.evaluate(()=>unitDetails('model-0',3));
 const panel=page.locator('.pd-page'),viewer=panel.locator('.pd-light');
 assert.equal(await panel.locator('[data-pick-photo]').count(),3);
 assert.match(await panel.textContent(),/Replaced keypad/);
 assert.doesNotMatch(await panel.textContent(),/Other phone repair/);
 assert.ok(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1),'phone detail width '+width);
 await panel.locator('[data-pick-photo="1"]').click();
 assert.match(await panel.locator('.pd-cover img').getAttribute('src'),/blue/);
 await panel.locator('.pd-cover').click();
 assert.ok(await viewer.isVisible());
 await viewer.locator('[data-slide="1"]').click();
 assert.match(await viewer.locator('img').getAttribute('src'),/green/);
 await page.keyboard.press('ArrowRight');
 assert.match(await viewer.locator('img').getAttribute('src'),/red/);
 await viewer.locator('[data-slide="-1"]').click();
 assert.match(await viewer.locator('img').getAttribute('src'),/green/);
 await page.keyboard.press('Escape');
 assert.equal(await viewer.isVisible(),false);
 await panel.locator('.pd-cover').click();
 assert.equal(await page.evaluate(()=>window.mplHandleAndroidBack()),true);
 assert.equal(await viewer.isVisible(),false);
 assert.ok(await panel.isVisible());
 assert.match(await panel.locator('.pd-cover img').getAttribute('src'),/green/);
 await panel.locator('summary').filter({hasText:'Identifiers'}).click();
 assert.ok(await panel.getByText('S-435790A').isVisible());
 await page.evaluate(()=>closePanel());
}
await page.evaluate(()=>{db=JSON.parse(window.oldDetailData);api=window.detailApi;delete window.oldDetailData;delete window.detailApi;render();});

// The phone editor's navigation stays inside the same draft at small widths.
await page.setViewportSize({width:320,height:640});
await page.evaluate(()=>{phoneDraft=null;addPhone();});
await page.locator('#editor [data-r=model]').fill('6600');
for(const heading of ['unit-fields-heading','pf-accessories','pf-purchase','pf-photos','model-fields-heading']){
 const jump=page.locator('.pf-nav [aria-controls="'+heading+'"]');
 await jump.click();
 await page.locator('.pf-nav [aria-current="location"][aria-controls="'+heading+'"]').waitFor({timeout:3000});
 assert.ok(await page.locator('#editor').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert.equal(await page.locator('#editor .phone-form-grid:visible').count(),1);
 assert.equal(await page.locator('#editor .phone-form-grid:visible #'+heading).count(),1);
}
assert.equal(await page.locator('#editor [data-r=model]').inputValue(),'6600');
await tabTo('pf-accessories');
await page.locator('[data-kit=box] button[data-value=true]').click();
assert.equal(await page.locator('[data-kit=matching_box]').isVisible(),true);
assert.match(await page.locator('.pf-kit-progress').textContent(),/1\/5 included/);
await page.locator('[data-kit=box] button[data-value=false]').click();
assert.equal(await page.locator('[data-kit=matching_box]').isVisible(),false);
await page.locator('[data-kit=manual] button[data-value=true]').click();
await tabTo('pf-purchase');
await page.locator('[data-u=currency]').selectOption('CHF');
await page.locator('[data-u=price]').fill('0');
await page.locator('#pf-date-picker').fill('2024-02-29');
assert.equal(await page.locator('[data-date-dmy]').inputValue(),'29.02.2024');
assert.deepEqual(await page.evaluate(()=>{readDraft();const u=draft.instances.at(-1);return [u.price_recorded,u.value_recorded,u.price,u.currency,u.box,u.manual,u.charger_present];}),[true,false,0,'CHF',false,true,null]);
await tabTo('pf-photos');
await page.locator('#record-save').click();
assert.equal(await page.locator('.model-fields').isVisible(),true);
assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-combo-query')),true);
await tabTo('pf-purchase');
assert.equal(await page.locator('[data-u=price]').inputValue(),'0');
await page.evaluate(()=>{dirty=false;closeEditor();});
console.log('DOM: 2.0 photos, Android Back, unit repairs, editor navigation and draft retention passed.');
// My Toolbox places a native menu over the top right corner of its WebView.
// A visible button can still be covered by the sticky page header or the menu.
const mobile=await browser.newPage({hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 15) MyToolboxAndroid/0.8.0'});
const mobileErrors=[];
mobile.on('pageerror',e=>mobileErrors.push(e.message));
await mobile.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<html></html>'}));
await mobile.goto('https://collection.test/');
await mobile.setContent(fs.readFileSync('web/index.html','utf8').replace(/<script[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,''));
await mobile.addStyleTag({content:fs.readFileSync('web/style.css','utf8')});
await mobile.addScriptTag({content:source});
await mobile.evaluate(()=>{
 $('application').hidden=false;
 db={version:UI_VERSION,settings:{columns:['model','inv'],custom_fields:[],options:{},views:[]},catalog:[],repairs:[],trash:[],records:[
  {id:'m',kind:'phone',brand:'Nokia',model:'6500 Slide',custom:{},photos:[],instances:[{id:'u',inv:'1',state:'Ispravan',condition:'U kolekciji',price:40,currency:'KM',photos:[]}]}
 ]};
 api=async()=>[];
 setCollectionLayout('units');
});
const reachable=async selector=>{
 const button=mobile.locator(selector).first();
 await button.waitFor({state:'visible'});
 assert.ok(await button.evaluate(el=>{
  const r=el.getBoundingClientRect();
  return r.left>=0&&r.top>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&
   (r.right<=innerWidth-56||r.top>=54)&&el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),selector+' must be reachable outside the native menu');
 await button.tap();
};
for(const [width,height] of [[320,720],[393,835],[740,330],[915,412]]){
 await mobile.setViewportSize({width,height});
 await mobile.evaluate(()=>{scrollTo(0,0);render();});
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await reachable('#heading-add-phone');
 await reachable('#editor .dialog-header [data-action=close-editor]');
 for(const action of ['library-report','catalogs']){
  await mobile.locator('.mobile-primary-nav [data-action='+action+']').tap();
  await mobile.locator('#panel[open]').waitFor();
  assert.equal(await mobile.locator('.mobile-primary-nav .active').count(),1);
  assert.equal(await mobile.locator('.mobile-primary-nav [aria-current=page]').getAttribute('data-action'),action);
  await reachable('#panel .dialog-header [data-action=close-panel]');
 }
 await mobile.locator('.pl-pick').first().tap();
 await mobile.locator('#panel .pd-page').waitFor();
 await reachable('#panel .dialog-header [data-action=close-panel]');
}
assert.deepEqual(mobileErrors,[]);
await mobile.close();
console.log('DOM: Toolbox touch navigation, native menu clearance and reachable panel headers passed.');
// Local storage survives a page reload; a new device starts in Models.
await page.reload();
await page.setContent(fs.readFileSync('web/index.html','utf8').replace(/<script[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,''));await page.addScriptTag({content:source});
assert.equal(await page.evaluate(()=>collectionLayout),'grouped');
const isolated=await browser.newPage();await isolated.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<html></html>'}));await isolated.goto('https://collection.test/');
await isolated.setContent(fs.readFileSync('web/index.html','utf8').replace(/<script[^>]*><\/script>/g,'').replace(/<link[^>]*>/g,''));await isolated.addScriptTag({content:source});assert.equal(await isolated.evaluate(()=>collectionLayout),'models');await isolated.close();
console.log('DOM: nine layouts, responsive widths, editing, missing view, local persistence and device isolation passed.');
console.log('DOM: one field per property, search/select/reject, Escape, effective unit switching, retained gallery, collapsed layout passed.');await browser.close();})().catch(e=>{console.error(e);process.exit(1)});
