import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {propertyPhoto,galleryImages,galleryMarkup} from '../public/photos.js';
for(const name of ['Amber Student House','Blue Haven Boarding House','Sunrise Residence','Quiet Corner Rooms','Golden Nest','Home Base Dormitory'])test(`${name}: gallery survives location update`,()=>{const row={name,address:'Libsong East, Lingayen, Pangasinan, Philippines (illustrative area)'};const src=propertyPhoto(row);assert.ok(src);for(const path of galleryImages(row,src))assert.ok(existsSync(new URL('../public/'+path,import.meta.url)));assert.match(galleryMarkup(row),/View all 5 photos/);});
test('uploaded cover takes precedence; unrelated property has no fallback',()=>{assert.equal(propertyPhoto({id:2,cover_photo_id:3,name:'Golden Nest'}),'/api/listings/2/photos/3');assert.equal(propertyPhoto({name:'Other',address:'Libsong East, Lingayen, Pangasinan, Philippines (illustrative area)'}),null);});

for(const name of ["Acacia Rooms","Narra Residence","Maple Lodge","Lotus Student House"])test(`${name}: demo cover and gallery assets exist`,()=>{const row={name,address:"Maniboc, Lingayen, Pangasinan, Philippines (illustrative area)"};const src=propertyPhoto(row);assert.ok(src);for(const path of galleryImages(row,src))assert.ok(existsSync(new URL("../public/"+path,import.meta.url)));});
