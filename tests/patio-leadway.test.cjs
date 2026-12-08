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
