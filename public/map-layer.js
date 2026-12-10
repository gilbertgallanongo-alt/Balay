export function addMapLayer(map){
 const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{referrerPolicy:'strict-origin-when-cross-origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});
 const container=map.getContainer();
 layer.once('tileerror',()=>{map.removeLayer(layer);container.classList.add('map-unavailable');const message=document.createElement('p');message.className='map-error';message.textContent='Map service unavailable. Use Find Location to search for an address, or try again later.';container.after(message);});
 layer.addTo(map);return layer;
}
