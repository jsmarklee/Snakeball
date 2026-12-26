// No browser, SDK, or payment. Execute the production shop, reconcile, menu,
// and run activation code against deterministic callable and DOM doubles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function part(begin, end) {
    const a = html.indexOf(begin), b = html.indexOf(end, a);
    assert.ok(a >= 0 && b > a, begin);
    return html.slice(a, b);
}
assert.equal(html.match(/SB\.consumeArmed\(/g)?.length, 1);
assert.equal(html.match(/\bresetGameState\(\);/g)?.length, 1);
const row = { children: [], set innerHTML(_) { for(const c of this.children) c.isConnected=false; this.children = []; }, appendChild(c) { c.isConnected=true; this.children.push(c); } };
const shop = {
    buttons: {},
    set innerHTML(_) {
        for (const b of Object.values(this.buttons)) b.isConnected = false;
        this.buttons = {};
    },
    appendChild(card) {
        const id = card.innerHTML?.match(/data-buypu="(\w+)"/)?.[1];
        if (id) this.buttons[id] = { isConnected:true, dataset:{buypu:id}, disabled:card.innerHTML.includes('disabled') };
    },
    querySelectorAll(q) { return q === '[data-buypu]' ? Object.values(this.buttons) : []; }
};

const mock = { uid:'u', sent:0, status:async () => ({}), buy:async () => ({}), config:null };
const create = new Function('shop','row','mock','store', `
const document = { createElement:()=>({style:{}}), querySelectorAll:()=>[] };
const $ = id => ({'powerup-row':row,'shop-body':shop,'shop-modal':{classList:{contains:()=>true,add:()=>{}}}})[id];
const platform='web', L=s=>s, toast=()=>{}, vibrate=()=>{}, refreshHUD=()=>{}, costText=()=>'', dailyRemaining={};
const persist=()=>{}, adoptConfigPublic=c=>mock.config=c;
const LS={getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
${part('function load(key, def)', '// ---------- Catalog')}
${part('// ---------- Per-account power-up cache', '// randomName —')}
state.coins=10000; state.gems=12;
const sessionToken=null, lbAvailable=true, fbAuth={currentUser:{get uid(){return mock.uid}},
    signInWithCustomToken:async token=>{mock.uid=token;return {user:{uid:token}}}};
const waitForFirebaseUser=async()=>mock.uid ? {uid:mock.uid} : null;
const confirm=()=>true, setTimeout=()=>{};
const fbFns={httpsCallable:name=>async p=>{
    if(name==='recoverByCode') return {data:await mock.restore(p)};
    if(name==='getEconomyStatus') return {data:await mock.status()};
    if(name!=='spendCurrency') throw Error(name);
    mock.sent++;
    return {data:await mock.buy(p)};
}};
let myUid=null, whenAuthReady;
${part('const POWERUPS =', '// IAP products')}
${part('function canAfford(', 'function payCost(')}
${part('function switchPowerupOwner(', '// ---------- Missions')}
${part('function renderPowerupRow()', '// --- Missions ---')}
${part('let powerupDebitVersion =','// config_public 을 표시')}
${part('function renderShopIfOpen()', '// ---------- Rewarded-ad grant')}
economyOnline=true;
const SB={consumeArmed}, window={SB,prompt:()=> 'test'};
${part('function requiredBindingKind()', '// showRecoveryCode —')}
${part('async function recoverFromCode()', '// deleteMyData —')}
function start(){
    let runUsedPowerup, magnetActive, shieldActive, ballCount=0;
    ${part('// ---- armed power-ups ----', 'resetF2RunState();')}
    return [runUsedPowerup, ballCount, magnetActive, shieldActive];
}
openShop('powerups');
return {start, state, applyServerBalance, refreshServerBalance, renderShop, spendCurrency,
        restartAuthBootstrap, recoverFromCode, ready:whenAuthReady};
`);
const store = {sb_powerups:'{}',sb_armed:'{}'};
const api=create(shop,row,mock,store);
await api.ready;
const {state}=api;
const slot=(s,key)=>JSON.parse(s.sb_pu_accounts_v1).slots[key];
const buy = id => shop.buttons[id].onclick();
const ids = ['headstart','magnet','shield'];
const base = [false,0,false,false];
for (const [i,id] of ids.entries()) {
    state.armed[id] = true;
    mock.buy = async p => ({coins:state.coins - [200,250,300][i], powerups:{[p.itemId]:8}});
    await buy(id);
    assert.equal(state.powerups[id], 1);
    assert.equal(state.armed[id], false);
    row.children[i].onclick();
    assert.deepEqual(api.start(), [true,i===0?8:0,i===1,i===2]);
    assert.equal(slot(store,'u:u').powerups[id], 0);
    api.applyServerBalance({powerups:{[id]:8}});
    assert.deepEqual(api.start(), base);
    await buy(id);
    row.children[i].onclick();
    await buy(id);
    assert.equal(state.powerups[id], 2);
    assert.equal(state.armed[id], true);
    row.children[i].onclick();
}
for (const i of ids.keys()) row.children[i].onclick();
assert.deepEqual(api.start(), [true,8,true,true]);
assert.deepEqual(api.start(), base);
assert.deepEqual(state.powerups, {headstart:1,magnet:1,shield:1});
const before = mock.sent;
const oldStatus = Promise.withResolvers(), debit = Promise.withResolvers();
mock.status = () => oldStatus.promise;
const pending = api.refreshServerBalance();
mock.buy = () => debit.promise;
const purchase = buy('magnet');
api.renderShop();
assert.ok(shop.buttons.shield.disabled);
await buy('shield');
debit.resolve({coins:1000,powerups:{magnet:6,headstart:0}});
await purchase;
oldStatus.resolve({coins:2000,powerups:{magnet:0},config_public:{test:1}});
await pending;
assert.equal(mock.sent, before+1);
assert.equal(state.coins, 1000);
assert.equal(mock.config.test, 1);
assert.deepEqual(state.powerups, {headstart:0,magnet:2,shield:1});
for (const data of [null, {}, {ok:false,powerups:{shield:7}}, {powerups:{magnet:1}},
    ...[0,-1,1.5,'2',NaN].map(shield=>({powerups:{shield}})), {powerups:Object.create({shield:5})}]) {
    mock.buy = async () => data;
    await buy('shield');
    assert.equal(state.powerups.shield, 1);
    assert.equal(shop.buttons.shield.disabled, false);
}
mock.buy = async () => { throw Error('offline'); };
await buy('shield');
mock.buy = async () => { mock.uid='changed'; return {coins:5,powerups:{shield:9}}; };
await buy('shield');
assert.equal(state.powerups.shield, 1);
assert.equal(state.coins, 1000);
mock.uid='u';
assert.equal((await api.spendCurrency({reason:'powerup',itemId:'unknown'})).ok, false);
for (const count of [0,-1,1.5,'2']) {
    state.powerups.headstart=count;
    state.armed.headstart=true;
    assert.deepEqual(api.start(),base);
    assert.equal(slot(store,'u:u').armed.headstart,false);
}
console.log('Power-up shop, status races, account change, arming and start activation passed (mock callables).');

const legacy=()=>({sb_powerups:'{"headstart":2}',sb_armed:'{"headstart":true}'});
const bound={...legacy(),sb_auth_binding_v2:'{"uid":"A"}'};
mock.uid='A';
const a=create(shop,row,mock,bound);
assert.deepEqual(a.start(),base);
assert.equal(row.children[0].className,'pu-slot');
await a.ready;
const staleArm=row.children[0];
const delayed=Promise.withResolvers();
mock.status=()=>delayed.promise;
const old=a.refreshServerBalance();
await Promise.resolve();
await Promise.resolve();
mock.uid='B';
assert.deepEqual(a.start(),base);
await a.restartAuthBootstrap();
staleArm.onclick();
mock.status=async()=>({powerups:{headstart:10}});
await a.refreshServerBalance();
assert.equal(a.state.powerups.headstart,0);
assert.deepEqual(a.start(),base);
mock.uid='A';
await a.restartAuthBootstrap();
delayed.resolve({coins:1,powerups:{headstart:0}});
await old;
assert.equal(a.state.coins,10000);
assert.equal(a.state.powerups.headstart,2);
a.applyServerBalance({powerups:{headstart:0}});
assert.equal(a.state.powerups.headstart,2);
assert.equal(a.state.armed.headstart,true);
mock.uid=null;
const offline=create(shop,row,mock,bound);
await offline.ready;
mock.uid='temporary';
assert.deepEqual(offline.start(),base);
mock.uid=null;
assert.deepEqual(offline.start(),[true,8,false,false]);
assert.deepEqual(offline.start(),base);
assert.equal(slot(bound,'u:A').powerups.headstart,1);
assert.equal(bound.sb_powerups,legacy().sb_powerups);
const unbound=legacy();
mock.uid='A';
const first=create(shop,row,mock,unbound);
await first.ready;
assert.equal(slot(unbound,'local'),undefined);
mock.uid='B';
await first.restartAuthBootstrap();
assert.deepEqual(first.start(),base);
mock.uid='A';
const again=create(shop,row,mock,unbound);
await again.ready;
assert.equal(again.state.powerups.headstart,2);
const lock=Promise.withResolvers();
let calls=0;
mock.restore=async ({force})=>{
    calls++;
    if(!force) throw {code:'already-exists'};
    return lock.promise;
};
const restoring=again.recoverFromCode();
await Promise.resolve();
await Promise.resolve();
assert.deepEqual(again.start(),base);
await again.recoverFromCode();
lock.reject(Error('failed'));
await restoring;
assert.equal(calls,2);
assert.equal(again.state.armed.headstart,true);
const pendingBuy=Promise.withResolvers();
mock.buy=()=>pendingBuy.promise;
const transaction=buy('shield');
await again.recoverFromCode();
assert.equal(calls,2);
pendingBuy.resolve({coins:9700,powerups:{shield:12}});
await transaction;
assert.equal(again.state.powerups.shield,1);
mock.restore=async()=>({recovered:true,customToken:'B'});
await again.recoverFromCode();
assert.deepEqual(again.start(),base);
assert.equal(slot(unbound,'u:A').powerups.shield,1);
assert.equal(slot(unbound,'u:B').powerups.shield,0);
mock.uid=null;
const anonymous=legacy();
const restored=create(shop,row,mock,anonymous);
await restored.ready;
await restored.recoverFromCode();
assert.equal(slot(anonymous,'local').adoptable,false);
const after=create(shop,row,mock,anonymous);
await after.ready;
assert.deepEqual(after.start(),base);
assert.equal(slot(anonymous,'local').powerups.headstart,2);
for(const cache of ['{','null','{}','{"slots":[]}']){
    const damaged=create(shop,row,mock,{...legacy(),sb_pu_accounts_v1:cache});
    await damaged.ready;
    assert.deepEqual(damaged.start(),base);
}
const blocked=create(shop,row,mock,new Proxy({}, {get(){throw Error('private')},set(){throw Error('private')}}));
await blocked.ready;
assert.deepEqual(blocked.start(),base);
assert.deepEqual(blocked.start(),base);
console.log('UID boundaries, stale status, migration, recovery serialization, blocked storage and offline start passed.');
