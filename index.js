const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const makeId=()=>"KX"+Date.now().toString(36).toUpperCase()+crypto.randomUUID().replaceAll("-","").slice(0,8).toUpperCase();
export default {async fetch(request,env){
 const url=new URL(request.url), path=url.pathname;
 if(request.method==="GET"&&path==="/api/health")return json({ok:true,app:env.APP_NAME||"Kyncxs Store",environment:env.APP_ENV||"unknown",supplier:env.UNIPLAY_MODE||"disabled"});
 if(request.method==="GET"&&path==="/api/products"){
  if(!env.DB)return json({ok:false,error:"Database belum dikonfigurasi."},503);
  const {results}=await env.DB.prepare("SELECT sku,name,category,description,price_idr FROM products WHERE active=1 ORDER BY category,price_idr").all();
  return json({ok:true,products:results||[]});
 }
 if(request.method==="POST"&&path==="/api/orders"){
  if(!env.DB)return json({ok:false,error:"Database belum dikonfigurasi."},503);
  let b;try{b=await request.json()}catch{return json({ok:false,error:"JSON tidak valid."},400)}
  for(const k of ["customer_name","customer_contact","game_user_id","product_sku"])if(typeof b[k]!=="string"||!b[k].trim())return json({ok:false,error:"Data pesanan belum lengkap."},400);
  if(b.customer_name.length>80||b.customer_contact.length>40||b.game_user_id.length>40||(b.game_zone_id||"").length>20)return json({ok:false,error:"Ada data terlalu panjang."},400);
  const p=await env.DB.prepare("SELECT sku,name,price_idr FROM products WHERE sku=? AND active=1").bind(b.product_sku.trim()).first();
  if(!p)return json({ok:false,error:"Produk tidak ditemukan atau tidak aktif."},404);
  const id=makeId();
  await env.DB.prepare("INSERT INTO orders(id,customer_name,customer_contact,game_user_id,game_zone_id,product_sku,product_name,amount_idr,status) VALUES(?,?,?,?,?,?,?,?,'PENDING_PAYMENT')").bind(id,b.customer_name.trim(),b.customer_contact.trim(),b.game_user_id.trim(),(b.game_zone_id||"").trim(),p.sku,p.name,p.price_idr).run();
  return json({ok:true,order:{id,product:p.name,amount_idr:p.price_idr,status:"PENDING_PAYMENT"}},201);
 }
 if(request.method==="GET"&&path.startsWith("/api/orders/")){
  if(!env.DB)return json({ok:false,error:"Database belum dikonfigurasi."},503);
  const id=path.split("/").pop(),o=await env.DB.prepare("SELECT id,product_name,amount_idr,status,created_at FROM orders WHERE id=?").bind(id).first();
  return o?json({ok:true,order:o}):json({ok:false,error:"Pesanan tidak ditemukan."},404);
 }
 if(path.startsWith("/api/uniplay"))return json({ok:false,error:"Integrasi supplier belum diaktifkan.",reason:"Menunggu IP outbound statis dan verifikasi dokumentasi resmi UniPlay."},503);
 return env.ASSETS.fetch(request);
}};
