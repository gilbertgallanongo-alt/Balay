import {fail,num,text} from './validation.js';
const cache=new Map();let next=0;
export async function request(url,headers={},fetcher=fetch){
 if(cache.has(url)&&Date.now()-cache.get(url).at<3600000)return cache.get(url).data;
 try{const r=await fetcher(url,{headers,signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Error('Provider error');const data=await r.json();
 if(cache.size>=500)cache.delete(cache.keys().next().value);
 cache.set(url,{at:Date.now(),data});return data;
 }catch{fail('Location service temporarily unavailable',503);}
}
export async function geocode(address){
 const url='https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ph&q='+encodeURIComponent(text(address));
 if(!cache.has(url)||Date.now()-cache.get(url).at>=3600000){const now=Date.now();const slot=Math.max(now,next);if(slot-now>5000)fail('Try again shortly',429);next=slot+1100;await new Promise(r=>setTimeout(r,slot-now));}
 const a=await request(url,{'User-Agent':process.env.GEOCODER_AGENT||'CS10-local-demo'});
 if(!Array.isArray(a)||!a.length)fail('Address not found',404);
 return {lat:num(a[0].lat,-90,90),lon:num(a[0].lon,-180,180)};
}
const distanceProfiles = new Set(['driving', 'walking', 'cycling']);

export async function distance(lat,lon,profile='driving'){
 if(lat==null||lon==null)fail('Listing coordinates are not available',400);
 if(!distanceProfiles.has(profile))fail('Invalid distance profile',400);
 const a=num(process.env.CAMPUS_LAT,-90,90),b=num(process.env.CAMPUS_LON,-180,180);
 const osrmProfile = profile === 'cycling' ? 'bike' : profile === 'walking' ? 'foot' : 'driving';
 const d=await request(`https://router.project-osrm.org/route/v1/${osrmProfile}/${num(lon,-180,180)},${num(lat,-90,90)};${b},${a}?overview=false`);
 if(d.code!=='Ok'||!d.routes?.length)fail('No route found',404);
 return {km:num(d.routes[0].distance,0,1e9)/1000,profile};
}
