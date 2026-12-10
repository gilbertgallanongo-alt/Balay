import test from 'node:test';
import assert from 'node:assert/strict';
import {routeFor,navFor} from '../public/routes.js';
test('landlord navigation excludes public and student routes',()=>{for(const p of ['','home','browse','listing/1','about','landlords','login','register'])assert.equal(routeFor('landlord',p),'dashboard');for(const p of ['mine','edit/new','inquiries','rents','logout'])assert.equal(routeFor('landlord',p),p);assert.deepEqual(navFor('landlord').map(x=>x[0]),['dashboard','mine','inquiries','rents','logout']);});
test('student navigation retains catalog but excludes landlord and public landing pages',()=>{for(const p of ['home','mine','edit/1','about','landlords','login','register'])assert.equal(routeFor('student',p),'dashboard');for(const p of ['browse','listing/1','inquiries','rents','logout'])assert.equal(routeFor('student',p),p);});
test('guest navigation retains public access',()=>{assert.equal(routeFor(null,'browse'),'browse');assert.equal(routeFor(null,'listing/1'),'listing/1');assert.equal(navFor(null).length,6);});
