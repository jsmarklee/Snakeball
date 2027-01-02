// Run the shipping purchase handlers with deterministic store, timer and server doubles.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html = readFileSync(new URL('../index.html',import.meta.url),'utf8');
function extract(start,end) {
    const i = html.indexOf(start), j = html.indexOf(end,i+1);
    assert(i>=0 && j>i,start);
    return html.slice(i,j);
}
const source = [
    extract('function load(key, def)', 'function save(key, val)'),
    html.match(/function save\(key, val\)[^\n]+/)[0],
    extract('function withTimeout(', 'function waitForFirebaseUser('),
    extract('function newAdToken()', '// onTap'),
    "const TOSS_PENDING_KEY='sb_toss_pending_v1';",
    extract('function tossPendingLoad()', 'async function tossCompleteOrder('),
    extract('async function flushTossPending()', '// 획득 콜 공통').replace("import('@apps-in-toss/web-framework')","Promise.resolve({IAP:globalThis.IAP})"),
    extract('async function verifyAndGrant(', '// No forced ads').replace("import('@apps-in-toss/web-framework')","Promise.resolve({IAP:globalThis.IAP})"),
].join('\n');
const ids = ['coins.5000','coins.30000','gems.small','gems.big'];
function harness(platform,storage=new Map()) {
    const events=[], timers=new Map(), verified=[], ledger=new Set();
    const c = {
        platform, STORE:ids.map(id=>({id,grant:{coins:1}})), bridgeCallbacks:{},
        LS:{storage,getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
        L:en=>en, renderShopIfOpen(){}, toast(){}, isTransientEarnError:()=>true,
        setTimeout(fn,ms){timers.set(ms,fn);return ms},clearTimeout(ms){timers.delete(ms)},
        window:{webkit:{messageHandlers:{iapHandler:{postMessage:m=>events.push(m)}}},
            AndroidBridge:Object.fromEntries(['purchase','finishTransaction','recoverPurchases'].map(action=>
                [action,json=>events.push({action,...JSON.parse(json)})]))},
        lbAvailable:true,getUid:async()=>'test',powerupDebitVersion:0,
        fbFns:{httpsCallable:name=>async data=>{
            assert.equal(name,'verifyAndFulfillPurchase');
            verified.push(data);
            if(c.fail)throw Error('offline');
            ledger.add(data.transactionId||data.purchaseToken);
            return {data:{success:true,grant:{coins:1},productId:data.productId}};
        }},
        refreshServerBalance:async()=>{c.balance=ledger.size;return !c.stale},
        grant(){c.demo=true},TOSS_SKU_BY_ID:{[ids[0]]:'mock'},ensureTossLogin:async()=>true,
        promptRecoveryCodeAfterPurchase:async()=>{},
        tossCompleteOrder:async id=>{c.completed=id},IAP:{createOneTimePurchaseOrder:o=>{c.order=o}},
    };
    vm.createContext(c);
    vm.runInContext(source,c);
    return {c,events,timers,storage,verified,ledger,pending:{has:id=>c.tossPendingLoad().some(x=>x.orderId===id)},reply:c.bridgeCallbacks.iapPurchase,deferred:c.bridgeCallbacks.iapDeferredTransaction};
}
const [sku,other]=ids;
for(const platform of ['ios','android']) {
    const proof=platform==='ios'?{transactionId:'tx'}:{purchaseToken:'tx'};
    for(const productId of ids) {
        const {c,reply,deferred,events,verified,timers,storage}=harness(platform);
        const p=c.purchase(productId);
        assert.equal(await c.purchase(other),'busy');
        assert.equal(events.length,1);
        const result={...events[0],success:true,...proof};
        assert.ok(result.requestId);
        await Promise.all([reply(result),deferred({...proof,productId,success:true})]);
        assert.equal(await p,'success');
        assert.equal(verified.length,1);
        assert.equal(events.filter(e=>e.action==='finishTransaction').length,1);
        assert.equal(c.balance,1);
        assert.equal(timers.size,0);
        assert.equal(storage.get('sb_iap_checking'),'[]');
        await deferred(result);
        assert.equal(c.balance,1);
    }
    for(const error of ['cancelled','pending','owned','failed','busy','unverified',undefined]) {
        const {c,reply,events}=harness(platform);
        const p=c.purchase(sku);
        await reply({...events[0],success:false,error});
        assert.equal(await p,error??'unknown');
        assert.equal(events.some(e=>e.action==='finishTransaction'),false);
        if(error==='owned')assert.equal(events.at(-1).action,'recoverPurchases');
    }
    {
        const {c,reply,events,storage}=harness(platform);
        c.fail=true;
        const p=c.purchase(sku);
        await reply({...events[0],success:true,...proof});
        assert.equal(await p,'unverified');
        assert.equal(events.length,1);
        const next=harness(platform,storage);
        assert.equal(await next.c.purchase(sku),'pending');
        next.c.recoverNativePurchases();
        await next.deferred({...proof,productId:sku,success:true});
        assert.equal(next.events.at(-1).action,'finishTransaction');
        assert.equal(storage.get('sb_iap_checking'),'[]');
    }
    {
        const {c,reply,events,timers}=harness(platform);
        const p=c.purchase(sku), old=events[0];
        timers.get(120000)();
        assert.equal(await p,'timeout');
        assert.equal(await c.purchase(sku),'pending');
        c.markChecking(sku,false);
        const second=c.purchase(sku), current=events[1];
        await reply({...old,error:'cancelled',success:false});
        await reply({...old,...proof,success:true});
        assert.equal(await c.purchase(other),'busy');
        await reply({...current,error:'pending',success:false});
        assert.equal(await second,'pending');
        assert.equal(await c.purchase(sku),'pending');
        assert.equal(c.balance,1);
    }
    {
        const {c,deferred,storage}=harness(platform);
        const first={productId:sku,success:true,...proof};
        c.fail=true;
        await deferred(first);
        c.fail=false;
        await deferred({...first,transactionId:'tx2',purchaseToken:'tx2'});
        assert.equal(await c.purchase(sku),'pending');
        await deferred(first);
        assert.equal(storage.get('sb_iap_checking'),'[]');
    }
    {
        const {c,reply}=harness(platform);
        c.stale=true;
        const p=c.purchase(sku);
        await reply({productId:sku,...proof,success:true});
        assert.equal(await p,'syncing');
    }
}
{
    const {c,timers}=harness('web');
    const p=c.purchase(sku);
    timers.get(500)();
    assert.equal(await p,'success');
    assert(c.demo);
}
{
    const {c,timers,events}=harness('toss');
    let resume;
    c.ensureTossLogin=()=>new Promise(r=>{resume=r});
    const p=c.purchase(sku);
    timers.get(110000)();
    assert.equal(await p,'unavailable');
    resume(true);
    await new Promise(r=>setImmediate(r));
    assert.equal(c.order,undefined);
    assert.equal(events.length,0);
    c.ensureTossLogin=async()=>true;
    const again=c.purchase(sku);
    await new Promise(r=>setImmediate(r));
    c.order.onError({code:'USER_CANCELED'});
    assert.equal(await again,'cancelled');
}
{
    const {c,timers}=harness('toss');
    let late,attempts=0;
    c.appLogin=async()=>({authorizationCode:'mock',referrer:'test'});
    c.fbFns.httpsCallable=name=>async()=>{
        assert.equal(name,'linkTossLogin');
        return {data:{linked:true,customToken:'mock'}};
    };
    c.fbAuth={signInWithCustomToken:()=>++attempts===1?new Promise(r=>{late=r}):Promise.resolve()};
    vm.runInContext(extract('let tossLoginPromise = null;', 'function tossPendingLoad()')
        .replace("import('@apps-in-toss/web-framework')","Promise.resolve({appLogin:globalThis.appLogin})"),c);
    const first=c.purchase(sku);
    await new Promise(r=>setImmediate(r));
    timers.get(12000)();
    assert.equal(await first,'unavailable');
    assert.equal(c.order,undefined);
    const next=c.purchase(sku);
    await new Promise(r=>setImmediate(r));
    assert.equal(attempts,2);
    const only=c.order;
    late();
    await new Promise(r=>setImmediate(r));
    assert.equal(c.order,only);
    only.onError({code:'USER_CANCELED'});
    assert.equal(await next,'cancelled');
}
const queueKey = 'sb_toss_pending_v1';
for (const fault of ['throw','silent','read','malformed','conflict','missing','blank','number','sameSku','readback']) {
    const {c,storage,verified,timers}=harness('toss');
    const p=c.purchase(sku);
    await new Promise(r=>setImmediate(r));
    const previous=JSON.stringify([{orderId:fault==='conflict'?'new':'old',productId:fault==='sameSku'?sku:ids[1]}]);
    storage.set(queueKey,fault==='malformed'?'[null]':previous);
    const before=storage.get(queueKey);
    const {getItem,setItem}=c.LS;
    let wrote=false;
    c.LS.getItem=k=>{
        if (k===queueKey && (fault==='read'||(fault==='readback'&&wrote))) throw Error('unreadable');
        return getItem(k);
    };
    c.LS.setItem=(k,v)=>{
        if (k===queueKey) {
            if (fault==='throw'||fault==='sameSku') throw Error('full');
            if (fault==='silent') return;
            wrote=true;
        }
        setItem(k,v);
    };
    const input=fault==='missing'?undefined:{orderId:fault==='blank'?' ':fault==='number'?12:'new'};
    const order=c.order;
    assert.equal(await order.options.processProductGrant(input),false,fault);
    assert.equal(await p,'failed',fault);
    assert(!timers.has(120000));
    await order.onEvent({type:'success',data:{orderId:'new'}});
    order.onError({code:'USER_CANCELED'});
    assert.equal(verified.length,0);
    assert.equal(c.completed,undefined);
    if (fault!=='readback') assert.equal(storage.get(queueKey),before);
    const locked=['read','malformed','sameSku','readback'].includes(fault);
    assert.equal(JSON.parse(storage.get('sb_iap_checking')).includes(sku),locked,fault);
    if (!locked) {
        const retry=c.purchase(sku);
        await new Promise(r=>setImmediate(r));
        assert.notEqual(c.order,order);
        c.order.onError({code:'USER_CANCELED'});
        assert.equal(await retry,'cancelled');
    }
}
for (const raw of ['{','null','{}','[null]','[{"orderId":"x"}]']) {
    const {c,storage}=harness('toss',new Map([[queueKey,raw]]));
    assert.equal(await c.purchase(sku),'unavailable');
    assert.equal(c.order,undefined);
    assert.equal(storage.get(queueKey),raw);
}
for(const outcome of ['success','error','cancel','offline']) {
    const {c,pending}=harness('toss');
    const p=c.purchase(sku);
    await new Promise(r=>setImmediate(r));
    if(outcome==='error'||outcome==='cancel'){
        c.order.onError({code:outcome==='cancel'?'USER_CANCELED':'NETWORK_ERROR'});
        assert.equal(await p,outcome==='cancel'?'cancelled':'unknown');
    }else{
        assert(await c.order.options.processProductGrant({orderId:'test'}));
        assert(await c.order.options.processProductGrant({orderId:'test'}));
        assert.equal(c.tossPendingLoad().length,1);
        assert.equal(await c.order.options.processProductGrant({orderId:'other'}),false);
        await c.order.onEvent({type:'success',data:{orderId:'other'}});
        assert.equal(c.completed,undefined);
        assert(pending.has('test'));
        c.fail=outcome==='offline';
        await c.order.onEvent({type:'success',data:{orderId:'test'}});
        assert.equal(await p,c.fail?'notified':'success');
        assert.equal(pending.has('test'),c.fail);
        assert.equal(c.completed,c.fail?undefined:'test');
        if (c.fail) {
            const next=harness('toss',c.LS.storage);
            assert.equal(await next.c.purchase(sku),'pending');
            await next.c.flushTossPending();
            assert.equal(next.c.completed,'test');
            assert.equal(next.pending.has('test'),false);
        }
    }
}
{
    const {c,timers,storage}=harness('toss');
    const p=c.purchase(sku);
    await new Promise(r=>setImmediate(r));
    assert(await c.order.options.processProductGrant({orderId:'late'}));
    timers.get(120000)();
    assert.equal(await p,'timeout');
    assert.equal(await c.purchase(sku),'pending');
    await c.order.onEvent({type:'success',data:{orderId:'late'}});
    assert.equal(c.completed,'late');
    assert.equal(storage.get('sb_iap_checking'),'[]');
}
console.log('Purchase flow OK: iOS/Android 4 SKUs, interrupted and concurrent requests, recovery, web and Toss (mocks only).');
