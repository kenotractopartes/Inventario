const {test}=require('node:test');
const assert=require('node:assert/strict');
const {conciliarUnidad,unidades}=require('../netlify/lib/patio');
const u=unidades[0], revision=8;
test('Una venta web con la pieza en patio nunca repone la unidad',async()=>{
  await conciliarUnidad(()=>assert.fail(), 'loc', {piezas:{[u.pieza]:{familia:'motores',titulo:u.titulo}}},u);
});
test('La baja se limita a la variante confirmada y deja visible el producto',async()=>{
  const original=global.fetch;
  global.fetch=async()=>({ok:true,json:async()=>revision});
  const req=[];
  const api=async(path,options)=>{
    req.push({path,options});
    return options?{status:true}:{_id:u.precio,product:u.producto,availableQuantity:1,trackInventory:true};
  };
  try {
    await conciliarUnidad(api,'loc',{revision,piezas:{}},u);
    assert.equal(req[1].path,'/products/inventory');
    assert.deepEqual(JSON.parse(req[1].options.body).items,[{priceId:u.precio,availableQuantity:0,allowOutOfStockPurchases:false}]);
    await assert.rejects(conciliarUnidad(api,'loc',{revision:7,piezas:{}},u),/revisión/);
    assert.equal(req.length,3);
  } finally {global.fetch=original;}
});
test('El último ejemplar puede salir, sin interpretar lecturas incompletas como cero',async()=>{
  const patio=require('../netlify/lib/patio'),original=global.fetch;
  try {
    for(const [snapshot,correcto] of [[{version:2,total:0,revision:8},true],[{version:2,total:1,revision:8},false],[null,false]]){
      global.fetch=async ruta=>({ok:true,json:async()=>ruta.includes('_ts')?8:snapshot});
      if(correcto) assert.deepEqual((await patio.corte()).piezas,{});
      else await assert.rejects(patio.corte());
    }
  } finally {global.fetch=original;}
});
test('Una ficha importada requiere el enlace propio y una sola variante rastreada', async()=>{
  const patio=require('../netlify/lib/patio'),original=global.fetch;
  const ref={_id:'p',slug:'tpm-0041'}, pieza='pza_41', stock={revision:8,piezas:{}};
  const p={...ref,description:'<a href="https://fotonas.tractopartes.com/motor.html?id=pza_41">Fotos</a>'};
  const precio={_id:'0'.repeat(24),product:'p',trackInventory:true,availableQuantity:1};
  let writes=0;
  const api=async (url,opts)=>{if(opts){writes++;return {status:true};}return url.includes('/price?')?{prices:[precio]}:p;};
  try {
    global.fetch=async ruta=>({ok:true,json:async()=>ruta.includes('_ts')?8:{familia:'cofres'}});
    assert.deepEqual(await patio.conciliarHeredada(api,'loc',stock,ref,'otro'),{pendiente:true});
    assert.deepEqual(await patio.conciliarHeredada(api,'loc',stock,ref,pieza),{agotada:true});
    assert.equal(writes,1);
    global.fetch=async()=>({ok:true,json:async()=>({familia:'arboles',modelKey:'mismo'})});
    assert.deepEqual(await patio.conciliarHeredada(api,'loc',{revision:8,piezas:{otro:{modelKey:'mismo'}}},ref,pieza),{enPatio:true});
    assert.equal(writes,1);
  } finally {global.fetch=original;}
});
