const escapeLabel=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const photos = new Map([['Amber Student House','amber'],['Blue Haven Boarding House','blue'],['Sunrise Residence','sunrise'],['Quiet Corner Rooms','quiet'],['Golden Nest','golden'],['Home Base Dormitory','home']]);
const demoNames=['Acacia Rooms','Bamboo Residence','Cedar Student Lodge','Dahlia Rooms','Elm Boarding House','Fern Residence','Garden View Rooms','Hibiscus Lodge','Ilang-Ilang House','Jasmine Residence','Kamuning Rooms','Lotus Student House','Maple Lodge','Narra Residence'];
for(const [i,name] of demoNames.entries()) photos.set(name,['amber','blue','sunrise','quiet','golden','home'][i%6]);
export function propertyPhoto(row) { if(row.cover_photo_id)return `/api/listings/${Number(row.id)}/photos/${Number(row.cover_photo_id)}`; const key = photos.get(String(row.name).replace(/^Demo: /, '')); return key && (String(row.description || '').startsWith('Fictional sample listing') || String(row.address || '').endsWith(', Campus District') || String(row.address || '').endsWith(', Lingayen, Pangasinan, Philippines (illustrative area)')) ? `/assets/properties/${key}.jpg` : null; }
export function photoMarkup(row) { const src = propertyPhoto(row); return src ? `<img class="property-photo" src="${src}" alt="Illustrative demo property" loading="lazy">` : '<span class="property-icon" aria-hidden="true">⌂</span>'; }

export function galleryMarkup(row) {
 const src=propertyPhoto(row); if(!src)return '<p class="muted">No property photos available.</p>';
 const images=galleryImages(row,src);
 const labels=galleryLabels(row,images);
 return `<section class="property-gallery" aria-label="Property photos"><button type="button" class="gallery-main" data-photo="0"><img src="${src}" alt="${escapeLabel(labels[0])}"><span>${escapeLabel(labels[0])} · View all ${images.length} photos</span></button><div class="gallery-thumbs">${images.slice(1).map((s,i)=>`<button type="button" data-photo="${i+1}"><img src="${s}" alt="${escapeLabel(labels[i+1])}"><span>${escapeLabel(labels[i+1])}</span></button>`).join('')}</div><dialog class="photo-dialog" aria-label="Property image viewer"><div class="viewer-top"><span class="photo-counter"></span><button type="button" data-close aria-label="Close photo viewer">×</button></div><div class="viewer-body"><button type="button" data-prev aria-label="Previous photo">‹</button><img alt=""><button type="button" data-next aria-label="Next photo">›</button></div><p class="photo-label"></p></dialog></section>`;
}
export function bindGallery(root,row){
 const src=propertyPhoto(row),d=root.querySelector('.photo-dialog');if(!src||!d)return;
 const images=galleryImages(row,src),labels=galleryLabels(row,images);let index=0,trigger;
 const show=i=>{index=(i+images.length)%images.length;const img=d.querySelector('img');img.src=images[index];img.alt=labels[index];d.querySelector('.photo-counter').textContent=`${index+1} / ${images.length}`;d.querySelector('.photo-label').textContent=labels[index];};
 root.querySelectorAll('[data-photo]').forEach(b=>b.onclick=()=>{trigger=b;show(Number(b.dataset.photo));d.showModal();d.querySelector('[data-close]').focus();});
 d.querySelector('[data-close]').onclick=()=>d.close();d.querySelector('[data-prev]').onclick=()=>show(index-1);d.querySelector('[data-next]').onclick=()=>show(index+1);d.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1));}});d.addEventListener('click',e=>{if(e.target===d)d.close();});d.addEventListener('close',()=>trigger?.focus());
}

export function galleryImages(row,src){return row.photos?.length?row.photos.map(p=>`/api/listings/${Number(row.id)}/photos/${Number(p.id)}`):row.cover_photo_id?[src]:[src,...['bedroom','bathroom','kitchen','common'].map(t=>src.replace('.jpg',`-${t}.jpg`))];}
export function galleryLabels(row,images){return row.photos?.length?row.photos.map(p=>p.label||'Property photo'):['Exterior','Bedroom','Bathroom','Kitchen','Common area'];}
