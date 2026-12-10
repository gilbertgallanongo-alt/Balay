import {destination,directions} from './directions.js';
import {mapUrl} from './map-links.js';
export function showLocation(root,r,property=false){
 const link=mapUrl(r.google_maps_url),embed=mapUrl(r.google_maps_embed,true);
 const coords=r.lat!=null&&r.lon!=null&&r.lat!==''&&r.lon!==''?`${r.lat},${r.lon}`:'';
 const query=property?destination(r):(coords||String(r.address||'').trim());
 const fallback=query?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query):'';
 root.replaceChildren();
 const preview=embed||(query?'https://www.google.com/maps?q='+encodeURIComponent(query)+'&output=embed':'');
 if(preview){const frame=document.createElement('iframe');frame.src=preview;frame.title='Property location on Google Maps';frame.loading='lazy';frame.referrerPolicy='strict-origin-when-cross-origin';frame.className='google-map-frame';root.append(frame);}
 if(!property&&(link||fallback)){const a=document.createElement('a');a.href=link||fallback;a.target='_blank';a.rel='noopener noreferrer';a.className='button';a.textContent='View on Google Maps';root.append(a);}
 if(!preview){const placeholder=document.createElement('div');placeholder.className='map-placeholder';placeholder.textContent='Location not yet confirmed by the landlord.';root.prepend(placeholder);}else if(!embed&&!coords){const note=document.createElement('small');note.className='muted';note.textContent='Address-based preview; confirm the correct location in Google Maps.';root.append(note);}
 if(property)directions(root,r);
}
export function locationEditor(root){const f=root.closest('form'),link=f.elements.google_maps_url,embed=f.elements.google_maps_embed,status=root.querySelector('[role=status]');
 function preview(){for(const [input,isEmbed] of [[link,false],[embed,true]])input.setCustomValidity(input.value.trim()&&!mapUrl(input.value,isEmbed)?'Enter a valid Google Maps '+(isEmbed?'embed URL':'share link'):'');if(!link.checkValidity()||!embed.checkValidity()){status.textContent='Check the Google Maps links.';root.querySelector('.map-preview').replaceChildren();return;}status.textContent='';const target=root.querySelector('.map-preview');target.replaceChildren();showLocation(target,{google_maps_embed:embed.value,google_maps_url:link.value,address:f.elements.address.value,lat:f.elements.lat.value,lon:f.elements.lon.value});}
 link.addEventListener('input',preview);embed.addEventListener('input',preview);f.elements.address.addEventListener('input',()=>{f.elements.lat.value=f.elements.lon.value='';clearTimeout(timer);timer=setTimeout(preview,600);});let timer;preview();}
